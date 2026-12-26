import { Router } from 'express';
import { z } from 'zod';
import { isDevAuthAllowed } from '../../config/env';
import {
  getClockState,
  resetClockToRealNow,
  setClockIso,
  shiftClock,
} from '../../lib/clock';
import { AppError } from '../../lib/errors';
import { emitClockUpdated, emitQueueUpdated } from '../../realtime/socket';
import { syncTimeBasedRules } from '../bookings/bookings.service';
import { getSessionSummary } from '../sessions/sessions.service';

export const debugRouter = Router();

debugRouter.use((_req, _res, next) => {
  if (!isDevAuthAllowed()) {
    return next(
      new AppError(404, 'NOT_FOUND', 'ปิดโหมด Debugger ในระบบจริง', 'Debug clock is disabled in production.')
    );
  }
  next();
});

async function respondWithSyncedClock(res: import('express').Response) {
  const triggered = await syncTimeBasedRules();
  const clock = getClockState();
  const currentSession = await getSessionSummary();

  emitClockUpdated({ clock, triggered, currentSession });
  if (currentSession) emitQueueUpdated(currentSession);

  res.json({
    success: true,
    data: {
      ...clock,
      triggered,
      currentSession,
    },
  });
}

debugRouter.get('/clock', async (_req, res, next) => {
  try {
    const currentSession = await getSessionSummary();
    res.json({
      success: true,
      data: {
        ...getClockState(),
        currentSession,
      },
    });
  } catch (err) {
    next(err);
  }
});

debugRouter.post('/clock/shift', async (req, res, next) => {
  try {
    const body = z
      .object({
        unit: z.enum(['minute', 'hour', 'day', 'week', 'year']),
        amount: z.number().int().min(-365).max(365),
      })
      .parse(req.body);

    shiftClock(body.unit, body.amount);
    await respondWithSyncedClock(res);
  } catch (err) {
    next(err);
  }
});

debugRouter.post('/clock/set', async (req, res, next) => {
  try {
    const body = z.object({ iso: z.string().datetime() }).parse(req.body);
    setClockIso(body.iso);
    await respondWithSyncedClock(res);
  } catch (err) {
    next(err);
  }
});

debugRouter.post('/clock/reset', async (_req, res, next) => {
  try {
    resetClockToRealNow();
    await respondWithSyncedClock(res);
  } catch (err) {
    next(err);
  }
});

