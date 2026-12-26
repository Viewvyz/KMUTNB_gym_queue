import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      error: {
        code: err.code,
        message_th: err.messageTh,
        message_en: err.messageEn,
      },
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message_th: 'ข้อมูลที่ส่งมาไม่ถูกต้อง',
        message_en: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', '),
      },
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        success: false,
        error: {
          code: 'ACTIVE_BOOKING_EXISTS',
          message_th: 'ข้อมูลซ้ำหรือคุณมีการจองที่ยังไม่จบอยู่แล้ว',
          message_en: 'Duplicate entry or active booking already exists.',
        },
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message_th: 'ไม่พบข้อมูลที่ต้องการ',
          message_en: 'Record not found.',
        },
      });
    }
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message_th: 'เกิดข้อผิดพลาดภายในระบบ',
      message_en: 'Internal server error.',
    },
  });
}

