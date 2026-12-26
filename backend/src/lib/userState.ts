import { User } from '@prisma/client';
import { getNowMs } from './clock';

export type AccountState = 'normal' | 'online_suspended' | 'blacklisted';

export function isCurrentlySuspended(user: Pick<User, 'suspendedUntil'>): boolean {
  return user.suspendedUntil !== null && user.suspendedUntil.getTime() > getNowMs();
}

export function getAccountState(user: Pick<User, 'isBlacklisted' | 'suspendedUntil'>): AccountState {
  if (user.isBlacklisted) return 'blacklisted';
  if (isCurrentlySuspended(user)) return 'online_suspended';
  return 'normal';
}

export function toUserDto(user: User) {
  return {
    id: user.id,
    email: user.email,
    studentCode: user.studentCode,
    fullName: user.fullName,
    role: user.role,
    accountState: getAccountState(user),
    noShowLevel: user.noShowLevel,
    suspendedUntil: user.suspendedUntil,
    isBlacklisted: user.isBlacklisted,
    preferredLocale: user.preferredLocale,
    createdAt: user.createdAt,
  };
}

