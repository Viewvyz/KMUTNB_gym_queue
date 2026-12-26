import { EquipmentCondition, PrismaClient, Role, SessionStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding GymQueue SE database...');

  // 1. Seed 30 physical tickets (T-01 .. T-30)
  for (let i = 1; i <= 30; i++) {
    const code = `T-${String(i).padStart(2, '0')}`;
    await prisma.physicalTicket.upsert({
      where: { id: i },
      update: {},
      create: { id: i, code, status: 'AVAILABLE' },
    });
  }

  // 2. Seed default system policies
  const policies = [
    {
      key: 'total_physical_tickets',
      value: '30',
      description: 'Total number of physical queue tickets (separate from digital waiting list)',
    },
    {
      key: 'cancel_cutoff_minutes',
      value: '10',
      description: 'Minimum minutes before session start allowed for online cancellation (BR-07/BR-08)',
    },
    {
      key: 'late_grace_period_minutes',
      value: '5',
      description: 'Allowed late arrival grace period before marking no-show (BR-09..BR-11, TBD)',
    },
    {
      key: 'backup_offer_timeout_minutes',
      value: '5',
      description: 'Minutes a waitlisted user has to accept an offered slot (TBD)',
    },
    {
      key: 'penalty_week_steps',
      value: '1,2,4',
      description: 'Progressive online-booking suspension duration in weeks (TBD)',
    },
  ];

  for (const policy of policies) {
    await prisma.systemPolicy.upsert({
      where: { key: policy.key },
      update: {},
      create: policy,
    });
  }

  // 3. Seed demo users covering every state
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const users = [
    {
      email: 's6601001@kmutnb.ac.th',
      studentCode: '6601001',
      fullName: 'สมชาย ใจดี (Student #1)',
      role: Role.STUDENT,
      noShowLevel: 0,
      suspendedUntil: null,
      isBlacklisted: false,
    },
    {
      email: 's6601002@kmutnb.ac.th',
      studentCode: '6601002',
      fullName: 'สมหญิง ขยันเรียน (Student #2)',
      role: Role.STUDENT,
      noShowLevel: 0,
      suspendedUntil: null,
      isBlacklisted: false,
    },
    {
      email: 's6601003@kmutnb.ac.th',
      studentCode: '6601003',
      fullName: 'ณัฐพล สายฟิต (Student #3)',
      role: Role.STUDENT,
      noShowLevel: 0,
      suspendedUntil: null,
      isBlacklisted: false,
    },
    {
      email: 's6601004@kmutnb.ac.th',
      studentCode: '6601004',
      fullName: 'กิตติ โดนระงับออนไลน์ (Suspended)',
      role: Role.STUDENT,
      noShowLevel: 1,
      suspendedUntil: nextWeek,
      isBlacklisted: false,
    },
    {
      email: 's6601005@kmutnb.ac.th',
      studentCode: '6601005',
      fullName: 'วรชัย ติดแบล็กลิสต์ (Blacklisted)',
      role: Role.STUDENT,
      noShowLevel: 0,
      suspendedUntil: null,
      isBlacklisted: true,
    },
    {
      email: 'staff01@kmutnb.ac.th',
      studentCode: null,
      fullName: 'เจ้าหน้าที่ยิม สมศักดิ์ (Staff)',
      role: Role.STAFF,
      noShowLevel: 0,
      suspendedUntil: null,
      isBlacklisted: false,
    },
    {
      email: 'admin01@kmutnb.ac.th',
      studentCode: null,
      fullName: 'ผู้ดูแลระบบ (Admin)',
      role: Role.ADMIN,
      noShowLevel: 0,
      suspendedUntil: null,
      isBlacklisted: false,
    },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: user,
    });
  }

  // Record initial blacklist audit entry if missing
  const blacklistedUser = await prisma.user.findUnique({
    where: { email: 's6601005@kmutnb.ac.th' },
  });
  const adminUser = await prisma.user.findUnique({
    where: { email: 'admin01@kmutnb.ac.th' },
  });
  if (blacklistedUser && adminUser) {
    const existingRecord = await prisma.blacklistRecord.findFirst({
      where: { userId: blacklistedUser.id },
    });
    if (!existingRecord) {
      await prisma.blacklistRecord.create({
        data: {
          userId: blacklistedUser.id,
          action: 'ADD',
          reason: 'Demo: เจตนาทำให้อุปกรณ์ชำรุด (ตัวอย่างข้อมูลทดสอบ)',
          actorId: adminUser.id,
        },
      });
    }
  }

  // 4. Seed today's sessions if none exist for today
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const existingSessions = await prisma.gymSession.count({
    where: { sessionDate: today },
  });

  if (existingSessions === 0) {
    // Open session starts 25 min from now so cancellation before 10m cutoff works immediately in testing
    const s1Start = new Date(now.getTime() + 25 * 60 * 1000);
    const s1End = new Date(s1Start.getTime() + 60 * 60 * 1000);
    const s2Start = new Date(s1End.getTime() + 10 * 60 * 1000);
    const s2End = new Date(s2Start.getTime() + 60 * 60 * 1000);
    const s3Start = new Date(s2End.getTime() + 10 * 60 * 1000);
    const s3End = new Date(s3Start.getTime() + 60 * 60 * 1000);

    await prisma.gymSession.createMany({
      data: [
        {
          name: 'รอบที่ 1 (รอบเปิดรับจองปัจจุบัน)',
          sessionDate: today,
          startAt: s1Start,
          endAt: s1End,
          ticketCapacity: 30,
          status: SessionStatus.OPEN,
          isPrimeTime: false,
        },
        {
          name: 'รอบที่ 2 (Prime Time)',
          sessionDate: today,
          startAt: s2Start,
          endAt: s2End,
          ticketCapacity: 30,
          status: SessionStatus.UPCOMING,
          isPrimeTime: true,
        },
        {
          name: 'รอบที่ 3 (รอบเย็น)',
          sessionDate: today,
          startAt: s3Start,
          endAt: s3End,
          ticketCapacity: 30,
          status: SessionStatus.UPCOMING,
          isPrimeTime: false,
        },
      ],
    });
  }

  // 5. Seed equipment condition items (separate from live queue occupancy - BR-18)
  const existingEquip = await prisma.equipmentItem.count();
  if (existingEquip === 0) {
    await prisma.equipmentItem.createMany({
      data: [
        {
          nameTh: 'ลู่วิ่งไฟฟ้า #1',
          nameEn: 'Treadmill #1',
          conditionStatus: EquipmentCondition.NORMAL,
          note: null,
        },
        {
          nameTh: 'ลู่วิ่งไฟฟ้า #2',
          nameEn: 'Treadmill #2',
          conditionStatus: EquipmentCondition.DAMAGED,
          note: 'สายพานมีเสียงดัง รอช่างตรวจสอบ',
        },
        {
          nameTh: 'ชุดดัมเบล',
          nameEn: 'Dumbbell Rack',
          conditionStatus: EquipmentCondition.NORMAL,
          note: null,
        },
        {
          nameTh: 'เครื่อง Smith Machine',
          nameEn: 'Smith Machine',
          conditionStatus: EquipmentCondition.OUT_OF_SERVICE,
          note: 'สลิงชำรุด งดใช้งานชั่วคราว',
        },
        {
          nameTh: 'จักรยานออกกำลังกาย #1',
          nameEn: 'Stationary Bike #1',
          conditionStatus: EquipmentCondition.NORMAL,
          note: null,
        },
      ],
    });
  }

  console.log('Seed completed successfully!');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

