import assert from 'assert';
import { getNowMs, resetClockToRealNow, setClockIso, shiftClock } from '../src/lib/clock';
import { isCurrentlySuspended } from '../src/lib/userState';
import { computeSessionStatusAt } from '../src/modules/sessions/sessions.service';

console.log('=== GymQueue SE Simulated Clock Unit Verification ===');

// 1. Frozen clock stays fixed & steps accurately for ±10m, ±30m, ±1h, ±1d, ±1w, ±1y
setClockIso('2026-12-26T10:00:00.000Z');
const t0 = getNowMs();
assert.strictEqual(getNowMs(), t0, 'Clock must remain frozen');
assert.strictEqual(shiftClock('minute', 10).toISOString(), '2026-12-26T10:10:00.000Z');
assert.strictEqual(shiftClock('minute', -10).toISOString(), '2026-12-26T10:00:00.000Z');
assert.strictEqual(shiftClock('minute', 30).toISOString(), '2026-12-26T10:30:00.000Z');
assert.strictEqual(shiftClock('hour', 1).toISOString(), '2026-12-26T11:30:00.000Z');
assert.strictEqual(shiftClock('day', 1).toISOString(), '2026-12-27T11:30:00.000Z');
assert.strictEqual(shiftClock('week', 1).toISOString(), '2027-01-03T11:30:00.000Z');
assert.strictEqual(shiftClock('year', 1).toISOString(), '2028-01-03T11:30:00.000Z');
assert.strictEqual(shiftClock('year', -1).toISOString(), '2027-01-03T11:30:00.000Z');
console.log('[PASS] ±10m / ±30m / ±1h / ±1d / ±1w / ±1y math verified');

// 2. Online suspension respects simulated clock
const suspendUntil = new Date('2027-01-02T00:00:00.000Z');
assert.strictEqual(isCurrentlySuspended({ suspendedUntil: suspendUntil }), false);
setClockIso('2026-12-28T00:00:00.000Z');
assert.strictEqual(isCurrentlySuspended({ suspendedUntil: suspendUntil }), true);
console.log('[PASS] Suspension active/expired follows simulated clock');

// 3. Round status transitions follow simulated clock
const session = {
  startAt: new Date('2026-12-26T11:00:00.000Z'),
  endAt: new Date('2026-12-26T12:00:00.000Z'),
};
assert.strictEqual(computeSessionStatusAt(session, new Date('2026-12-26T09:00:00.000Z').getTime(), false), 'UPCOMING');
assert.strictEqual(computeSessionStatusAt(session, new Date('2026-12-26T10:30:00.000Z').getTime(), false), 'OPEN');
assert.strictEqual(computeSessionStatusAt(session, new Date('2026-12-26T11:15:00.000Z').getTime(), false), 'ACTIVE');
assert.strictEqual(computeSessionStatusAt(session, new Date('2026-12-26T12:00:00.000Z').getTime(), false), 'CLOSED');
console.log('[PASS] Session status transitions UPCOMING -> OPEN -> ACTIVE -> CLOSED verified');

resetClockToRealNow();
console.log('ALL CLOCK TESTS PASSED!');

