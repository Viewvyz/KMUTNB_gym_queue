import { GymSession, Prisma, PrismaClient, SessionStatus } from '@prisma/client';
import { getNow, getNowMs } from '../../lib/clock';
import { getPolicyNumber } from '../../lib/policies';
import { prisma } from '../../lib/prisma';

type DbClient = PrismaClient | Prisma.TransactionClient;

const OPEN_WINDOW_MINUTES_BEFORE_START = 60;

export function computeSessionStatusAt(
  session: Pick<GymSession, 'startAt' | 'endAt'>,
  nowMs: number,
  isEarliestUpcoming = false
): SessionStatus {
  if (nowMs >= session.endAt.getTime()) return SessionStatus.CLOSED;
  if (nowMs >= session.startAt.getTime()) return SessionStatus.ACTIVE;
  if (
    isEarliestUpcoming ||
    nowMs >= session.startAt.getTime() - OPEN_WINDOW_MINUTES_BEFORE_START * 60 * 1000
  ) {
    return SessionStatus.OPEN;
  }
  return SessionStatus.UPCOMING;
}

/**
 * Synchronizes gym_sessions.status in DB with the current (real or simulated) clock
 * so both the API and Prisma Studio reflect which round is UPCOMING/OPEN/ACTIVE/CLOSED.
 */
export async function syncSessionStatuses(db: DbClient = prisma): Promise<number> {
  const nowMs = getNowMs();
  const sessions = await db.gymSession.findMany({
    orderBy: { startAt: 'asc' },
  });

  const earliestNonEnded = sessions.find((s) => s.endAt.getTime() > nowMs);
  let changed = 0;

  for (const s of sessions) {
    const isEarliest = earliestNonEnded?.id === s.id;
    const expected = computeSessionStatusAt(s, nowMs, isEarliest);
    if (s.status !== expected) {
      await db.gymSession.update({
        where: { id: s.id },
        data: { status: expected },
      });
      changed++;
    }
  }
  return changed;
}

export async function getCurrentSession(db: DbClient = prisma): Promise<GymSession | null> {
  const now = getNow();
  // Prefer the earliest session that has NOT ended yet (ACTIVE, OPEN, or next UPCOMING)
  const current = await db.gymSession.findFirst({
    where: { endAt: { gt: now } },
    orderBy: { startAt: 'asc' },
  });
  if (current) return current;

  // If all sessions have already ended relative to simulated time, return the latest session
  // so UI clearly displays it as CLOSED rather than disappearing completely.
  return db.gymSession.findFirst({
    orderBy: { startAt: 'desc' },
  });
}

export async function getSessionSummary(sessionId?: string, db: DbClient = prisma) {
  const session = sessionId
    ? await db.gymSession.findUnique({ where: { id: sessionId } })
    : await getCurrentSession(db);

  if (!session) return null;

  const nowMs = getNowMs();
  const [allNonEnded, grouped, cancelCutoffMinutes, gracePeriodMinutes, offerTimeoutMinutes] =
    await Promise.all([
      db.gymSession.findFirst({
        where: { endAt: { gt: new Date(nowMs) } },
        orderBy: { startAt: 'asc' },
        select: { id: true },
      }),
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

  const effectiveStatus = computeSessionStatusAt(session, nowMs, allNonEnded?.id === session.id);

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
  const estimatedWaitMinutes = availableTickets > 0 ? 0 : Math.max(5, waitingCount * 4);

  const cancelDeadline = new Date(session.startAt.getTime() - cancelCutoffMinutes * 60 * 1000);
  const graceDeadline = new Date(session.startAt.getTime() + gracePeriodMinutes * 60 * 1000);
  const isCancelAllowed = nowMs <= cancelDeadline.getTime();
  const isGraceExpired = nowMs > graceDeadline.getTime();

  // Strict privacy: aggregate numbers only, no personal data exposed
  return {
    id: session.id,
    name: session.name,
    sessionDate: session.sessionDate,
    startAt: session.startAt,
    endAt: session.endAt,
    status: effectiveStatus,
    isPrimeTime: session.isPrimeTime,
    ticketCapacity: session.ticketCapacity,
    availableTickets,
    reservedCount,
    offeredCount,
    checkedInCount,
    waitingCount,
    estimatedWaitMinutes,
    cancelDeadline,
    graceDeadline,
    isCancelAllowed,
    isGraceExpired,
    policies: {
      cancelCutoffMinutes,
      gracePeriodMinutes,
      offerTimeoutMinutes,
    },
  };
}
