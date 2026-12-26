# GymQueue SE — REST API Contract & Real-time Events

**Base URL (Local):** `http://localhost:4000/api/v1`  
**Base URL (Production):** `https://gymqueue.kmutnb.ac.th/api/v1`  
**รูปแบบข้อมูล:** JSON (UTF-8) — ใช้ทดสอบใน **Postman** ได้โดยตรง  
**การยืนยันตัวตน:** HttpOnly Session Cookie (หรือ `Authorization: Bearer <token>` ช่วงทดสอบ Postman)

---

## 1. รูปแบบ Response มาตรฐาน

### สำเร็จ
```json
{
  "success": true,
  "data": {}
}
```

### ผิดพลาด
```json
{
  "success": false,
  "error": {
    "code": "ACTIVE_BOOKING_EXISTS",
    "message_th": "คุณมีการจองหรือบัตรที่ยังไม่คืนอยู่ ไม่สามารถจองรอบถัดไปได้",
    "message_en": "You already have an active booking or unreturned ticket."
  }
}
```

---

## 2. รายการ REST API Endpoints

### 2.1 Authentication (`/auth`)
| Method | Path | สิทธิ์ | หน้าที่ |
|---|---|---|---|
| `GET` | `/auth/google` | Public | เริ่มต้น Google OAuth (`@kmutnb.ac.th`) |
| `GET` | `/auth/google/callback` | Public | รับผลล็อกอิน ตรวจโดเมนอีเมล และสร้าง session |
| `POST` | `/auth/dev-login` | Dev only | ล็อกอินจำลองสำหรับทดสอบในคอม/Postman (`NODE_ENV != production`) |
| `POST` | `/auth/logout` | Logged in | ออกจากระบบ |
| `GET` | `/auth/me` | Logged in | ดูข้อมูลตัวเอง + สถานะ `normal` / `online_suspended` / `blacklisted` |
| `PATCH` | `/auth/me/locale` | Logged in | เปลี่ยนภาษาที่ต้องการ (`th` / `en`) |

### 2.2 Public Queue Status (`/sessions`) — ดูได้โดยไม่ต้องเปิดข้อมูลส่วนตัวผู้อื่น
| Method | Path | สิทธิ์ | หน้าที่ |
|---|---|---|---|
| `GET` | `/sessions/current` | Public | ดูรอบปัจจุบัน: จำนวนบัตรว่าง, กำลังใช้งาน, กำลังรอ, เวลารอโดยประมาณ |
| `GET` | `/sessions` | Public | ดูรายการรอบของวันนี้ |

### 2.3 Student Bookings & Backup Queue (`/bookings`)
| Method | Path | สิทธิ์ | หน้าที่ |
|---|---|---|---|
| `GET` | `/bookings/me` | Student | ดูการจองปัจจุบันของตัวเอง และลำดับในคิว/คิวสำรอง |
| `GET` | `/bookings/me/history` | Student | ดูประวัติการจอง/ยกเลิก/No-show ของตัวเอง |
| `POST` | `/bookings` | Student | จองรอบปัจจุบัน (`RESERVED` ถ้าบัตรว่าง หรือ `WAITLISTED` ถ้าเต็ม) — *บังคับ FCFS + Transaction Lock + ตรวจ Blacklist/Suspension/Unreturned Ticket* |
| `POST` | `/bookings/:id/cancel` | Student | ยกเลิกการจอง (ได้เฉพาะก่อน `cancel_cutoff_minutes` เช่น 10 นาที) |
| `POST` | `/bookings/:id/accept-offer` | Student | กดยืนยันรับสิทธิ์จากคิวสำรองภายในเวลาที่กำหนด |

### 2.4 Notifications (`/notifications`)
| Method | Path | สิทธิ์ | หน้าที่ |
|---|---|---|---|
| `GET` | `/notifications` | Logged in | ดึงรายการแจ้งเตือนในเว็บของตัวเอง |
| `PATCH` | `/notifications/:id/read` | Logged in | กดอ่านแจ้งเตือนแล้ว |
| `PATCH` | `/notifications/read-all` | Logged in | กดอ่านทั้งหมด |

### 2.5 Equipment Condition (`/equipment`) — แยกจากคิวว่าง
| Method | Path | สิทธิ์ | หน้าที่ |
|---|---|---|---|
| `GET` | `/equipment` | Public | ดูรายการอุปกรณ์และสถานะ (`NORMAL` / `DAMAGED` / `OUT_OF_SERVICE`) |
| `POST` | `/equipment/:id/report` | Logged in | แจ้งพบอุปกรณ์ชำรุด |
| `PATCH` | `/equipment/:id` | Staff/Admin | อัปเดตสถานะอุปกรณ์และบันทึกประวัติ |

### 2.6 Staff On-Site Operations (`/staff`)
| Method | Path | สิทธิ์ | หน้าที่ |
|---|---|---|---|
| `GET` | `/staff/sessions/:sessionId/queue` | Staff/Admin | ดูรายชื่อคิวของรอบนั้น (เพื่อตรวจบัตรนักศึกษาและเรียกชื่อ) |
| `POST` | `/staff/bookings/walk-in` | Staff/Admin | สร้างคิว Walk-in (อนุญาตคนที่ `online_suspended` แต่ **บล็อก `blacklisted`**) |
| `POST` | `/staff/bookings/:id/check-in` | Staff/Admin | ยืนยันตัวตน + การแต่งกาย และผูก **บัตรจริง (`T-01`–`T-30`)** |
| `POST` | `/staff/bookings/:id/return-ticket` | Staff/Admin | บันทึกคืนบัตรจริง (คืนก่อนเวลา → ส่งสิทธิ์ต่อให้คิวสำรองรอบเดียวกัน) |
| `POST` | `/staff/bookings/:id/no-show` | Staff/Admin | บันทึก No-show + ปลดสิทธิ์ให้คิวถัดไป |
| `POST` | `/staff/bookings/:id/cancel` | Staff/Admin | เจ้าหน้าที่ยกเลิกการจองพร้อมระบุเหตุผล |
| `PATCH` | `/staff/sessions/:sessionId/reorder` | Admin *(TBD)* | จัดลำดับคิวใหม่กรณีจำเป็น (บังคับบันทึก `audit_logs`) |

### 2.7 Admin Configuration, Blacklist & Audit (`/admin`)
| Method | Path | สิทธิ์ | หน้าที่ |
|---|---|---|---|
| `GET` | `/admin/policies` | Admin | ดูค่าตั้งระบบ (`cancel_cutoff_minutes`, `late_grace_period_minutes` ฯลฯ) |
| `PATCH` | `/admin/policies/:key` | Admin | แก้ไขค่าตั้งระบบ (บันทึก `audit_logs`) |
| `POST` | `/admin/users/:id/blacklist` | Staff/Admin *(TBD)* | เพิ่มผู้ใช้เข้า Blacklist พร้อมเหตุผล |
| `DELETE` | `/admin/users/:id/blacklist` | Admin *(TBD)* | ปลด Blacklist พร้อมเหตุผล (เก็บประวัติไว้) |
| `GET` | `/admin/users/:id/history` | Staff/Admin | ดูประวัติโทษ No-show และ Blacklist ของผู้ใช้ |
| `GET` | `/admin/audit-logs` | Admin | ดูประวัติการแก้ไขของเจ้าหน้าที่/แอดมินทั้งหมด |

### 2.8 Analytics (`/analytics`)
| Method | Path | สิทธิ์ | หน้าที่ |
|---|---|---|---|
| `POST` | `/analytics/visit` | Public | บันทึกยอดเข้าชมหน้าเว็บ (แบบไม่เก็บ PII) |
| `GET` | `/admin/analytics/summary` | Admin | สรุปยอดเข้าชม/การจองตามวันและช่วงเวลา |

---

## 3. รหัส Error สำคัญที่ Frontend/Postman ใช้เช็ก

| `error.code` | HTTP | ความหมาย |
|---|---|---|
| `BLACKLISTED_USER` | `403` | ผู้ใช้ติด Blacklist (ห้ามทั้งออนไลน์และ Walk-in) |
| `ONLINE_SUSPENDED` | `403` | โดนระงับจองออนไลน์ชั่วคราว (ยัง Walk-in ได้) |
| `ACTIVE_BOOKING_EXISTS` | `409` | มีการจองหรือบัตรที่ยังไม่คืนอยู่ |
| `CANCEL_CUTOFF_PASSED` | `400` | เลยเวลาที่อนุญาตให้ยกเลิกแล้ว |
| `TICKET_UNAVAILABLE` | `409` | บัตรจริงใบนั้นถูกจ่ายให้คนอื่นแล้ว |
| `OFFER_EXPIRED` | `410` | หมดเวลากดยืนยันสิทธิ์คิวสำรอง |
| `INVALID_EMAIL_DOMAIN` | `403` | ไม่ใช่อีเมล `@kmutnb.ac.th` |

---

## 4. Real-time Events (Socket.IO)

| Event Name | ทิศทาง | ส่งให้ใคร | ข้อมูลที่ส่ง |
|---|---|---|---|
| `queue:updated` | Server → Client | ทุกคนที่เปิดหน้าคิว | จำนวนบัตรว่าง, คนอยู่ในยิม, คนรอ, เวลารอโดยประมาณ |
| `booking:updated` | Server → Client | เฉพาะเจ้าของ `user_id` | สถานะการจองล่าสุด / ลำดับคิว |
| `slot:offered` | Server → Client | ผู้ที่ได้สิทธิ์คิวสำรอง | `booking_id`, `offer_expires_at` |
| `notification:new` | Server → Client | เฉพาะเจ้าของ `user_id` | รายการแจ้งเตือนใหม่ |
| `equipment:updated` | Server → Client | ทุกคนที่เปิดหน้าอุปกรณ์ | รายการอุปกรณ์ที่เปลี่ยนสถานะ |

