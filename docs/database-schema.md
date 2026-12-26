# GymQueue SE — Database Schema & Concurrency Design

**ฐานข้อมูล:** PostgreSQL  
**ORM:** Prisma ORM  
**เป้าหมาย:** รองรับ ~500–600 คน/วัน, ~50–60 คน/รอบ, ป้องกันจองซ้อนสำหรับบัตรจริง **30 ใบ**, เก็บประวัติ Audit ครบถ้วน และแยกสถานะ `Online Suspension` ออกจาก `Blacklist`

---

## 1. ER Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o{ bookings : makes
    users ||--o{ penalty_records : receives
    users ||--o{ blacklist_records : "subject of"
    users ||--o{ notifications : receives
    users ||--o{ audit_logs : performs

    gym_sessions ||--o{ bookings : contains
    physical_tickets ||--o{ bookings : "assigned to"
    bookings ||--o{ ticket_events : logs

    equipment_items ||--o{ equipment_reports : has
    users ||--o{ equipment_reports : reports

    users {
        uuid id PK
        string email UK "@kmutnb.ac.th"
        string student_code UK "nullable for staff"
        string full_name
        enum role "STUDENT | PERSONNEL | STAFF | ADMIN"
        int no_show_level "0, 1, 2, 3..."
        datetime suspended_until "nullable (walk-in still allowed)"
        boolean is_blacklisted "true = ban all access"
        string preferred_locale "th | en"
        datetime created_at
    }

    gym_sessions {
        uuid id PK
        string name "e.g. Round 1 (16:00-17:00)"
        date session_date
        datetime start_at
        datetime end_at
        int ticket_capacity "default 30"
        enum status "UPCOMING | OPEN | ACTIVE | CLOSED"
        boolean is_prime_time
    }

    physical_tickets {
        int id PK "1..30"
        string code UK "e.g. T-01 .. T-30"
        enum status "AVAILABLE | ISSUED | DISABLED"
        uuid current_booking_id FK "nullable"
    }

    bookings {
        uuid id PK
        uuid user_id FK
        uuid session_id FK
        int ticket_id FK "nullable until issued"
        enum source "ONLINE | WALK_IN"
        enum status "WAITLISTED | OFFERED | RESERVED | CHECKED_IN | RETURNED | CANCELLED | NO_SHOW | EXPIRED"
        int queue_number "FCFS sequence in session"
        datetime waitlist_joined_at "nullable"
        datetime offer_expires_at "nullable"
        datetime checked_in_at "nullable"
        datetime returned_at "nullable"
        datetime created_at
    }

    ticket_events {
        uuid id PK
        uuid booking_id FK
        enum event_type "CREATED | OFFERED | CHECKED_IN | EARLY_RETURN | RETURNED | CANCELLED | NO_SHOW | REORDERED"
        uuid actor_id FK "nullable (system)"
        string note
        datetime created_at
    }

    penalty_records {
        uuid id PK
        uuid user_id FK
        uuid booking_id FK
        int offence_level "1, 2, 3..."
        datetime suspend_start
        datetime suspend_end
        string reason
        uuid overridden_by FK "nullable"
        datetime created_at
    }

    blacklist_records {
        uuid id PK
        uuid user_id FK
        enum action "ADD | REMOVE"
        string reason
        uuid actor_id FK "staff/admin"
        datetime created_at
    }

    system_policies {
        string key PK "e.g. cancel_cutoff_minutes"
        string value "e.g. 10"
        string description
        uuid updated_by FK
        datetime updated_at
    }

    equipment_items {
        uuid id PK
        string name_th
        string name_en
        enum condition_status "NORMAL | DAMAGED | OUT_OF_SERVICE"
        string note
        datetime updated_at
    }

    equipment_reports {
        uuid id PK
        uuid equipment_id FK
        uuid reported_by FK
        string description
        enum status "OPEN | IN_PROGRESS | RESOLVED"
        datetime created_at
    }

    notifications {
        uuid id PK
        uuid user_id FK
        string type "TURN_APPROACHING | SLOT_AVAILABLE | BOOKING_CHANGED"
        string title_key "i18n key"
        json payload
        boolean is_read
        datetime created_at
    }

    audit_logs {
        uuid id PK
        uuid actor_id FK "nullable"
        string action "e.g. POLICY_UPDATE, QUEUE_REORDER, BLACKLIST_ADD"
        string entity_type
        string entity_id
        json before_state
        json after_state
        datetime created_at
    }

    page_visits {
        uuid id PK
        string path "e.g. /queue, /admin"
        string anon_visitor_hash "non-PII daily hash"
        string user_agent_type "mobile | tablet | desktop"
        datetime visited_at
    }
```

---

## 2. สรุปค่า Policy ตั้งต้น (`system_policies`)

| Key | ค่าเริ่มต้น | หมายเหตุ |
|---|---|---|
| `total_physical_tickets` | `30` | จำนวนบัตรจริง (แยกจากจำนวนคนใน Waitlist) |
| `cancel_cutoff_minutes` | `10` | ยกเลิกออนไลน์ได้ก่อนเริ่มรอบอย่างน้อย 10 นาที (`BR-07`, `BR-08`) |
| `late_grace_period_minutes` | `5` *(TBD)* | มาสายเกินเวลานี้ถือเป็น No-show (`BR-09`–`BR-11`) |
| `backup_offer_timeout_minutes` | `5` *(TBD)* | เวลากดยืนยันรับสิทธิ์จากคิวสำรอง |
| `penalty_week_steps` | `1,2,4` *(TBD)* | สัปดาห์ที่แบนจองออนไลน์: ครั้งที่ 1=1 สัปดาห์, 2=2 สัปดาห์, 3=1 เดือน |

---

## 3. กฎป้องกันการจองซ้อน (Concurrency & Locking)

ปัญหาใหญ่สุดของระบบจองคิวคือ **คน 20 คนกดจองบัตรใบที่ 30 ในเสี้ยววินาทีเดียวกัน** เราแก้ที่ระดับฐานข้อมูล PostgreSQL ดังนี้:

1. **Transaction + Row Lock (`SELECT ... FOR UPDATE`):**
   - ทุกครั้งที่จอง (`POST /bookings`), ยกเลิก, รับบัตร, คืนบัตร หรือรับสิทธิ์คิวสำรอง จะ `Lock` แถวของ `gym_sessions` นั้นชั่วคราว (~1–5 ms)
   - นับจำนวน `bookings` ที่มีสถานะ `RESERVED`, `OFFERED`, `CHECKED_IN` ในรอบนั้น
   - ถ้าน้อยกว่า `ticket_capacity` (30) → ออกสถานะ `RESERVED`
   - ถ้าเต็มแล้ว → เข้าคิวสำรอง `WAITLISTED` ตามเวลา `created_at` (FCFS) — **ไม่จำกัดแค่ 30 คน**
2. **Constraint กันผู้ใช้ถือจองซ้ำ (BR-03, BR-04, BR-05):**
   - ใช้ **Partial Unique Index** ใน PostgreSQL:
     ```sql
     CREATE UNIQUE INDEX uniq_one_active_booking_per_user
     ON bookings (user_id)
     WHERE status IN ('WAITLISTED', 'OFFERED', 'RESERVED', 'CHECKED_IN');
     ```
   - ตราบใดที่ผู้ใช้ยังไม่คืนบัตรจริง (สถานะยังไม่เป็น `RETURNED`, `CANCELLED`, `NO_SHOW`, หรือ `EXPIRED`) ฐานข้อมูลจะ **ปฏิเสธการสร้างการจองใหม่ทันที** ต่อให้กดยิง API พร้อมกัน 10 ครั้งก็ตาม!

---

## 4. ความเป็นส่วนตัวและประวัติ (Privacy & Audit)

- ข้อมูลคิวสาธารณะที่ส่งให้ Student ดู จะแสดง **เฉพาะตัวเลขสรุป** (บัตรว่าง, คนอยู่ในยิม, คนรอ, เวลารอโดยประมาณ) **ไม่ส่งชื่อ/รหัสนักศึกษาของคนอื่น** ออกไป
- `page_visits` เก็บแค่เส้นทางหน้าเว็บ ประเภทอุปกรณ์ และ hash แบบไม่ระบุตัวตนรายวัน (ไม่เก็บข้อมูลส่วนบุคคลเกินจำเป็น)
- การกระทำของ Staff/Admin ที่กระทบคิว, โทษแบน, Blacklist หรือ Policy จะบันทึกลง `audit_logs` พร้อม `before_state` / `after_state` ทุกครั้ง

