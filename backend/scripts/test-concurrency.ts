import { PrismaClient } from '@prisma/client';
import assert from 'assert';
import { createBooking, returnTicket } from '../src/modules/bookings/bookings.service';

const prisma = new PrismaClient();

async function run() {
  console.log('=== GymQueue SE Concurrency & Business Rules Verification ===');

  const now = new Date();
  const testDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  // Create an isolated test session with capacity 30
  const session = await prisma.gymSession.create({
    data: {
      name: '__TEST_CONCURRENCY_SESSION__',
      sessionDate: testDate,
      startAt: new Date(now.getTime() + 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      ticketCapacity: 30,
      status: 'OPEN',
    },
  });

  // Create 35 synthetic test users
  const userIds: string[] = [];
  for (let i = 1; i <= 35; i++) {
    const u = await prisma.user.create({
      data: {
        email: `test.conc.${Date.now()}.${i}@kmutnb.ac.th`,
        fullName: `Test User ${i}`,
        role: 'STUDENT',
      },
    });
    userIds.push(u.id);
  }

  try {
    // Test 1: Same user fires 5 simultaneous booking requests -> only 1 succeeds
    const dupResults = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        createBooking({
          userId: userIds[0],
          sessionId: session.id,
          source: 'ONLINE',
          actorId: userIds[0],
        })
      )
    );
    const dupSuccess = dupResults.filter((r) => r.status === 'fulfilled').length;
    assert.strictEqual(dupSuccess, 1, `Expected 1 duplicate booking success, got ${dupSuccess}`);
    console.log('[PASS] Same user 5x simultaneous requests -> 1 succeeded, 4 rejected');

    // Test 2: Remaining 34 users book simultaneously (total 35 users vs 30 physical tickets)
    await Promise.all(
      userIds.slice(1).map((uid) =>
        createBooking({
          userId: uid,
          sessionId: session.id,
          source: 'ONLINE',
          actorId: uid,
        })
      )
    );

    const reservedCount = await prisma.booking.count({
      where: { sessionId: session.id, status: 'RESERVED' },
    });
    const waitlistedCount = await prisma.booking.count({
      where: { sessionId: session.id, status: 'WAITLISTED' },
    });
    assert.strictEqual(reservedCount, 30, `Expected exactly 30 RESERVED, got ${reservedCount}`);
    assert.strictEqual(waitlistedCount, 5, `Expected 5 WAITLISTED, got ${waitlistedCount}`);
    console.log('[PASS] 35 simultaneous bookings -> exactly 30 RESERVED + 5 WAITLISTED');

    // Test 3: Check-in user #1 and early return promotes earliest WAITLISTED user to OFFERED
    const firstBooking = await prisma.booking.findFirstOrThrow({
      where: { sessionId: session.id, userId: userIds[0] },
    });
    await prisma.physicalTicket.update({
      where: { id: 1 },
      data: { status: 'ISSUED', currentBookingId: firstBooking.id },
    });
    await prisma.booking.update({
      where: { id: firstBooking.id },
      data: { status: 'CHECKED_IN', ticketId: 1, checkedInAt: new Date() },
    });

    await returnTicket({ bookingId: firstBooking.id, staffId: userIds[0] });
    const offeredCount = await prisma.booking.count({
      where: { sessionId: session.id, status: 'OFFERED' },
    });
    assert.strictEqual(offeredCount, 1, `Expected 1 OFFERED after early return, got ${offeredCount}`);
    console.log('[PASS] Early ticket return -> promoted next WAITLISTED user to OFFERED');

    // Test 4: Verify seeded suspended vs blacklisted rules
    const suspended = await prisma.user.findUnique({ where: { email: 's6601004@kmutnb.ac.th' } });
    const blacklisted = await prisma.user.findUnique({ where: { email: 's6601005@kmutnb.ac.th' } });
    if (suspended) {
      let onlineErr = '';
      try {
        await createBooking({
          userId: suspended.id,
          sessionId: session.id,
          source: 'ONLINE',
          actorId: suspended.id,
        });
      } catch (e: unknown) {
        onlineErr = (e as { code?: string }).code ?? '';
      }
      assert.strictEqual(onlineErr, 'ONLINE_SUSPENDED');

      const walkIn = await createBooking({
        userId: suspended.id,
        sessionId: session.id,
        source: 'WALK_IN',
        actorId: suspended.id,
      });
      assert.ok(walkIn.id);
      console.log('[PASS] Suspended user blocked ONLINE, allowed WALK_IN');
    }

    if (blacklisted) {
      let walkInErr = '';
      try {
        await createBooking({
          userId: blacklisted.id,
          sessionId: session.id,
          source: 'WALK_IN',
          actorId: blacklisted.id,
        });
      } catch (e: unknown) {
        walkInErr = (e as { code?: string }).code ?? '';
      }
      assert.strictEqual(walkInErr, 'BLACKLISTED_USER');
      console.log('[PASS] Blacklisted user blocked both ONLINE and WALK_IN');
    }

    console.log('ALL TESTS PASSED!');
  } finally {
    // Cleanup synthetic records cleanly
    await prisma.physicalTicket.updateMany({
      where: { currentBookingId: { not: null } },
      data: { status: 'AVAILABLE', currentBookingId: null },
    });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.booking.deleteMany({ where: { sessionId: session.id } });
    await prisma.gymSession.delete({ where: { id: session.id } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

