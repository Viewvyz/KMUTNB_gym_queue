import { Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { toUserDto } from '../../lib/userState';
import { AuthRequest, requireAuth, requireRole } from '../../middleware/auth';
import {
  cancelBooking,
  checkInBooking,
  createBooking,
  markNoShow,
  returnTicket,
} from '../bookings/bookings.service';

export const staffRouter = Router();

staffRouter.use(requireAuth, requireRole(Role.STAFF, Role.ADMIN));

staffRouter.get('/sessions/:sessionId/queue', async (req, res, next) => {
  try {
    const [bookings, tickets, students] = await Promise.all([
      prisma.booking.findMany({
        where: { sessionId: req.params.sessionId },
        include: {
          user: true,
          ticket: true,
          session: true,
        },
        orderBy: [{ queueNumber: 'asc' }],
      }),
      prisma.physicalTicket.findMany({ orderBy: { id: 'asc' } }),
      prisma.user.findMany({
        where: { role: { in: [Role.STUDENT, Role.PERSONNEL] } },
        orderBy: { email: 'asc' },
      }),
    ]);

    res.json({
      success: true,
      data: {
        bookings: bookings.map((b) => ({
          ...b,
          user: toUserDto(b.user),
        })),
        tickets,
        students: students.map(toUserDto),
      },
    });
  } catch (err) {
    next(err);
  }
});

staffRouter.post('/bookings/walk-in', async (req: AuthRequest, res, next) => {
  try {
    const body = z
      .object({
        userId: z.string().uuid(),
        sessionId: z.string().uuid().optional(),
      })
      .parse(req.body);

    const booking = await createBooking({
      userId: body.userId,
      sessionId: body.sessionId,
      source: 'WALK_IN',
      actorId: req.user!.id,
    });
    res.status(201).json({ success: true, data: booking });
  } catch (err) {
    next(err);
  }
});

staffRouter.post('/bookings/:id/check-in', async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ ticketId: z.number().int().min(1).max(30) }).parse(req.body);
    const booking = await checkInBooking({
      bookingId: req.params.id,
      ticketId: body.ticketId,
      staffId: req.user!.id,
    });
    res.json({ success: true, data: booking });
  } catch (err) {
    next(err);
  }
});

staffRouter.post('/bookings/:id/return-ticket', async (req: AuthRequest, res, next) => {
  try {
    const booking = await returnTicket({
      bookingId: req.params.id,
      staffId: req.user!.id,
    });
    res.json({ success: true, data: booking });
  } catch (err) {
    next(err);
  }
});

staffRouter.post('/bookings/:id/no-show', async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ note: z.string().max(300).optional() }).parse(req.body ?? {});
    const booking = await markNoShow({
      bookingId: req.params.id,
      staffId: req.user!.id,
      note: body.note,
    });
    res.json({ success: true, data: booking });
  } catch (err) {
    next(err);
  }
});

staffRouter.post('/bookings/:id/cancel', async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ reason: z.string().max(300).optional() }).parse(req.body ?? {});
    const booking = await cancelBooking({
      bookingId: req.params.id,
      actorId: req.user!.id,
      isStaffOverride: true,
      reason: body.reason,
    });
    res.json({ success: true, data: booking });
  } catch (err) {
    next(err);
  }
});

