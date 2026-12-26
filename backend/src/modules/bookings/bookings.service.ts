import { Booking, BookingSource, Prisma } from '@prisma/client';
import { getNow, getNowMs } from '../../lib/clock';
import { AppError } from '../../lib/errors';
import { getPolicyNumber } from '../../lib/policies';
import { prisma } from '../../lib/prisma';
import { isCurrentlySuspended } from '../../lib/userState';
import {
  emitBookingUpdated,
  emitNotificationNew,
  emitQueueUpdated,
  emitSlotOffered,
} from '../../realtime/socket';
import { getCurrentSession, getSessionSummary, syncSessionStatuses } from '../sessions/sessions.service';

export interface PostCommitEvents {
  sessionId: string;
  bookingUpdates: Array<{ userId: string; booking: unknown }>;
  slotOffers: Array<{ userId: string; bookingId: string; offerExpiresAt: Date }>;
  notifications: Array<{ userId: string; notification: unknown }>;
}

function emptyEvents(sessionId: string): PostCommitEvents {
  return { sessionId, bookingUpdates: [], slotOffers: [], notifications: [] };
}

export async function dispatchEvents(events: PostCommitEvents) {
  const summary = await getSessionSummary(events.sessionId);
  if (summary) emitQueueUpdated(summary);

  for (const b of events.bookingUpdates) {
    emitBookingUpdated(b.userId, b.booking);
  }
  for (const offer of events.slotOffers) {
    emitSlotOffered(offer.userId, {
      bookingId: offer.bookingId,
      offerExpiresAt: offer.offerExpiresAt,
    });
  }
  for (const n of events.notifications) {
    emitNotificationNew(n.userId, n.notification);
  }
}

async function lockSessionRow(tx: Prisma.TransactionClient, sessionId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string; ticket_capacity: number; status: string }>>`
    SELECT id, ticket_capacity, status::text
    FROM gym_sessions
    WHERE id = ${sessionId}
    FOR UPDATE
  `;
  if (rows.length === 0) {
    throw new AppError(404, 'SESSION_NOT_FOUND', 'ไม่พบรอบเวลาที่ระบุ', 'Gym session not found.');
  }
  return rows[0];
}

async function countOccupiedSlots(tx: Prisma.TransactionClient, sessionId: string): Promise<number> {
  return tx.booking.count({
    where: {
      sessionId,
      status: { in: ['RESERVED', 'OFFERED', 'CHECKED_IN'] },
    },
  });
}

export async function promoteNextWaitlisted(
  tx: Prisma.TransactionClient,
  sessionId: string,
  ticketCapacity: number,
  actorId: string | null,
  events: PostCommitEvents
): Promise<Booking | null> {
  const occupied = await countOccupiedSlots(tx, sessionId);
  if (occupied >= ticketCapacity) return null;

  const next = await tx.booking.findFirst({
    where: { sessionId, status: 'WAITLISTED' },
    orderBy: [{ queueNumber: 'asc' }, { createdAt: 'asc' }],
  });
  if (!next) return null;

  const timeoutMin = await getPolicyNumber(tx, 'backup_offer_timeout_minutes');
  const offerExpiresAt = new Date(getNowMs() + timeoutMin * 60 * 1000);

  const offered = await tx.booking.update({
    where: { id: next.id },
    data: {
      status: 'OFFERED',
      offerExpiresAt,
    },
    include: { session: true, ticket: true },
  });

  await tx.ticketEvent.create({
    data: {
      bookingId: offered.id,
      eventType: 'OFFERED',
      actorId,
      note: `Slot offered from backup queue (expires at ${offerExpiresAt.toISOString()})`,
    },
  });

  const notif = await tx.notification.create({
    data: {
      userId: offered.userId,
      type: 'SLOT_AVAILABLE',
      titleKey: 'notif.slot_available',
      payload: {
        bookingId: offered.id,
        sessionName: offered.session.name,
        offerExpiresAt: offerExpiresAt.toISOString(),
        timeoutMinutes: timeoutMin,
      },
    },
  });

  events.bookingUpdates.push({ userId: offered.userId, booking: offered });
  events.slotOffers.push({
    userId: offered.userId,
    bookingId: offered.id,
    offerExpiresAt,
  });
  events.notifications.push({ userId: offered.userId, notification: notif });

  return offered;
}

export async function createBooking(params: {
  userId: string;
  sessionId?: string;
  source: BookingSource;
  actorId: string;
}) {
  const { userId, source, actorId } = params;

  // Quick validation outside lock
  const targetSession = params.sessionId
    ? await prisma.gymSession.findUnique({ where: { id: params.sessionId } })
    : await getCurrentSession();

  if (!targetSession) {
    throw new AppError(404, 'SESSION_NOT_FOUND', 'ไม่มีรอบที่เปิดรับจองในขณะนี้', 'No active session available.');
  }

  const events = emptyEvents(targetSession.id);

  const booking = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน', 'User not found.');
    }

    // BR-15: Blacklist bans ALL access (both online and walk-in)
    if (user.isBlacklisted) {
      throw new AppError(
        403,
        'BLACKLISTED_USER',
        'บัญชีนี้ถูกขึ้นบัญชีดำ (Blacklist) ไม่สามารถใช้งานยิมทั้งออนไลน์และ Walk-in',
        'This account is blacklisted and prohibited from online and walk-in gym access.'
      );
    }

    // BR-14: Online suspension blocks ONLINE only; WALK_IN remains allowed
    if (source === 'ONLINE' && isCurrentlySuspended(user)) {
      throw new AppError(
        403,
        'ONLINE_SUSPENDED',
        'บัญชีถูกระงับสิทธิ์จองออนไลน์ชั่วคราว แต่ยังสามารถ Walk-in หน้ายิมได้',
        'Online booking is temporarily suspended. Walk-in booking is still allowed.'
      );
    }

    // Serialize capacity checks for this session to prevent overbooking beyond 30 physical tickets
    const locked = await lockSessionRow(tx, targetSession.id);

    // BR-03, BR-04, BR-05: Only 1 active/unreturned booking at a time
    const existingActive = await tx.booking.findFirst({
      where: {
        userId,
        status: { in: ['WAITLISTED', 'OFFERED', 'RESERVED', 'CHECKED_IN'] },
      },
    });
    if (existingActive) {
      throw new AppError(
        409,
        'ACTIVE_BOOKING_EXISTS',
        'คุณมีการจองหรือบัตรที่ยังไม่คืนอยู่ ไม่สามารถจองรอบใหม่ได้',
        'You already have an active booking or unreturned ticket.'
      );
    }

    const last = await tx.booking.findFirst({
      where: { sessionId: targetSession.id },
      orderBy: { queueNumber: 'desc' },
      select: { queueNumber: true },
    });
    const queueNumber = (last?.queueNumber ?? 0) + 1;

    // Enforce session hasn't ended yet relative to current/simulated clock
    const sessionRow = await tx.gymSession.findUnique({ where: { id: targetSession.id } });
    if (sessionRow && getNowMs() >= sessionRow.endAt.getTime()) {
      throw new AppError(
        409,
        'SESSION_CLOSED',
        'รอบนี้สิ้นสุดลงแล้ว ไม่สามารถจองได้',
        'This session has already ended.'
      );
    }

    const occupied = await countOccupiedSlots(tx, targetSession.id);
    const hasSeat = occupied < locked.ticket_capacity;
    const status = hasSeat ? 'RESERVED' : 'WAITLISTED';
    const now = getNow();

    const created = await tx.booking.create({
      data: {
        userId,
        sessionId: targetSession.id,
        source,
        status,
        queueNumber,
        waitlistJoinedAt: hasSeat ? null : now,
      },
      include: { session: true, ticket: true },
    });

    await tx.ticketEvent.create({
      data: {
        bookingId: created.id,
        eventType: 'CREATED',
        actorId,
        note: `${source} booking created as ${status} (#${queueNumber})`,
      },
    });

    const notif = await tx.notification.create({
      data: {
        userId,
        type: 'BOOKING_CHANGED',
        titleKey: hasSeat ? 'notif.booking_reserved' : 'notif.booking_waitlisted',
        payload: {
          bookingId: created.id,
          queueNumber,
          sessionName: created.session.name,
        },
      },
    });

    events.bookingUpdates.push({ userId, booking: created });
    events.notifications.push({ userId, notification: notif });

    return created;
  });

  await dispatchEvents(events);
  return booking;
}

export async function cancelBooking(params: {
  bookingId: string;
  actorId: string;
  isStaffOverride: boolean;
  reason?: string;
}) {
  const { bookingId, actorId, isStaffOverride, reason } = params;

  const existing = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { session: true },
  });
  if (!existing) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'ไม่พบรายการจองนี้', 'Booking not found.');
  }

  if (!isStaffOverride && existing.userId !== actorId) {
    throw new AppError(403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ยกเลิกรายการจองของผู้อื่น', 'Forbidden.');
  }

  const events = emptyEvents(existing.sessionId);

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await lockSessionRow(tx, existing.sessionId);
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { session: true },
    });
    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'ไม่พบรายการจองนี้', 'Booking not found.');
    }

    if (!['RESERVED', 'WAITLISTED', 'OFFERED'].includes(booking.status)) {
      throw new AppError(
        409,
        'CANNOT_CANCEL_STATUS',
        'ไม่สามารถยกเลิกรายการจองในสถานะนี้ได้',
        `Cannot cancel booking in status ${booking.status}.`
      );
    }

    // BR-07 & BR-08: Cutoff check for students
    if (!isStaffOverride) {
      const cutoffMinutes = await getPolicyNumber(tx, 'cancel_cutoff_minutes');
      const cutoffMs = booking.session.startAt.getTime() - cutoffMinutes * 60 * 1000;
      if (getNowMs() > cutoffMs && booking.status !== 'WAITLISTED') {
        throw new AppError(
          400,
          'CANCEL_CUTOFF_PASSED',
          `เลยเวลายกเลิกแล้ว (ต้องยกเลิกก่อนเริ่มรอบอย่างน้อย ${cutoffMinutes} นาที)`,
          `Cancellation cutoff passed (${cutoffMinutes} minutes before session start).`
        );
      }
    }

    const cancelled = await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED', offerExpiresAt: null },
      include: { session: true, ticket: true },
    });

    await tx.ticketEvent.create({
      data: {
        bookingId: booking.id,
        eventType: 'CANCELLED',
        actorId,
        note: reason ?? (isStaffOverride ? 'Cancelled by staff' : 'Cancelled by student'),
      },
    });

    if (isStaffOverride) {
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'BOOKING_CANCEL_BY_STAFF',
          entityType: 'Booking',
          entityId: booking.id,
          beforeState: { status: booking.status },
          afterState: { status: 'CANCELLED', reason: reason ?? null },
        },
      });
    }

    const notif = await tx.notification.create({
      data: {
        userId: booking.userId,
        type: 'BOOKING_CHANGED',
        titleKey: 'notif.booking_cancelled',
        payload: { bookingId: booking.id, sessionName: booking.session.name, reason: reason ?? null },
      },
    });
    events.bookingUpdates.push({ userId: booking.userId, booking: cancelled });
    events.notifications.push({ userId: booking.userId, notification: notif });

    // Freeing a reserved/offered slot promotes next waiting person in the SAME session
    if (booking.status === 'RESERVED' || booking.status === 'OFFERED') {
      await promoteNextWaitlisted(tx, booking.sessionId, locked.ticket_capacity, actorId, events);
    }

    return cancelled;
  });

  await dispatchEvents(events);
  return updated;
}

export async function acceptOffer(bookingId: string, userId: string) {
  const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!existing) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'ไม่พบรายการจองนี้', 'Booking not found.');
  }
  if (existing.userId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'ไม่มีสิทธิ์ยืนยันสิทธิ์ของผู้อื่น', 'Forbidden.');
  }

  const events = emptyEvents(existing.sessionId);

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await lockSessionRow(tx, existing.sessionId);
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { session: true },
    });
    if (!booking || booking.status !== 'OFFERED') {
      throw new AppError(
        409,
        'OFFER_NOT_AVAILABLE',
        'สิทธิ์คิวสำรองนี้ไม่สามารถยืนยันได้แล้ว',
        'Backup offer is no longer available.'
      );
    }

    if (booking.offerExpiresAt && booking.offerExpiresAt.getTime() < getNowMs()) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'EXPIRED', offerExpiresAt: null },
      });
      await tx.ticketEvent.create({
        data: { bookingId: booking.id, eventType: 'EXPIRED', actorId: null, note: 'Offer expired before acceptance' },
      });
      await promoteNextWaitlisted(tx, booking.sessionId, locked.ticket_capacity, null, events);
      throw new AppError(
        410,
        'OFFER_EXPIRED',
        'หมดเวลายืนยันรับสิทธิ์คิวสำรองแล้ว ระบบส่งต่อให้คิวถัดไปเรียบร้อย',
        'Backup queue offer has expired.'
      );
    }

    const reserved = await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'RESERVED', offerExpiresAt: null },
      include: { session: true, ticket: true },
    });

    await tx.ticketEvent.create({
      data: {
        bookingId: booking.id,
        eventType: 'CREATED',
        actorId: userId,
        note: 'Accepted backup queue offer -> RESERVED',
      },
    });

    events.bookingUpdates.push({ userId, booking: reserved });
    return reserved;
  });

  await dispatchEvents(events);
  return updated;
}

export async function checkInBooking(params: {
  bookingId: string;
  ticketId: number;
  staffId: string;
}) {
  const { bookingId, ticketId, staffId } = params;

  const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!existing) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'ไม่พบรายการจองนี้', 'Booking not found.');
  }

  const events = emptyEvents(existing.sessionId);

  const updated = await prisma.$transaction(async (tx) => {
    await lockSessionRow(tx, existing.sessionId);

    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { user: true, session: true },
    });
    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'ไม่พบรายการจองนี้', 'Booking not found.');
    }

    if (booking.user.isBlacklisted) {
      throw new AppError(
        403,
        'BLACKLISTED_USER',
        'ผู้ใช้ติด Blacklist ห้ามจ่ายบัตรเข้ายิม',
        'User is blacklisted and cannot be checked in.'
      );
    }

    if (booking.status !== 'RESERVED') {
      throw new AppError(
        409,
        'INVALID_BOOKING_STATUS',
        'จ่ายบัตรได้เฉพาะรายการที่มีสถานะ RESERVED เท่านั้น',
        `Cannot check in booking in status ${booking.status}.`
      );
    }

    const ticket = await tx.physicalTicket.findUnique({ where: { id: ticketId } });
    if (!ticket || ticket.status !== 'AVAILABLE' || ticket.currentBookingId !== null) {
      throw new AppError(
        409,
        'TICKET_UNAVAILABLE',
        'บัตรใบนี้ถูกใช้งานอยู่หรือไม่พร้อมจ่าย',
        'Physical ticket is not available.'
      );
    }

    await tx.physicalTicket.update({
      where: { id: ticket.id },
      data: { status: 'ISSUED', currentBookingId: booking.id },
    });

    const checkedIn = await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'CHECKED_IN', ticketId: ticket.id, checkedInAt: getNow() },
      include: { session: true, ticket: true },
    });

    await tx.ticketEvent.create({
      data: {
        bookingId: booking.id,
        eventType: 'CHECKED_IN',
        actorId: staffId,
        note: `Verified student ID & attire; issued ${ticket.code}`,
      },
    });

    const notif = await tx.notification.create({
      data: {
        userId: booking.userId,
        type: 'BOOKING_CHANGED',
        titleKey: 'notif.checked_in',
        payload: { bookingId: booking.id, ticketCode: ticket.code },
      },
    });

    events.bookingUpdates.push({ userId: booking.userId, booking: checkedIn });
    events.notifications.push({ userId: booking.userId, notification: notif });
    return checkedIn;
  });

  await dispatchEvents(events);
  return updated;
}

export async function returnTicket(params: { bookingId: string; staffId: string }) {
  const { bookingId, staffId } = params;

  const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!existing) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'ไม่พบรายการจองนี้', 'Booking not found.');
  }

  const events = emptyEvents(existing.sessionId);

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await lockSessionRow(tx, existing.sessionId);

    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { session: true, ticket: true },
    });
    if (!booking || booking.status !== 'CHECKED_IN') {
      throw new AppError(
        409,
        'INVALID_BOOKING_STATUS',
        'รับคืนบัตรได้เฉพาะรายการที่กำลังใช้งานอยู่ (CHECKED_IN)',
        'Only CHECKED_IN bookings can return a ticket.'
      );
    }

    const now = getNow();
    const isEarlyReturn = now.getTime() < booking.session.endAt.getTime();

    if (booking.ticketId !== null) {
      await tx.physicalTicket.update({
        where: { id: booking.ticketId },
        data: { status: 'AVAILABLE', currentBookingId: null },
      });
    }

    const returned = await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'RETURNED', returnedAt: now },
      include: { session: true, ticket: true },
    });

    await tx.ticketEvent.create({
      data: {
        bookingId: booking.id,
        eventType: isEarlyReturn ? 'EARLY_RETURN' : 'RETURNED',
        actorId: staffId,
        note: `Ticket ${booking.ticket?.code ?? '-'} returned${isEarlyReturn ? ' early' : ''}`,
      },
    });

    const notif = await tx.notification.create({
      data: {
        userId: booking.userId,
        type: 'BOOKING_CHANGED',
        titleKey: 'notif.ticket_returned',
        payload: { bookingId: booking.id, ticketCode: booking.ticket?.code ?? null },
      },
    });

    events.bookingUpdates.push({ userId: booking.userId, booking: returned });
    events.notifications.push({ userId: booking.userId, notification: notif });

    // Early return / freed ticket promotes next waiting person in the SAME session
    await promoteNextWaitlisted(tx, booking.sessionId, locked.ticket_capacity, staffId, events);

    return returned;
  });

  await dispatchEvents(events);
  return updated;
}

export async function markNoShow(params: { bookingId: string; staffId: string | null; note?: string }) {
  const { bookingId, staffId, note } = params;

  const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!existing) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'ไม่พบรายการจองนี้', 'Booking not found.');
  }

  const events = emptyEvents(existing.sessionId);

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await lockSessionRow(tx, existing.sessionId);

    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { session: true, user: true },
    });
    if (!booking || booking.status !== 'RESERVED') {
      throw new AppError(
        409,
        'INVALID_BOOKING_STATUS',
        'บันทึก No-show ได้เฉพาะรายการที่ยังไม่ได้รับบัตร (RESERVED)',
        'Only RESERVED bookings can be marked as no-show.'
      );
    }

    const noShow = await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'NO_SHOW' },
      include: { session: true, ticket: true },
    });

    // Progressive online-booking suspension (Section 9.4 — distinct from Blacklist!)
    // Default steps: 1st offence = 1 week, 2nd = 2 weeks, 3rd+ = 4 weeks (1 month)
    const rawSteps = await tx.systemPolicy.findUnique({ where: { key: 'penalty_week_steps' } });
    const weekSteps = (rawSteps?.value ?? '1,2,4')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    const steps = weekSteps.length > 0 ? weekSteps : [1, 2, 4];

    const nextLevel = booking.user.noShowLevel + 1;
    const stepWeeks = steps[Math.min(nextLevel - 1, steps.length - 1)];
    const suspendStart = getNow();
    const suspendEnd = new Date(suspendStart.getTime() + stepWeeks * 7 * 24 * 60 * 60 * 1000);

    await tx.user.update({
      where: { id: booking.userId },
      data: {
        noShowLevel: nextLevel,
        suspendedUntil: suspendEnd,
      },
    });

    await tx.penaltyRecord.create({
      data: {
        userId: booking.userId,
        bookingId: booking.id,
        offenceLevel: nextLevel,
        suspendStart,
        suspendEnd,
        reason: note ?? `No-show offence #${nextLevel}: online booking suspended for ${stepWeeks} week(s)`,
      },
    });

    await tx.ticketEvent.create({
      data: {
        bookingId: booking.id,
        eventType: 'NO_SHOW',
        actorId: staffId,
        note: note ?? `Marked as no-show (offence #${nextLevel}, online suspended ${stepWeeks}w)`,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: staffId,
        action: 'BOOKING_NO_SHOW',
        entityType: 'Booking',
        entityId: booking.id,
        beforeState: {
          status: booking.status,
          noShowLevel: booking.user.noShowLevel,
          suspendedUntil: booking.user.suspendedUntil,
        },
        afterState: {
          status: 'NO_SHOW',
          noShowLevel: nextLevel,
          suspendedUntil: suspendEnd,
          suspendWeeks: stepWeeks,
          note: note ?? null,
        },
      },
    });

    const notif = await tx.notification.create({
      data: {
        userId: booking.userId,
        type: 'BOOKING_CHANGED',
        titleKey: 'notif.no_show',
        payload: {
          bookingId: booking.id,
          sessionName: booking.session.name,
          offenceLevel: nextLevel,
          suspendWeeks: stepWeeks,
          suspendedUntil: suspendEnd.toISOString(),
        },
      },
    });

    events.bookingUpdates.push({ userId: booking.userId, booking: noShow });
    events.notifications.push({ userId: booking.userId, notification: notif });

    // BR-12: Release no-show place to next eligible waiting person in the SAME round
    await promoteNextWaitlisted(tx, booking.sessionId, locked.ticket_capacity, staffId, events);

    return noShow;
  });

  await dispatchEvents(events);
  return updated;
}

export async function expireOverdueOffers(): Promise<number> {
  const nowMs = getNowMs();
  const overdue = await prisma.booking.findMany({
    where: {
      status: 'OFFERED',
      offerExpiresAt: { lt: new Date(nowMs) },
    },
    select: { id: true, sessionId: true },
    take: 20,
  });

  let expiredCount = 0;
  for (const row of overdue) {
    const events = emptyEvents(row.sessionId);
    await prisma.$transaction(async (tx) => {
      const locked = await lockSessionRow(tx, row.sessionId);
      const fresh = await tx.booking.findUnique({ where: { id: row.id } });
      if (!fresh || fresh.status !== 'OFFERED') return;
      if (!fresh.offerExpiresAt || fresh.offerExpiresAt.getTime() >= getNowMs()) return;

      const expired = await tx.booking.update({
        where: { id: fresh.id },
        data: { status: 'EXPIRED', offerExpiresAt: null },
        include: { session: true, ticket: true },
      });

      await tx.ticketEvent.create({
        data: {
          bookingId: fresh.id,
          eventType: 'EXPIRED',
          actorId: null,
          note: 'Backup offer timed out automatically',
        },
      });

      events.bookingUpdates.push({ userId: fresh.userId, booking: expired });
      await promoteNextWaitlisted(tx, fresh.sessionId, locked.ticket_capacity, null, events);
      expiredCount++;
    });
    await dispatchEvents(events);
  }
  return expiredCount;
}

/**
 * Automatically marks RESERVED bookings as NO_SHOW once the (real or simulated) clock
 * passes session.startAt + late_grace_period_minutes (BR-09..BR-12).
 */
export async function autoMarkOverdueNoShows(): Promise<number> {
  const graceMinutes = await getPolicyNumber(prisma, 'late_grace_period_minutes');
  const nowMs = getNowMs();

  const overdueReserved = await prisma.booking.findMany({
    where: { status: 'RESERVED' },
    include: { session: true },
  });

  const targets = overdueReserved.filter(
    (b) => nowMs > b.session.startAt.getTime() + graceMinutes * 60 * 1000
  );

  let count = 0;
  for (const target of targets) {
    try {
      await markNoShow({
        bookingId: target.id,
        staffId: null,
        note: `Auto no-show: arrived past ${graceMinutes} min grace period`,
      });
      count++;
    } catch {
      // Skip if booking state already changed concurrently
    }
  }
  return count;
}

/**
 * Runs all time-dependent transitions after a simulated clock jump (or periodically).
 */
export async function syncTimeBasedRules() {
  const sessionsUpdated = await syncSessionStatuses();
  const expiredOffers = await expireOverdueOffers();
  const autoNoShows = await autoMarkOverdueNoShows();
  return { sessionsUpdated, expiredOffers, autoNoShows };
}

