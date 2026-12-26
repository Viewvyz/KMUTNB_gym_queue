import { AlertTriangle, Clock, Ticket, Users, Wrench } from 'lucide-react';
import { translations } from '../locales/translations';
import { EquipmentItem, Locale, SessionSummary, UserDto } from '../types';

interface Props {
  locale: Locale;
  session: SessionSummary | null;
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

  return (
    <div className="space-y-5">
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
              disabled={busy}
              className="inline-flex items-center justify-center rounded-xl bg-brand-500 px-6 py-3 text-sm font-semibold text-white shadow hover:bg-brand-600 disabled:opacity-50 transition"
            >
              {busy
                ? '...'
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

