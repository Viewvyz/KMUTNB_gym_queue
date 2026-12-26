import { Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { toUserDto } from '../../lib/userState';
import { AuthRequest, requireAuth, requireRole } from '../../middleware/auth';
import { emitQueueUpdated } from '../../realtime/socket';
import { getSessionSummary } from '../sessions/sessions.service';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(Role.STAFF, Role.ADMIN));

adminRouter.get('/users', async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { email: 'asc' }],
    });
    res.json({ success: true, data: users.map(toUserDto) });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users/:id/history', async (req, res, next) => {
  try {
    const [penalties, blacklists] = await Promise.all([
      prisma.penaltyRecord.findMany({
        where: { userId: req.params.id },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.blacklistRecord.findMany({
        where: { userId: req.params.id },
        include: { actor: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    res.json({ success: true, data: { penalties, blacklists } });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/policies', requireRole(Role.ADMIN), async (_req, res, next) => {
  try {
    const policies = await prisma.systemPolicy.findMany({ orderBy: { key: 'asc' } });
    res.json({ success: true, data: policies });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/policies/:key', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ value: z.string().min(1).max(100) }).parse(req.body);
    const existing = await prisma.systemPolicy.findUnique({ where: { key: req.params.key } });
    if (!existing) {
      throw new AppError(404, 'POLICY_NOT_FOUND', 'ไม่พบค่าการตั้งค่านี้', 'Policy key not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.systemPolicy.update({
        where: { key: req.params.key },
        data: { value: body.value, updatedBy: req.user!.id },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'POLICY_UPDATE',
          entityType: 'SystemPolicy',
          entityId: req.params.key,
          beforeState: { value: existing.value },
          afterState: { value: body.value },
        },
      });
      return next;
    });

    const summary = await getSessionSummary();
    if (summary) emitQueueUpdated(summary);

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/users/:id/blacklist', async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ reason: z.string().min(2).max(500) }).parse(req.body);
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบผู้ใช้งาน', 'User not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: target.id },
        data: { isBlacklisted: true },
      });
      await tx.blacklistRecord.create({
        data: {
          userId: target.id,
          action: 'ADD',
          reason: body.reason,
          actorId: req.user!.id,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'BLACKLIST_ADD',
          entityType: 'User',
          entityId: target.id,
          beforeState: { isBlacklisted: target.isBlacklisted },
          afterState: { isBlacklisted: true, reason: body.reason },
        },
      });
      return user;
    });

    res.json({ success: true, data: toUserDto(updated) });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/users/:id/blacklist', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim()
      : 'Removed from blacklist by admin';

    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบผู้ใช้งาน', 'User not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: target.id },
        data: { isBlacklisted: false },
      });
      await tx.blacklistRecord.create({
        data: {
          userId: target.id,
          action: 'REMOVE',
          reason,
          actorId: req.user!.id,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'BLACKLIST_REMOVE',
          entityType: 'User',
          entityId: target.id,
          beforeState: { isBlacklisted: target.isBlacklisted },
          afterState: { isBlacklisted: false, reason },
        },
      });
      return user;
    });

    res.json({ success: true, data: toUserDto(updated) });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', requireRole(Role.ADMIN), async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: { actor: { select: { fullName: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/analytics/summary', requireRole(Role.ADMIN), async (_req, res, next) => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [totalVisitsToday, uniqueVisitors, totalBookingsToday] = await Promise.all([
      prisma.pageVisit.count({ where: { visitedAt: { gte: startOfDay } } }),
      prisma.pageVisit.groupBy({
        by: ['anonVisitorHash'],
        where: { visitedAt: { gte: startOfDay } },
      }),
      prisma.booking.count({ where: { createdAt: { gte: startOfDay } } }),
    ]);

    res.json({
      success: true,
      data: {
        totalVisitsToday,
        uniqueVisitorsToday: uniqueVisitors.length,
        totalBookingsToday,
      },
    });
  } catch (err) {
    next(err);
  }
});

