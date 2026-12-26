# GymQueue SE — System Architecture & Technical Design

**สถานะ:** Draft v1.0 (อ้างอิงจาก `GymQueue_SE_Requirements_Draft.md`)  
**เป้าหมายการ Deploy:** Self-hosted บนเซิร์ฟเวอร์มหาวิทยาลัย (`*.kmutnb.ac.th`) ผ่าน Docker Compose + Nginx  
**ขนาดทีม:** 6 คน (ใช้ TypeScript ทั้งระบบเพื่อความเรียบง่ายและทำงานร่วมกับ AI ได้แม่นยำ)

---

## 1. Tech Stack ที่เลือกใช้

| ชั้นระบบ (Layer) | เทคโนโลยี | เหตุผล |
|---|---|---|
| **Frontend** | React + Vite + TypeScript + Tailwind CSS + `i18next` | เบา เร็ว Responsive รองรับมือถือ/แท็บเล็ต/เดสก์ท็อป และ 2 ภาษา (TH/EN) |
| **Backend API** | Node.js + Express + TypeScript | REST API ชัดเจน ทดสอบด้วย Postman ได้ง่าย แยกส่วนรับผิดชอบตามวิชา SE |
| **Real-time** | Socket.IO | อัปเดตจำนวนบัตรว่าง / คนในยิม / คิวรอ / แจ้งเตือนในเว็บทันที |
| **Database & ORM** | PostgreSQL + Prisma ORM | `PostgreSQL` รองรับ Transaction & Row Locking กันจองซ้อนบัตร 30 ใบ |
| **Authentication** | Google OAuth 2.0 (`@kmutnb.ac.th`) + HttpOnly Cookie/JWT | ล็อกอินบัญชีมหาวิทยาลัยได้เองโดยไม่พึ่ง SaaS ภายนอก (ช่วงพัฒนาใช้ Dev Login สลับได้) |
| **Reverse Proxy & Deploy** | Nginx + Docker Compose | แพ็กเป็นชุดเดียว ส่งมอบให้ IT มจพ. ติดตั้งบน Linux VM พร้อม SSL (HTTPS) ได้ง่าย |
| **Testing** | Postman + Vitest/Jest + k6 (Load Test) | ทดสอบ Business Rules, Concurrency และโหลด 60–100 คนพร้อมกัน |

---

## 2. ภาพรวมสถาปัตยกรรม (Architecture Diagram)

```mermaid
flowchart LR
    U["Student / Staff / Admin\n(Mobile, Tablet, Desktop)"] -->|HTTPS| N["Nginx Reverse Proxy\n(gymqueue.kmutnb.ac.th)"]
    N -->|"/ (Static)"| FE["Frontend Container\nReact + Vite"]
    N -->|"/api/* & /socket.io/*"| BE["Backend Container\nNode.js + Express + Socket.IO"]
    BE -->|Prisma ORM + Transactions| DB[("PostgreSQL Container\n(หรือ DB ของ มจพ.)")]
    BE -.->|OAuth 2.0| G["Google Auth\n(@kmutnb.ac.th)"]
```

> **ข้อดีสำหรับองค์กร (Self-hosted):** ไม่ผูกติด Vercel หรือ Supabase เปลี่ยนเพียงไฟล์ `.env` (เช่น `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `FRONTEND_URL`) ก็ย้ายจากคอมพัฒนา → เซิร์ฟเวอร์ทดสอบ → เซิร์ฟเวอร์ มจพ. ได้ทันที

---

## 3. โครงสร้างโฟลเดอร์โปรเจค (Monorepo)

```text
SE/
├── GymQueue_SE_Requirements_Draft.md   # Requirement ตั้งต้น
├── docs/                               # เอกสารออกแบบ (SE Deliverables)
│   ├── architecture.md
│   ├── database-schema.md
│   └── api-contract.md
├── backend/                            # Node.js + Express + Prisma
│   ├── prisma/
│   │   ├── schema.prisma               # โครงสร้างฐานข้อมูล
│   │   └── seed.ts                     # ข้อมูลจำลองสำหรับทดสอบ (30 บัตร, รอบเวลา, ผู้ใช้)
│   ├── src/
│   │   ├── config/                     # env, constants
│   │   ├── middleware/                 # auth, role guard, error handler, analytics
│   │   ├── modules/
│   │   │   ├── auth/                   # Google OAuth & Dev Login
│   │   │   ├── sessions/               # รอบเวลา & สถานะคิว real-time
│   │   │   ├── bookings/               # จอง/ยกเลิก/คิวสำรอง (FCFS + Lock)
│   │   │   ├── tickets/                # บัตรจริง 30 ใบ (จ่าย/คืน/Early Return)
│   │   │   ├── penalties/              # No-show, Online Suspension, Blacklist
│   │   │   ├── equipment/              # สถานะอุปกรณ์ชำรุด (แยกจากคิว)
│   │   │   ├── notifications/          # แจ้งเตือนในเว็บ
│   │   │   ├── admin/                  # Policy settings & Audit logs
│   │   │   └── analytics/              # สถิติการเข้าชมหน้าเว็บ
│   │   ├── realtime/                   # Socket.IO server & emitters
│   │   ├── jobs/                       # ตัวตรวจ No-show / Grace period อัตโนมัติ
│   │   └── server.ts
│   ├── Dockerfile
│   └── package.json
├── frontend/                           # React + Vite + Tailwind CSS
│   ├── src/
│   │   ├── locales/                    # th.json, en.json (i18n)
│   │   ├── pages/                      # Public Status, My Queue, Staff Desk, Admin
│   │   ├── components/
│   │   ├── services/                   # API client & Socket.IO client
│   │   └── App.tsx
│   ├── Dockerfile
│   └── package.json
├── nginx/                              # Config Reverse Proxy
├── docker-compose.yml                  # รันทั้งระบบในคำสั่งเดียว
└── .env.example                        # ตัวอย่างค่าตั้งระบบ (ห้ามใส่ secret จริงใน Git)
```

---

## 4. สถานะการจองและบัตรจริง (Lifecycle Diagram)

```mermaid
stateDiagram-v2
    [*] --> RESERVED: Student books online (FCFS)
    [*] --> WAITLISTED: Tickets full -> enters backup queue
    WAITLISTED --> OFFERED: Ticket returned early / No-show / Cancelled
    OFFERED --> RESERVED: Student accepts within timeout
    OFFERED --> EXPIRED: Acceptance timeout (pass to next)
    RESERVED --> CANCELLED: Cancel before cutoff (default 10m)
    RESERVED --> NO_SHOW: Late past grace period (configurable)
    RESERVED --> CHECKED_IN: Staff verifies ID + attire & hands physical ticket
    CHECKED_IN --> RETURNED: Student returns physical ticket (early or on time)
    RETURNED --> [*]
    CANCELLED --> [*]
    NO_SHOW --> [*]
    EXPIRED --> [*]
```

### กฎเหล็กที่ต้องบังคับฝั่ง Backend เท่านั้น
1. **BR-01:** จองสิทธิ์เข้าใช้ห้องยิมเท่านั้น (ไม่จองเครื่องออกกำลังกายรายชิ้น)
2. **BR-02 & Concurrency:** บัตรจริงมี **30 ใบ** การจอง/จ่ายบัตรต้องทำใน **Database Transaction** พร้อม Lock แถวของ Session เพื่อไม่ให้เกิดการจองเกินจำนวนบัตร
3. **BR-03, BR-04, BR-05:** ผู้ใช้ถือการจองที่ยังไม่จบได้ **1 รายการเท่านั้น** และจะจองรอบถัดไปได้เมื่อ **รอบปัจจุบันจบแล้ว AND คืนบัตรจริงแล้ว** (`RETURNED`) เท่านั้น
4. **BR-06:** การจองออนไลน์ไม่ได้ข้ามขั้นตอนหน้างาน — ต้องนำบัตรนักศึกษามาแลกบัตรจริงที่เคาน์เตอร์เสมอ
5. **BR-13 vs BR-15:**
   - **Online-suspended** (โทษขาดนัดสะสม — *รอผลอนุมัติสุดท้ายจากยิม*): จองออนไลน์ไม่ได้ แต่ **Walk-in ได้**
   - **Blacklisted** (เจ้าหน้าที่สั่งแบน): **ห้ามทั้งหมด** ทั้งออนไลน์และ Walk-in
6. **BR-18:** ข้อมูลอุปกรณ์ชำรุดแยกออกจากสถานะคิวว่างโดยเด็ดขาด

---

## 5. แนวทาง Authentication ช่วงพัฒนา vs ใช้งานจริง

- **โหมดพัฒนา (`AUTH_MODE=dev`):** มีหน้าเลือกผู้ใช้จำลอง (Student, Staff, Admin, Suspended, Blacklisted) เพื่อให้ทีม 6 คนและ Postman ทดสอบได้ทันทีโดยไม่ต้องรอ IT มหาลัย
- **โหมดใช้งานจริง (`AUTH_MODE=google`):** ใช้ Google OAuth 2.0 บังคับตรวจโดเมนอีเมล `@kmutnb.ac.th` ฝั่ง Backend และปิดโหมด `dev` อัตโนมัติเมื่อ `NODE_ENV=production`

---

## 6. แผนแบ่งงานสำหรับทีม 6 คน (แนะนำ)

| บทบาท | หน้าที่หลัก |
|---|---|
| **Frontend 1 (Student & Public UI)** | หน้าแสดงคิว Real-time, จอง/ยกเลิก, คิวสำรอง, แจ้งเตือน, สลับภาษา TH/EN |
| **Frontend 2 (Staff & Admin UI)** | หน้าเคาน์เตอร์เช็กชื่อ/จ่าย–คืนบัตร, หน้าจัดการ Blacklist/อุปกรณ์/ตั้งค่า Policy/Audit |
| **Backend 1 (Core Queue & DB)** | Prisma schema, Transaction กันจองซ้อน, FCFS, คิวสำรอง, Early Return, Socket.IO |
| **Backend 2 (Auth, Policy & Admin)** | Google OAuth/Dev Auth, Role Guard, No-show job, Suspension/Blacklist, Audit & Analytics |
| **QA & Documentation** | Postman Collection, Automated tests (Concurrency/Rules), SRS/Diagrams/UAT |
| **DevOps & Integration** | GitHub PR flow, Docker Compose, Nginx, ประสานงานเจ้าหน้าที่ยิมและ IT มจพ. |

---

## 7. ประเด็นที่ยังต้องยืนยัน (Open Questions)

- ความหมายและกติกาของช่วง **Prime Time (~40 นาที)** และตารางรอบเวลา (`Session`) จริงของยิม
- กฎ **Backup Queue**: เวลากดยืนยันรับสิทธิ์ (`OFFER_TIMEOUT`) เมื่อมีบัตรว่าง
- ค่าเริ่มต้นของ **Grace Period** มาสาย (เช่น 5 นาที หรือกี่นาที)
- การอนุมัติสุดท้ายของโทษ **No-show สะสม** (1 สัปดาห์ → 2 สัปดาห์ → 1 เดือน) และกติกาการรีเซ็ตระดับโทษ
- รายละเอียดขอบเขตสิทธิ์ระหว่าง `STAFF` vs `ADMIN` และสิทธิ์ของบุคลากร มจพ.
- รายละเอียดเซิร์ฟเวอร์และ Google OAuth / SSO จากฝ่าย IT มจพ.

