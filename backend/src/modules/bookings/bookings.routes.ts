import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { AuthRequest, requireAuth } from '../../middleware/auth';
import { acceptOffer, cancelBooking, createBooking } from './bookings.service';

export const bookingsRouter = Router();

bookingsRouter.use(requireAuth);

bookingsRouter.get('/me', async (req: AuthRequest, res, next) => {
  try {
    const active = await prisma.booking.findFirst({
      where: {
        userId: req.user!.id,
        status: { in: ['WAITLISTED', 'OFFERED', 'RESERVED', 'CHECKED_IN'] },
      },
      include: { session: true, ticket: true },
    });

    let waitlistPosition: number | null = null;
    if (active?.status === 'WAITLISTED') {
      const ahead = await prisma.booking.count({
        where: {
          sessionId: active.sessionId,
          status: 'WAITLISTED',
          queueNumber: { lt: active.queueNumber },
        },
      });
      waitlistPosition = ahead + 1;
    }

    res.json({
      success: true,
      data: active ? { ...active, waitlistPosition } : null,
    });
  } catch (err) {
    next(err);
  }
});

bookingsRouter.get('/me/history', async (req: AuthRequest, res, next) => {
  try {
    const items = await prisma.booking.findMany({
      where: { userId: req.user!.id },
      include: { session: true, ticket: true },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

bookingsRouter.post('/', async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        sessionId: z.string().uuid().optional(),
      })
      .parse(req.body ?? {});

    const booking = await createBooking({
      userId: req.user!.id,
      sessionId: body.sessionId,
      source: 'ONLINE',
      actorId: req.user!.id,
    });

    res.status(201).json({ success: true, data: booking });
  } catch (err) {
    next(err);
  }
});

bookingsRouter.post('/:id/cancel', async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ reason: z.string().max(300).optional() }).parse(req.body ?? {});
    const booking = await cancelBooking({
      bookingId: req.params.id,
      actorId: req.user!.id,
      isStaffOverride: false,
      reason: body.reason,
    });
    res.json({ success: true, data: booking });
  } catch (err) {
    next(err);
  }
});

bookingsRouter.post('/:id/accept-offer', async (req: AuthRequest, res, next) => {
  try {
    const booking = await acceptOffer(req.params.id, req.user!.id);
    res.json({ success: true, data: booking });
  } catch (err) {
    next(err);
  }
});

