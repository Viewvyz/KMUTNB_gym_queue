import { isDevAuthAllowed } from '../config/env';

// Frozen simulated clock (only active when AUTH_MODE=dev && NODE_ENV !== 'production').
// Starts frozen at server boot so time never ticks on its own until shifted via the debugger.
let frozenNowMs: number = Date.now();
let clockEnabledInDev = true;

export function isSimulatedClockEnabled(): boolean {
  return isDevAuthAllowed() && clockEnabledInDev;
}

export function getNowMs(): number {
  if (!isSimulatedClockEnabled()) {
    return Date.now();
  }
  return frozenNowMs;
}

export function getNow(): Date {
  return new Date(getNowMs());
}

export function shiftClock(unit: 'minute' | 'hour' | 'day' | 'week' | 'year', amount: number): Date {
  if (!isDevAuthAllowed()) {
    return new Date();
  }
  const d = new Date(frozenNowMs);
  switch (unit) {
    case 'minute':
      d.setMinutes(d.getMinutes() + amount);
      break;
    case 'hour':
      d.setHours(d.getHours() + amount);
      break;
    case 'day':
      d.setDate(d.getDate() + amount);
      break;
    case 'week':
      d.setDate(d.getDate() + amount * 7);
      break;
    case 'year':
      d.setFullYear(d.getFullYear() + amount);
      break;
  }
  frozenNowMs = d.getTime();
  return d;
}

export function setClockIso(iso: string): Date {
  if (!isDevAuthAllowed()) {
    return new Date();
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid date');
  }
  frozenNowMs = parsed.getTime();
  return parsed;
}

export function resetClockToRealNow(): Date {
  frozenNowMs = Date.now();
  return new Date(frozenNowMs);
}

export function getClockState() {
  const nowMs = getNowMs();
  const realNowMs = Date.now();
  return {
    now: new Date(nowMs).toISOString(),
    realNow: new Date(realNowMs).toISOString(),
    frozen: isSimulatedClockEnabled(),
    offsetMs: nowMs - realNowMs,
  };
}

export function setClockEnabledForDev(enabled: boolean) {
  clockEnabledInDev = enabled;
}

