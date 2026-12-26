import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';

export const analyticsRouter = Router();

function detectDevice(ua: string): string {
  const lower = ua.toLowerCase();
  if (/ipad|tablet/.test(lower)) return 'tablet';
  if (/mobi|android|iphone/.test(lower)) return 'mobile';
  return 'desktop';
}

analyticsRouter.post('/visit', async (req, res, next) => {
  try {
    const body = z.object({ path: z.string().min(1).max(200) }).parse(req.body);
    const ua = req.headers['user-agent'] ?? '';
    const ip = req.ip ?? 'unknown';
    const daySalt = new Date().toISOString().slice(0, 10);

    // Privacy-safe daily anonymous hash (no raw IP or personal data stored)
    const anonVisitorHash = crypto
      .createHash('sha256')
      .update(`${ip}|${ua}|${daySalt}`)
      .digest('hex')
      .slice(0, 32);

    await prisma.pageVisit.create({
      data: {
        path: body.path,
        anonVisitorHash,
        userAgentType: detectDevice(ua),
      },
    });

    res.status(201).json({ success: true, data: { recorded: true } });
  } catch (err) {
    next(err);
  }
});

