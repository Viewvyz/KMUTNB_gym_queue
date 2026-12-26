import { useState } from 'react';
import { translations } from '../locales/translations';
import { BookingDto, Locale, PhysicalTicket, UserDto } from '../types';

interface Props {
  locale: Locale;
  bookings: BookingDto[];
  tickets: PhysicalTicket[];
  students: UserDto[];
  busy: boolean;
  onWalkIn: (userId: string) => void;
  onCheckIn: (bookingId: string, ticketId: number) => void;
  onReturn: (bookingId: string) => void;
  onNoShow: (bookingId: string) => void;
  onCancel: (bookingId: string) => void;
}

export function StaffDeskView({
  locale,
  bookings,
  tickets,
  students,
  busy,
  onWalkIn,
  onCheckIn,
  onReturn,
  onNoShow,
  onCancel,
}: Props) {
  const t = translations[locale];
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id ?? '');
  const [ticketSelections, setTicketSelections] = useState<Record<string, number>>({});

  const availableTickets = tickets.filter((tk) => tk.status === 'AVAILABLE');

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900">{t.walkInTitle}</h2>
        <p className="text-xs text-slate-500 mt-1">{t.walkInHint}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <select
            value={selectedStudentId || students[0]?.id || ''}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} — [{s.accountState}]
              </option>
            ))}
          </select>
          <button
            onClick={() => onWalkIn(selectedStudentId || students[0]?.id || '')}
            disabled={busy || students.length === 0}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {t.addWalkIn}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">{t.staffTitle}</h2>
          <span className="text-xs font-medium text-slate-500">
            {locale === 'th' ? `บัตรพร้อมจ่าย: ${availableTickets.length}/30` : `Available tickets: ${availableTickets.length}/30`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Ticket</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookings.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    {locale === 'th' ? 'ยังไม่มีรายการคิวในรอบนี้' : 'No bookings in this session yet.'}
                  </td>
                </tr>
              )}
              {bookings.map((b) => {
                const chosenTicket = ticketSelections[b.id] ?? availableTickets[0]?.id ?? 1;
                return (
                  <tr key={b.id}>
                    <td className="py-3 pr-3 font-bold">#{b.queueNumber}</td>
                    <td className="py-3 pr-3">
                      <div className="font-medium text-slate-900">{b.user?.fullName ?? b.userId}</div>
                      <div className="text-xs text-slate-500">
                        {b.user?.studentCode ?? b.user?.email}
                        {b.user && b.user.noShowLevel > 0 && (
                          <span className="ml-2 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800">
                            No-show {Math.min(3, b.user.noShowLevel)}/3
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-xs">{b.source}</td>
                    <td className="py-3 pr-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold">
                        {b.status}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-semibold text-emerald-700">{b.ticket?.code ?? '-'}</td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {b.status === 'RESERVED' && (
                          <>
                            <select
                              value={chosenTicket}
                              onChange={(e) =>
                                setTicketSelections((prev) => ({
                                  ...prev,
                                  [b.id]: Number(e.target.value),
                                }))
                              }
                              className="rounded border border-slate-300 px-2 py-1 text-xs"
                            >
                              {availableTickets.map((tk) => (
                                <option key={tk.id} value={tk.id}>
                                  {tk.code}
                                </option>
                              ))}
                            </select>
                            <button
                              onClick={() => onCheckIn(b.id, chosenTicket)}
                              disabled={busy || availableTickets.length === 0}
                              className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              {t.checkInIssue}
                            </button>
                            <button
                              onClick={() => onNoShow(b.id)}
                              disabled={busy}
                              className="rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600"
                            >
                              {t.markNoShow}
                            </button>
                          </>
                        )}
                        {b.status === 'CHECKED_IN' && (
                          <button
                            onClick={() => onReturn(b.id)}
                            disabled={busy}
                            className="rounded bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                          >
                            {t.returnTicket}
                          </button>
                        )}
                        {['RESERVED', 'WAITLISTED', 'OFFERED'].includes(b.status) && (
                          <button
                            onClick={() => onCancel(b.id)}
                            disabled={busy}
                            className="rounded border border-rose-300 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-50"
                          >
                            {t.cancel}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

