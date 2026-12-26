import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { getSessionSummary } from './sessions.service';

export const sessionsRouter = Router();

sessionsRouter.get('/current', async (_req, res, next) => {
  try {
    const summary = await getSessionSummary();
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

sessionsRouter.get('/', async (_req, res, next) => {
  try {
    const sessions = await prisma.gymSession.findMany({
      orderBy: { startAt: 'asc' },
      take: 20,
    });
    const summaries = await Promise.all(sessions.map((s) => getSessionSummary(s.id)));
    res.json({ success: true, data: summaries.filter(Boolean) });
  } catch (err) {
    next(err);
  }
});

