import { Router } from 'express';
import { z } from 'zod';
import { env, isDevAuthAllowed } from '../../config/env';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { toUserDto } from '../../lib/userState';
import { AUTH_COOKIE_NAME, AuthRequest, requireAuth, signUserToken } from '../../middleware/auth';

export const authRouter = Router();

authRouter.get('/mode', (_req, res) => {
  res.json({
    success: true,
    data: {
      authMode: isDevAuthAllowed() ? 'dev' : 'google',
      allowedDomain: env.ALLOWED_EMAIL_DOMAIN,
    },
  });
});

// List demo accounts for easy switching in Dev Login Mode
authRouter.get('/dev-users', async (_req, res, next) => {
  try {
    if (!isDevAuthAllowed()) {
      throw new AppError(404, 'NOT_FOUND', 'ไม่พบหน้านี้', 'Dev auth is disabled.');
    }
    const users = await prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { email: 'asc' }],
    });
    res.json({ success: true, data: users.map(toUserDto) });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/dev-login', async (req, res, next) => {
  try {
    if (!isDevAuthAllowed()) {
      throw new AppError(403, 'DEV_AUTH_DISABLED', 'ปิดโหมดจำลองในระบบจริง', 'Dev login is disabled in production.');
    }
    const body = z.object({ email: z.string().email() }).parse(req.body);
    const email = body.email.toLowerCase();

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบบัญชีทดสอบนี้', 'Demo user not found.');
    }

    const token = signUserToken(user.id);
    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      success: true,
      data: {
        token,
        user: toUserDto(user),
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/google', (_req, _res, next) => {
  next(
    new AppError(
      501,
      'GOOGLE_OAUTH_NOT_CONFIGURED',
      'ยังไม่ได้เชื่อมต่อ Google OAuth Client ID จากฝ่าย IT มจพ. (ช่วงพัฒนาใช้ Dev Login ได้)',
      'Google OAuth credentials are not configured yet. Use Dev Login in development mode.'
    )
  );
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME);
  res.json({ success: true, data: { loggedOut: true } });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ success: true, data: toUserDto(req.user!) });
});

authRouter.patch('/me/locale', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ locale: z.enum(['th', 'en']) }).parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: { preferredLocale: body.locale },
    });
    res.json({ success: true, data: toUserDto(updated) });
  } catch (err) {
    next(err);
  }
});

