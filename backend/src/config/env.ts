import dotenv from 'dotenv';

dotenv.config();

export const env = {
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  PORT: Number(process.env.PORT ?? 4000),
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  AUTH_MODE: process.env.AUTH_MODE ?? 'dev',
  JWT_SECRET: process.env.JWT_SECRET ?? 'dev-only-insecure-secret-change-in-production',
  FRONTEND_URL: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  ALLOWED_EMAIL_DOMAIN: (process.env.ALLOWED_EMAIL_DOMAIN ?? 'kmutnb.ac.th').toLowerCase(),
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET ?? '',
  GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL ?? '',
};

export function isDevAuthAllowed(): boolean {
  return env.AUTH_MODE === 'dev' && env.NODE_ENV !== 'production';
}

