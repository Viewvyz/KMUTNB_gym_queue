import { GymSession, Prisma, PrismaClient } from '@prisma/client';
import { getPolicyNumber } from '../../lib/policies';
import { prisma } from '../../lib/prisma';

type DbClient = PrismaClient | Prisma.TransactionClient;

export async function getCurrentSession(db: DbClient = prisma): Promise<GymSession | null> {
  // Prefer currently OPEN or ACTIVE session, otherwise earliest UPCOMING
  const active = await db.gymSession.findFirst({
    where: { status: { in: ['OPEN', 'ACTIVE'] } },
    orderBy: { startAt: 'asc' },
  });
  if (active) return active;

  return db.gymSession.findFirst({
    where: { status: 'UPCOMING' },
    orderBy: { startAt: 'asc' },
  });
}

export async function getSessionSummary(sessionId?: string, db: DbClient = prisma) {
  const session = sessionId
    ? await db.gymSession.findUnique({ where: { id: sessionId } })
    : await getCurrentSession(db);

  if (!session) return null;

  const [grouped, cancelCutoffMinutes, gracePeriodMinutes, offerTimeoutMinutes] = await Promise.all([
    db.booking.groupBy({
      by: ['status'],
      where: {
        sessionId: session.id,
        status: { in: ['RESERVED', 'OFFERED', 'CHECKED_IN', 'WAITLISTED'] },
      },
      _count: { _all: true },
    }),
    getPolicyNumber(db, 'cancel_cutoff_minutes'),
    getPolicyNumber(db, 'late_grace_period_minutes'),
    getPolicyNumber(db, 'backup_offer_timeout_minutes'),
  ]);

  const counts = new Map<string, number>();
  for (const row of grouped) {
    counts.set(row.status, row._count._all);
  }

  const reservedCount = counts.get('RESERVED') ?? 0;
  const offeredCount = counts.get('OFFERED') ?? 0;
  const checkedInCount = counts.get('CHECKED_IN') ?? 0;
  const waitingCount = counts.get('WAITLISTED') ?? 0;
  const occupiedSlots = reservedCount + offeredCount + checkedInCount;
  const availableTickets = Math.max(0, session.ticketCapacity - occupiedSlots);

  // Rough ETA for waiting users (~4 min turnover assumption per position ahead when full)
  const estimatedWaitMinutes = availableTickets > 0 ? 0 : Math.max(5, waitingCount * 4);

  // Strict privacy: aggregate numbers only, no personal data exposed
  return {
    id: session.id,
    name: session.name,
    sessionDate: session.sessionDate,
    startAt: session.startAt,
    endAt: session.endAt,
    status: session.status,
    isPrimeTime: session.isPrimeTime,
    ticketCapacity: session.ticketCapacity,
    availableTickets,
    reservedCount,
    offeredCount,
    checkedInCount,
    waitingCount,
    estimatedWaitMinutes,
    policies: {
      cancelCutoffMinutes,
      gracePeriodMinutes,
      offerTimeoutMinutes,
    },
  };
}

