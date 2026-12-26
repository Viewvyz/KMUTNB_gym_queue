import { AlertTriangle, Ban, Clock, ShieldCheck, Ticket, Users, Wrench } from 'lucide-react';
import { translations } from '../locales/translations';
import { EquipmentItem, Locale, SessionSummary, UserDto } from '../types';

interface Props {
  locale: Locale;
  session: SessionSummary | null;
  allSessions: SessionSummary[];
  equipment: EquipmentItem[];
  user: UserDto | null;
  busy: boolean;
  onBook: () => void;
  onGoLogin: () => void;
  onGoEquipment: () => void;
}

export function LiveQueueView({
  locale,
  session,
  allSessions,
  equipment,
  user,
  busy,
  onBook,
  onGoLogin,
  onGoEquipment,
}: Props) {
  const t = translations[locale];
  const damagedCount = equipment.filter((e) => e.conditionStatus !== 'NORMAL').length;

  if (!session) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
        {locale === 'th' ? 'ยังไม่มีรอบที่เปิดให้บริการในขณะนี้' : 'No active session available right now.'}
      </div>
    );
  }

  const pct = Math.min(100, Math.round(((session.ticketCapacity - session.availableTickets) / session.ticketCapacity) * 100));
  const timeRange = `${new Date(session.startAt).toLocaleTimeString(locale === 'th' ? 'th-TH' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })} – ${new Date(session.endAt).toLocaleTimeString(locale === 'th' ? 'th-TH' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;

  const isBlacklisted = user?.accountState === 'blacklisted';
  const isSuspended = user?.accountState === 'online_suspended';
  const strikeLevel = user ? Math.min(3, Math.max(0, user.noShowLevel)) : 0;
  const barColors = ['bg-amber-400', 'bg-orange-500', 'bg-rose-600'];
  const stepLabels = [t.banStep1, t.banStep2, t.banStep3];

  return (
    <div className="space-y-5">
      {/* 3-Bar Eligibility / Suspension Indicator */}
      {user && (
        <section
          className={`rounded-2xl border p-4 shadow-sm ${
            isBlacklisted
              ? 'border-red-300 bg-red-50'
              : isSuspended
                ? 'border-orange-300 bg-orange-50'
                : 'border-emerald-200 bg-white'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`rounded-xl p-2 ${
                  isBlacklisted
                    ? 'bg-red-100 text-red-700'
                    : isSuspended
                      ? 'bg-orange-100 text-orange-700'
                      : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                {isBlacklisted ? (
                  <Ban className="h-5 w-5" />
                ) : isSuspended ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : (
                  <ShieldCheck className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900">{t.banStatusTitle}</h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      isBlacklisted
                        ? 'bg-red-200 text-red-900'
                        : isSuspended
                          ? 'bg-orange-200 text-orange-900'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {isBlacklisted
                      ? t.stateBlacklisted
                      : isSuspended
                        ? `${t.stateSuspended} (${strikeLevel}/3)`
                        : t.stateNormal}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  {isBlacklisted
                    ? t.banDescBlacklisted
                    : isSuspended
                      ? t.banDescSuspended
                      : strikeLevel > 0
                        ? t.banHistoryNote
                        : t.banDescNormal}
                </p>
                {isSuspended && user.suspendedUntil && (
                  <p className="mt-1 text-xs font-semibold text-orange-800">
                    {t.banUntil}:{' '}
                    {new Date(user.suspendedUntil).toLocaleString(locale === 'th' ? 'th-TH' : 'en-US')}
                  </p>
                )}
              </div>
            </div>

            {/* 3 Segmented Bars */}
            <div className="min-w-[190px]">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                <span>{t.banLevelLabel}</span>
                <span>{isBlacklisted ? 'BAN' : `${strikeLevel}/3`}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5" aria-label="ban-level-bars">
                {[0, 1, 2].map((idx) => {
                  const active = isBlacklisted || idx < strikeLevel;
                  const fillClass = isBlacklisted
                    ? 'bg-red-700'
                    : active
                      ? barColors[Math.min(strikeLevel - 1, 2)]
                      : 'bg-slate-200';
                  return (
                    <div key={idx} className="space-y-1">
                      <div className={`h-2.5 w-full rounded-full transition-colors ${fillClass}`} />
                      <div className="text-center text-[10px] text-slate-500">{stepLabels[idx]}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Hero Card */}
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-brand-500/20 px-2.5 py-0.5 text-xs font-medium text-orange-300 ring-1 ring-inset ring-orange-400/30">
                {session.status}
              </span>
              {session.isPrimeTime && (
                <span className="inline-flex items-center rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-medium text-amber-200">
                  {t.primeTime}
                </span>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">{session.name}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
              <Clock className="h-4 w-4" />
              {timeRange}
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-400">{t.availableTickets}</div>
            <div className="text-5xl font-extrabold text-brand-500 leading-none mt-1">
              {session.availableTickets}
              <span className="ml-1 text-lg font-medium text-slate-400">/ {session.ticketCapacity}</span>
            </div>
          </div>
        </div>

        {/* Occupancy Bar */}
        <div className="mt-5">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full rounded-full bg-brand-500 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-400">
            <span>{session.reservedCount} reserved · {session.offeredCount} offered · {session.checkedInCount} checked in</span>
            <span>{pct}%</span>
          </div>
        </div>

        {/* Primary CTA */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {user ? (
            <button
              onClick={onBook}
              disabled={busy || session.status === 'CLOSED'}
              className="inline-flex items-center justify-center rounded-xl bg-brand-500 px-6 py-3 text-sm font-semibold text-white shadow hover:bg-brand-600 disabled:opacity-50 transition"
            >
              {busy
                ? '...'
                : session.status === 'CLOSED'
                  ? locale === 'th'
                    ? 'รอบนี้จบแล้ว'
                    : 'Session Closed'
                  : session.availableTickets > 0
                    ? t.bookNow
                    : t.joinWaitlist}
            </button>
          ) : (
            <button
              onClick={onGoLogin}
              className="inline-flex items-center justify-center rounded-xl bg-brand-500 px-6 py-3 text-sm font-semibold text-white shadow hover:bg-brand-600 transition"
            >
              {t.loginToBook}
            </button>
          )}
          <div className="flex flex-wrap gap-3 text-xs text-slate-300">
            <span>{t.cutoffLabel}: {session.policies.cancelCutoffMinutes} {t.minutes}</span>
            <span>•</span>
            <span>{t.graceLabel}: {session.policies.gracePeriodMinutes} {t.minutes}</span>
            <span>•</span>
            <span>{t.offerLabel}: {session.policies.offerTimeoutMinutes} {t.minutes}</span>
          </div>
        </div>
      </section>

      {/* Stat Cards */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Ticket className="h-4 w-4 text-emerald-500" />
            {t.availableTickets}
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {session.availableTickets} <span className="text-xs font-normal text-slate-500">{t.tickets}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Users className="h-4 w-4 text-brand-500" />
            {t.inGym}
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {session.checkedInCount} <span className="text-xs font-normal text-slate-500">{t.people}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Users className="h-4 w-4 text-amber-500" />
            {t.waiting}
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {session.waitingCount} <span className="text-xs font-normal text-slate-500">{t.people}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Clock className="h-4 w-4 text-sky-500" />
            {t.estWait}
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {session.estimatedWaitMinutes} <span className="text-xs font-normal text-slate-500">{t.minutes}</span>
          </div>
        </div>
      </section>

      {/* Today's Rounds Timeline (updates dynamically with Simulated Clock) */}
      {allSessions.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-bold text-slate-900">
            {locale === 'th' ? 'ตารางรอบยิมทั้งหมด (ตามเวลาปัจจุบัน/เวลาจำลอง)' : 'All Gym Rounds (by current/simulated time)'}
          </h2>
          <div className="space-y-2">
            {allSessions.map((s) => {
              const isCurrent = s.id === session.id;
              const range = `${new Date(s.startAt).toLocaleTimeString(locale === 'th' ? 'th-TH' : 'en-US', {
                hour: '2-digit',
                minute: '2-digit',
              })} – ${new Date(s.endAt).toLocaleTimeString(locale === 'th' ? 'th-TH' : 'en-US', {
                hour: '2-digit',
                minute: '2-digit',
              })}`;
              const statusBadge =
                s.status === 'ACTIVE'
                  ? 'bg-emerald-100 text-emerald-800'
                  : s.status === 'OPEN'
                    ? 'bg-sky-100 text-sky-800'
                    : s.status === 'CLOSED'
                      ? 'bg-slate-200 text-slate-600'
                      : 'bg-amber-50 text-amber-700';

              return (
                <div
                  key={s.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    isCurrent ? 'border-brand-500 bg-brand-50/40' : 'border-slate-100 bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {s.name}
                      {isCurrent && (
                        <span className="ml-2 rounded bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {locale === 'th' ? 'รอบปัจจุบัน' : 'CURRENT'}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {new Date(s.startAt).toLocaleDateString(locale === 'th' ? 'th-TH' : 'en-US')} · {range}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-600">
                      {locale === 'th' ? `ว่าง ${s.availableTickets}/${s.ticketCapacity}` : `${s.availableTickets}/${s.ticketCapacity} left`}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 font-bold ${statusBadge}`}>
                      {s.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Rule Notice */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
        <p>{t.ruleNote}</p>
      </div>

      {/* Equipment Condition Preview (separate from queue occupancy) */}
      <button
        onClick={onGoEquipment}
        className="w-full flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-brand-500 transition"
      >
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-slate-100 p-2 text-slate-600">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">{t.equipmentTitle}</div>
            <div className="text-xs text-slate-500">
              {damagedCount > 0
                ? locale === 'th'
                  ? `พบอุปกรณ์ชำรุด/งดใช้งาน ${damagedCount} รายการ`
                  : `${damagedCount} equipment item(s) damaged or out of service`
                : locale === 'th'
                  ? 'อุปกรณ์ทั้งหมดใช้งานได้ปกติ'
                  : 'All equipment operating normally'}
            </div>
          </div>
        </div>
        <span className="text-xs font-semibold text-brand-600">→</span>
      </button>
    </div>
  );
}

