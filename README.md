# GymQueue SE

ระบบจองคิวเพื่อรับบัตรสแกนประตูเข้ายิม (KMUTNB) — พัฒนาด้วย **React + Vite + Tailwind CSS**, **Node.js + Express + Socket.IO**, **PostgreSQL + Prisma ORM** และพร้อมแพ็กด้วย **Docker Compose + Nginx** สำหรับนำไปติดตั้งบนเซิร์ฟเวอร์มหาวิทยาลัย (`*.kmutnb.ac.th`)

## เอกสารออกแบบ
- [GymQueue_SE_Requirements_Draft.md](GymQueue_SE_Requirements_Draft.md) — สรุปความต้องการและกฎทางธุรกิจ
- [docs/architecture.md](docs/architecture.md) — สถาปัตยกรรมระบบ โครงสร้างโฟลเดอร์ และการแบ่งงานทีม 6 คน
- [docs/database-schema.md](docs/database-schema.md) — ER Diagram และหลักการป้องกันการจองซ้อน
- [docs/api-contract.md](docs/api-contract.md) — รายการ REST API และ Socket.IO Events
- [docs/GymQueue_SE.postman_collection.json](docs/GymQueue_SE.postman_collection.json) — ไฟล์ Import เข้า **Postman** เพื่อยิงทดสอบ API

## วิธีรันในเครื่องพัฒนา (Local Development)

### สิ่งที่ต้องมี
- Node.js (LTS) + Git
- Docker Desktop (เปิดไว้เพื่อรัน PostgreSQL)

### ขั้นตอนที่ 1: เปิดฐานข้อมูล PostgreSQL
```bash
docker compose up -d
```

### ขั้นตอนที่ 2: ตั้งค่าและรัน Backend (`http://localhost:4000`)
```bash
cd backend
cp .env.example .env      # บน PowerShell ใช้: Copy-Item .env.example .env
npm install
npm run db:deploy         # สร้างตาราง + Partial Unique Index กันจองซ้อน
npm run db:seed           # ใส่ข้อมูลจำลอง (30 บัตร, รอบเวลา, ผู้ใช้ทดสอบ, อุปกรณ์)
npm run dev
```

### ขั้นตอนที่ 3: รัน Frontend (`http://localhost:5173`)
เปิด Terminal อีกหน้าต่างหนึ่ง:
```bash
cd frontend
cp .env.example .env      # บน PowerShell ใช้: Copy-Item .env.example .env
npm install
npm run dev
```

## บัญชีจำลองสำหรับทดสอบ (Dev Login Mode)
ในหน้า **เข้าสู่ระบบ** สามารถกดเลือกบทบาทจำลองได้ทันที:
- **Student Normal (3 คน):** จองคิว ยกเลิก เข้าคิวสำรอง และรับแจ้งเตือน
- **Student Online-Suspended:** จองออนไลน์ไม่ได้ (`403 ONLINE_SUSPENDED`) แต่ Walk-in ที่หน้าเคาน์เตอร์ Staff ได้
- **Student Blacklisted:** ห้ามทั้งออนไลน์และ Walk-in (`403 BLACKLISTED_USER`)
- **Staff:** จัดการคิว Walk-in เช็กชื่อจ่ายบัตรจริง (`T-01`–`T-30`) รับคืนบัตร และบันทึก No-show
- **Admin:** แก้ไข Policy ระบบ จัดการ Blacklist อัปเดตอุปกรณ์ชำรุด และดู Audit Log

> **หมายเหตุความปลอดภัย:** โหมด Dev Login ทำงานได้เฉพาะเมื่อ `AUTH_MODE=dev` และ `NODE_ENV != production` เท่านั้น ตอนขึ้นใช้งานจริงบน `*.kmutnb.ac.th` ให้เปลี่ยนเป็น `NODE_ENV=production` และ `AUTH_MODE=google` พร้อมค่า Google OAuth จากฝ่าย IT มจพ.

## วิธีทดสอบ Concurrency (จองซ้อน / กันเกิน 30 บัตร)
```bash
cd backend
npm run test:concurrency
```

## การ Deploy บนเซิร์ฟเวอร์มหาวิทยาลัย (Production)
ดูไฟล์ [docker-compose.prod.yml](docker-compose.prod.yml) และ [nginx/default.conf](nginx/default.conf)
```bash
docker compose -f docker-compose.prod.yml up -d --build
```

