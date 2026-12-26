import { EquipmentCondition, Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { AuthRequest, requireAuth, requireRole } from '../../middleware/auth';
import { emitEquipmentUpdated } from '../../realtime/socket';

export const equipmentRouter = Router();

equipmentRouter.get('/', async (_req, res, next) => {
  try {
    const items = await prisma.equipmentItem.findMany({
      include: {
        reports: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { id: true, description: true, status: true, createdAt: true },
        },
      },
      orderBy: { nameEn: 'asc' },
    });
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

equipmentRouter.post('/:id/report', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ description: z.string().min(3).max(500) }).parse(req.body);
    const item = await prisma.equipmentItem.findUnique({ where: { id: req.params.id } });
    if (!item) {
      throw new AppError(404, 'EQUIPMENT_NOT_FOUND', 'ไม่พบรายการอุปกรณ์', 'Equipment item not found.');
    }

    const report = await prisma.equipmentReport.create({
      data: {
        equipmentId: item.id,
        reportedBy: req.user!.id,
        description: body.description,
      },
    });

    emitEquipmentUpdated({ equipmentId: item.id, reportCreated: true });
    res.status(201).json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
});

equipmentRouter.patch(
  '/:id',
  requireAuth,
  requireRole(Role.STAFF, Role.ADMIN),
  async (req: AuthRequest, res, next) => {
    try {
      const body = z
        .object({
          conditionStatus: z.nativeEnum(EquipmentCondition),
          note: z.string().max(500).nullable().optional(),
        })
        .parse(req.body);

      const existing = await prisma.equipmentItem.findUnique({ where: { id: req.params.id } });
      if (!existing) {
        throw new AppError(404, 'EQUIPMENT_NOT_FOUND', 'ไม่พบรายการอุปกรณ์', 'Equipment item not found.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const next = await tx.equipmentItem.update({
          where: { id: existing.id },
          data: {
            conditionStatus: body.conditionStatus,
            note: body.note === undefined ? existing.note : body.note,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: req.user!.id,
            action: 'EQUIPMENT_STATUS_UPDATE',
            entityType: 'EquipmentItem',
            entityId: existing.id,
            beforeState: { conditionStatus: existing.conditionStatus, note: existing.note },
            afterState: { conditionStatus: body.conditionStatus, note: next.note },
          },
        });
        return next;
      });

      emitEquipmentUpdated(updated);
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

