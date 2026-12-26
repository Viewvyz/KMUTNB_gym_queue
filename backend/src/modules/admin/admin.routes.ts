import { Role, SessionStatus, TicketStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { getNow } from '../../lib/clock';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { toUserDto } from '../../lib/userState';
import { AuthRequest, requireAuth, requireRole } from '../../middleware/auth';
import { emitBookingUpdated, emitEquipmentUpdated, emitQueueUpdated } from '../../realtime/socket';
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
    const startOfDay = getNow();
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

// --- Full Admin CRUD & Override Controls (logged in AuditLog, real-time emitted) ---

// 1) Update user (role, noShowLevel, suspendedUntil, fullName)
adminRouter.patch('/users/:id', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        fullName: z.string().min(1).max(200).optional(),
        role: z.nativeEnum(Role).optional(),
        noShowLevel: z.number().int().min(0).max(10).optional(),
        suspendedUntil: z.string().datetime().nullable().optional(),
      })
      .parse(req.body);

    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบผู้ใช้งาน', 'User not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: { id: target.id },
        data: {
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.role !== undefined ? { role: body.role } : {}),
          ...(body.noShowLevel !== undefined ? { noShowLevel: body.noShowLevel } : {}),
          ...(body.suspendedUntil !== undefined
            ? { suspendedUntil: body.suspendedUntil === null ? null : new Date(body.suspendedUntil) }
            : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'USER_ADMIN_UPDATE',
          entityType: 'User',
          entityId: target.id,
          beforeState: {
            fullName: target.fullName,
            role: target.role,
            noShowLevel: target.noShowLevel,
            suspendedUntil: target.suspendedUntil,
          },
          afterState: {
            fullName: next.fullName,
            role: next.role,
            noShowLevel: next.noShowLevel,
            suspendedUntil: next.suspendedUntil,
          },
        },
      });
      return next;
    });

    emitBookingUpdated(updated.id, { userUpdated: true });
    res.json({ success: true, data: toUserDto(updated) });
  } catch (err) {
    next(err);
  }
});

// 2) One-click Reset Penalty (clears noShowLevel & suspendedUntil, marks PenaltyRecord overridden)
adminRouter.post('/users/:id/reset-penalty', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบผู้ใช้งาน', 'User not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: { id: target.id },
        data: { noShowLevel: 0, suspendedUntil: null },
      });
      await tx.penaltyRecord.updateMany({
        where: { userId: target.id, overriddenBy: null },
        data: { overriddenBy: req.user!.id },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'PENALTY_RESET',
          entityType: 'User',
          entityId: target.id,
          beforeState: {
            noShowLevel: target.noShowLevel,
            suspendedUntil: target.suspendedUntil,
          },
          afterState: { noShowLevel: 0, suspendedUntil: null },
        },
      });
      return next;
    });

    emitBookingUpdated(updated.id, { userUpdated: true });
    res.json({ success: true, data: toUserDto(updated) });
  } catch (err) {
    next(err);
  }
});

// 3) Physical tickets grid (T-01 .. T-30) & toggle / force-release
adminRouter.get('/tickets', requireRole(Role.ADMIN), async (_req, res, next) => {
  try {
    const tickets = await prisma.physicalTicket.findMany({ orderBy: { id: 'asc' } });
    res.json({ success: true, data: tickets });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/tickets/:id', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const ticketId = Number(req.params.id);
    if (!Number.isInteger(ticketId) || ticketId < 1) {
      throw new AppError(400, 'INVALID_TICKET_ID', 'รหัสบัตรไม่ถูกต้อง', 'Invalid ticket ID.');
    }
    const body = z
      .object({
        status: z.enum([TicketStatus.AVAILABLE, TicketStatus.DISABLED]),
        forceRelease: z.boolean().optional(),
      })
      .parse(req.body);

    const existing = await prisma.physicalTicket.findUnique({ where: { id: ticketId } });
    if (!existing) {
      throw new AppError(404, 'TICKET_NOT_FOUND', 'ไม่พบบัตรนี้', 'Ticket not found.');
    }

    if (existing.currentBookingId && !body.forceRelease) {
      throw new AppError(
        409,
        'TICKET_IN_USE',
        'บัตรกำลังถูกใช้งานอยู่ กรุณารับคืนบัตรหรือยืนยัน Force Release',
        'Ticket is currently assigned to a booking. Use forceRelease to override.'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (existing.currentBookingId && body.forceRelease) {
        await tx.booking.update({
          where: { id: existing.currentBookingId },
          data: { status: 'RETURNED', returnedAt: new Date() },
        });
      }
      const next = await tx.physicalTicket.update({
        where: { id: ticketId },
        data: { status: body.status, currentBookingId: null },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'TICKET_ADMIN_UPDATE',
          entityType: 'PhysicalTicket',
          entityId: String(ticketId),
          beforeState: { status: existing.status, currentBookingId: existing.currentBookingId },
          afterState: { status: next.status, currentBookingId: null, forceRelease: !!body.forceRelease },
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

// 4) Sessions CRUD
adminRouter.get('/sessions', requireRole(Role.ADMIN), async (_req, res, next) => {
  try {
    const sessions = await prisma.gymSession.findMany({
      include: { _count: { select: { bookings: true } } },
      orderBy: { startAt: 'desc' },
      take: 30,
    });
    res.json({ success: true, data: sessions });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/sessions', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(1).max(200),
        startAt: z.string().datetime(),
        endAt: z.string().datetime(),
        ticketCapacity: z.number().int().min(1).max(30).default(30),
        status: z.nativeEnum(SessionStatus).default(SessionStatus.UPCOMING),
        isPrimeTime: z.boolean().default(false),
      })
      .parse(req.body);

    const start = new Date(body.startAt);
    const end = new Date(body.endAt);
    if (end <= start) {
      throw new AppError(400, 'INVALID_TIME_RANGE', 'เวลาจบต้องมากกว่าเวลาเริ่ม', 'End time must be after start time.');
    }
    const sessionDate = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));

    const created = await prisma.$transaction(async (tx) => {
      const s = await tx.gymSession.create({
        data: {
          name: body.name,
          sessionDate,
          startAt: start,
          endAt: end,
          ticketCapacity: body.ticketCapacity,
          status: body.status,
          isPrimeTime: body.isPrimeTime,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'SESSION_CREATE',
          entityType: 'GymSession',
          entityId: s.id,
          afterState: s,
        },
      });
      return s;
    });

    const summary = await getSessionSummary();
    if (summary) emitQueueUpdated(summary);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/sessions/:id', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(1).max(200).optional(),
        ticketCapacity: z.number().int().min(1).max(30).optional(),
        status: z.nativeEnum(SessionStatus).optional(),
        isPrimeTime: z.boolean().optional(),
      })
      .parse(req.body);

    const existing = await prisma.gymSession.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'ไม่พบรอบเวลานี้', 'Session not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.gymSession.update({
        where: { id: existing.id },
        data: body,
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'SESSION_UPDATE',
          entityType: 'GymSession',
          entityId: existing.id,
          beforeState: { status: existing.status, ticketCapacity: existing.ticketCapacity, isPrimeTime: existing.isPrimeTime },
          afterState: { status: s.status, ticketCapacity: s.ticketCapacity, isPrimeTime: s.isPrimeTime },
        },
      });
      return s;
    });

    const summary = await getSessionSummary();
    if (summary) emitQueueUpdated(summary);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/sessions/:id', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const existing = await prisma.gymSession.findUnique({
      where: { id: req.params.id },
      include: { _count: { select: { bookings: true } } },
    });
    if (!existing) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'ไม่พบรอบเวลานี้', 'Session not found.');
    }
    if (existing._count.bookings > 0) {
      throw new AppError(
        409,
        'SESSION_HAS_BOOKINGS',
        'ไม่สามารถลบรอบที่มีรายการจองอยู่ได้ (เปลี่ยนสถานะเป็น CLOSED แทน)',
        'Cannot delete a session that has bookings. Close it instead.'
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.gymSession.delete({ where: { id: existing.id } });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'SESSION_DELETE',
          entityType: 'GymSession',
          entityId: existing.id,
          beforeState: { name: existing.name, status: existing.status },
        },
      });
    });

    const summary = await getSessionSummary();
    if (summary) emitQueueUpdated(summary);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

// 5) Bookings Live Monitor & Force Delete
adminRouter.get('/bookings', requireRole(Role.ADMIN), async (_req, res, next) => {
  try {
    const bookings = await prisma.booking.findMany({
      include: { user: true, session: true, ticket: true },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
    res.json({
      success: true,
      data: bookings.map((b) => ({ ...b, user: toUserDto(b.user) })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/bookings/:id', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const existing = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: { ticket: true },
    });
    if (!existing) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'ไม่พบรายการจองนี้', 'Booking not found.');
    }

    await prisma.$transaction(async (tx) => {
      // Release physical ticket if assigned
      if (existing.ticketId !== null) {
        await tx.physicalTicket.update({
          where: { id: existing.ticketId },
          data: { status: 'AVAILABLE', currentBookingId: null },
        });
      }
      // Remove dependent penalty record if exists (avoid FK error)
      await tx.penaltyRecord.deleteMany({ where: { bookingId: existing.id } });
      await tx.booking.delete({ where: { id: existing.id } });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'BOOKING_ADMIN_DELETE',
          entityType: 'Booking',
          entityId: existing.id,
          beforeState: {
            userId: existing.userId,
            sessionId: existing.sessionId,
            status: existing.status,
            ticketCode: existing.ticket?.code ?? null,
          },
        },
      });
    });

    emitBookingUpdated(existing.userId, { deleted: true });
    const summary = await getSessionSummary(existing.sessionId);
    if (summary) emitQueueUpdated(summary);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

// 6) Equipment CRUD (Admin)
adminRouter.post('/equipment', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        nameTh: z.string().min(1).max(200),
        nameEn: z.string().min(1).max(200),
        note: z.string().max(500).nullable().optional(),
      })
      .parse(req.body);

    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.equipmentItem.create({
        data: { nameTh: body.nameTh, nameEn: body.nameEn, note: body.note ?? null },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'EQUIPMENT_CREATE',
          entityType: 'EquipmentItem',
          entityId: item.id,
          afterState: item,
        },
      });
      return item;
    });

    emitEquipmentUpdated(created);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/equipment/:id', requireRole(Role.ADMIN), async (req: AuthRequest, res, next) => {
  try {
    const existing = await prisma.equipmentItem.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError(404, 'EQUIPMENT_NOT_FOUND', 'ไม่พบรายการอุปกรณ์', 'Equipment not found.');
    }

    await prisma.$transaction(async (tx) => {
      await tx.equipmentItem.delete({ where: { id: existing.id } });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'EQUIPMENT_DELETE',
          entityType: 'EquipmentItem',
          entityId: existing.id,
          beforeState: existing,
        },
      });
    });

    emitEquipmentUpdated({ deleted: true });
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

