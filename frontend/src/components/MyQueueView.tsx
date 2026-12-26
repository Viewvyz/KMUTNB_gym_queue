import { Bell, CheckCircle2, History, Ticket } from 'lucide-react';
import { getNotifText, translations } from '../locales/translations';
import { BookingDto, Locale, NotificationItem, UserDto } from '../types';

interface Props {
  locale: Locale;
  user: UserDto | null;
  activeBooking: BookingDto | null;
  history: BookingDto[];
  notifications: NotificationItem[];
  busy: boolean;
  onCancel: (id: string) => void;
  onAcceptOffer: (id: string) => void;
  onMarkAllRead: () => void;
  onGoLogin: () => void;
}

const STATUS_BADGE: Record<string, string> = {
  RESERVED: 'bg-sky-100 text-sky-800',
  WAITLISTED: 'bg-amber-100 text-amber-800',
  OFFERED: 'bg-orange-100 text-orange-800 ring-1 ring-orange-400',
  CHECKED_IN: 'bg-emerald-100 text-emerald-800',
  RETURNED: 'bg-slate-100 text-slate-700',
  CANCELLED: 'bg-rose-100 text-rose-700',
  NO_SHOW: 'bg-red-100 text-red-800',
  EXPIRED: 'bg-slate-200 text-slate-600',
};

export function MyQueueView({
  locale,
  user,
  activeBooking,
  history,
  notifications,
  busy,
  onCancel,
  onAcceptOffer,
  onMarkAllRead,
  onGoLogin,
}: Props) {
  const t = translations[locale];

  if (!user) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-slate-600 mb-4">{t.loginToBook}</p>
        <button
          onClick={onGoLogin}
          className="rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
        >
          {t.login}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Active Booking Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Ticket className="h-5 w-5 text-brand-500" />
          {t.activeBookingTitle}
        </h2>

        {!activeBooking ? (
          <p className="mt-4 text-sm text-slate-500">{t.noActiveBooking}</p>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-800">{activeBooking.session.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {t.queueNumber}: <span className="font-bold text-slate-800">#{activeBooking.queueNumber}</span>
                  {activeBooking.waitlistPosition && (
                    <span className="ml-3">
                      {t.waitlistPos}: <span className="font-bold text-amber-700">#{activeBooking.waitlistPosition}</span>
                    </span>
                  )}
                </div>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_BADGE[activeBooking.status] ?? 'bg-slate-100'}`}>
                {activeBooking.status}
              </span>
            </div>

            {activeBooking.ticket && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {t.physicalTicket}: <strong className="ml-1">{activeBooking.ticket.code}</strong>
              </div>
            )}

            {activeBooking.status === 'OFFERED' && (
              <div className="rounded-xl bg-orange-50 border border-orange-300 p-4 space-y-2">
                <div className="text-sm font-semibold text-orange-900">{t.offerExpireHint}</div>
                {activeBooking.offerExpiresAt && (
                  <div className="text-xs text-orange-700">
                    Expires: {new Date(activeBooking.offerExpiresAt).toLocaleTimeString()}
                  </div>
                )}
                <button
                  onClick={() => onAcceptOffer(activeBooking.id)}
                  disabled={busy}
                  className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
                >
                  {t.acceptOffer}
                </button>
              </div>
            )}

            {['RESERVED', 'WAITLISTED', 'OFFERED'].includes(activeBooking.status) && (
              <button
                onClick={() => onCancel(activeBooking.id)}
                disabled={busy}
                className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                {t.cancelBooking}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Bell className="h-4 w-4 text-brand-500" />
            {t.notifications}
          </h2>
          {notifications.some((n) => !n.isRead) && (
            <button onClick={onMarkAllRead} className="text-xs font-medium text-brand-600 hover:underline">
              {t.markAllRead}
            </button>
          )}
        </div>
        {notifications.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">{t.noNotifications}</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {notifications.map((n) => (
              <li key={n.id} className={`py-2.5 text-sm ${n.isRead ? 'text-slate-500' : 'text-slate-900 font-medium'}`}>
                <div>{getNotifText(locale, n.titleKey)}</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {new Date(n.createdAt).toLocaleString(locale === 'th' ? 'th-TH' : 'en-US')}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          {t.history}
        </h2>
        <div className="mt-3 space-y-2">
          {history.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <div>
                <span className="font-semibold text-slate-800">#{b.queueNumber}</span>{' '}
                <span className="text-slate-600">{b.session.name}</span>
                {b.ticket && <span className="ml-2 text-emerald-700">({b.ticket.code})</span>}
              </div>
              <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_BADGE[b.status] ?? 'bg-slate-100'}`}>
                {b.status}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

