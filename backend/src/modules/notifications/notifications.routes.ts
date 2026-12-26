import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { AuthRequest, requireAuth } from '../../middleware/auth';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req: AuthRequest, res, next) => {
  try {
    const items = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/:id/read', async (req: AuthRequest, res, next) => {
  try {
    const updated = await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.id },
      data: { isRead: true },
    });
    res.json({ success: true, data: { updated: updated.count } });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/read-all', async (req: AuthRequest, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ success: true, data: { ok: true } });
  } catch (err) {
    next(err);
  }
});

