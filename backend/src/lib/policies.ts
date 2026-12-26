import { Prisma, PrismaClient } from '@prisma/client';

type DbClient = PrismaClient | Prisma.TransactionClient;

const DEFAULTS: Record<string, string> = {
  total_physical_tickets: '30',
  cancel_cutoff_minutes: '10',
  late_grace_period_minutes: '5',
  backup_offer_timeout_minutes: '5',
  penalty_week_steps: '1,2,4',
};

export async function getPolicyValue(db: DbClient, key: string): Promise<string> {
  const row = await db.systemPolicy.findUnique({ where: { key } });
  return row?.value ?? DEFAULTS[key] ?? '';
}

export async function getPolicyNumber(db: DbClient, key: string): Promise<number> {
  const raw = await getPolicyValue(db, key);
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number(DEFAULTS[key] ?? 0);
}

