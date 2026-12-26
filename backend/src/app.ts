import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { env, isDevAuthAllowed } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { adminRouter } from './modules/admin/admin.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { authRouter } from './modules/auth/auth.routes';
import { bookingsRouter } from './modules/bookings/bookings.routes';
import { debugRouter } from './modules/debug/debug.routes';
import { equipmentRouter } from './modules/equipment/equipment.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';
import { sessionsRouter } from './modules/sessions/sessions.routes';
import { staffRouter } from './modules/staff/staff.routes';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        authMode: isDevAuthAllowed() ? 'dev' : 'google',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/sessions', sessionsRouter);
  app.use('/api/v1/bookings', bookingsRouter);
  app.use('/api/v1/staff', staffRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/equipment', equipmentRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/debug', debugRouter);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message_th: 'ไม่พบ API ที่ร้องขอ',
        message_en: 'Endpoint not found.',
      },
    });
  });

  app.use(errorHandler);
  return app;
}

