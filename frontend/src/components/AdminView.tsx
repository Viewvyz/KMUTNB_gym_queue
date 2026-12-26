import { useState } from 'react';
import { translations } from '../locales/translations';
import {
  AdminSessionItem,
  AnalyticsSummary,
  AuditLogItem,
  BookingDto,
  EquipmentItem,
  Locale,
  PhysicalTicket,
  Role,
  SystemPolicy,
  UserDto,
} from '../types';

type AdminSubTab = 'monitor' | 'users' | 'sessions' | 'equipment' | 'policies' | 'audit';

interface Props {
  locale: Locale;
  policies: SystemPolicy[];
  users: UserDto[];
  tickets: PhysicalTicket[];
  bookings: BookingDto[];
  sessions: AdminSessionItem[];
  equipment: EquipmentItem[];
  auditLogs: AuditLogItem[];
  analytics: AnalyticsSummary | null;
  busy: boolean;
  onUpdatePolicy: (key: string, value: string) => void;
  onBlacklistAdd: (userId: string, reason: string) => void;
  onBlacklistRemove: (userId: string) => void;
  onResetPenalty: (userId: string) => void;
  onUpdateUser: (userId: string, payload: { role?: Role; noShowLevel?: number }) => void;
  onUpdateTicket: (ticketId: number, status: 'AVAILABLE' | 'DISABLED', forceRelease?: boolean) => void;
  onDeleteBooking: (bookingId: string) => void;
  onCreateSession: (payload: {
    name: string;
    startAt: string;
    endAt: string;
    ticketCapacity: number;
    status: 'UPCOMING' | 'OPEN' | 'ACTIVE' | 'CLOSED';
    isPrimeTime: boolean;
  }) => void;
  onUpdateSession: (
    sessionId: string,
    payload: { status?: 'UPCOMING' | 'OPEN' | 'ACTIVE' | 'CLOSED'; ticketCapacity?: number; isPrimeTime?: boolean }
  ) => void;
  onDeleteSession: (sessionId: string) => void;
  onCreateEquipment: (payload: { nameTh: string; nameEn: string; note?: string | null }) => void;
  onDeleteEquipment: (id: string) => void;
}

export function AdminView({
  locale,
  policies,
  users,
  tickets,
  bookings,
  sessions,
  equipment,
  auditLogs,
  analytics,
  busy,
  onUpdatePolicy,
  onBlacklistAdd,
  onBlacklistRemove,
  onResetPenalty,
  onUpdateUser,
  onUpdateTicket,
  onDeleteBooking,
  onCreateSession,
  onUpdateSession,
  onDeleteSession,
  onCreateEquipment,
  onDeleteEquipment,
}: Props) {
  const t = translations[locale];
  const [subTab, setSubTab] = useState<AdminSubTab>('monitor');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // New session form
  const [sessName, setSessName] = useState('');
  const [sessStart, setSessStart] = useState(() => {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [sessEnd, setSessEnd] = useState(() => {
    const d = new Date(Date.now() + 90 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [sessCap, setSessCap] = useState(30);
  const [sessPrime, setSessPrime] = useState(false);

  // New equipment form
  const [eqTh, setEqTh] = useState('');
  const [eqEn, setEqEn] = useState('');
  const [eqNote, setEqNote] = useState('');

  const isTh = locale === 'th';

  const tabs: Array<{ id: AdminSubTab; label: string }> = [
    { id: 'monitor', label: isTh ? 'ข้อมูลสด & บัตร T-01..30' : 'Live Monitor & Tickets' },
    { id: 'users', label: isTh ? 'ผู้ใช้ & รีเซ็ตโทษ' : 'Users & Penalties' },
    { id: 'sessions', label: isTh ? 'รอบเวลา' : 'Sessions' },
    { id: 'equipment', label: isTh ? 'จัดการอุปกรณ์' : 'Equipment' },
    { id: 'policies', label: isTh ? 'นโยบายระบบ' : 'Policies' },
    { id: 'audit', label: `Audit Log (${auditLogs.length})` },
  ];

  const ticketStyle: Record<PhysicalTicket['status'], string> = {
    AVAILABLE: 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100',
    ISSUED: 'bg-orange-100 border-orange-300 text-orange-900 hover:bg-orange-200',
    DISABLED: 'bg-slate-200 border-slate-300 text-slate-500 hover:bg-slate-300',
  };

  return (
    <div className="space-y-5">
      {/* Analytics */}
      {analytics && (
        <section className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{t.pageViews}</div>
            <div className="mt-1 text-2xl font-bold">{analytics.totalVisitsToday}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{t.uniqueVisitors}</div>
            <div className="mt-1 text-2xl font-bold">{analytics.uniqueVisitorsToday}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{t.bookingsToday}</div>
            <div className="mt-1 text-2xl font-bold">{analytics.totalBookingsToday}</div>
          </div>
        </section>
      )}

      {/* Sub-navigation */}
      <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setSubTab(item.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subTab === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 1. LIVE MONITOR: Physical Tickets Grid + Bookings Table */}
      {subTab === 'monitor' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {isTh ? 'ผังบัตรจริงแบบสด (T-01 – T-30)' : 'Live Physical Tickets Grid (T-01 – T-30)'}
              </h2>
              <div className="flex gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded bg-emerald-400" /> {isTh ? 'ว่าง' : 'Available'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded bg-orange-400" /> {isTh ? 'ถูกจ่ายอยู่' : 'Issued'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded bg-slate-400" /> {isTh ? 'ปิดใช้งาน' : 'Disabled'}
                </span>
              </div>
            </div>
            <p className="mb-3 text-xs text-slate-500">
              {isTh
                ? 'คลิกที่บัตรเพื่อสลับ เปิด/ปิดใช้งาน หรือกดปล่อยบัตรที่ค้างอยู่ (บันทึก Audit Log อัตโนมัติ)'
                : 'Click a ticket to toggle AVAILABLE/DISABLED or force-release a stuck ticket (logged in Audit Log).'}
            </p>
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-10">
              {tickets.map((tk) => (
                <button
                  key={tk.id}
                  disabled={busy}
                  onClick={() => {
                    if (tk.status === 'ISSUED') {
                      if (
                        window.confirm(
                          isTh
                            ? `บังคับปล่อยบัตร ${tk.code} และตั้งรายการจองนั้นเป็น RETURNED?`
                            : `Force-release ${tk.code} and mark its booking as RETURNED?`
                        )
                      ) {
                        onUpdateTicket(tk.id, 'AVAILABLE', true);
                      }
                    } else if (tk.status === 'AVAILABLE') {
                      onUpdateTicket(tk.id, 'DISABLED');
                    } else {
                      onUpdateTicket(tk.id, 'AVAILABLE');
                    }
                  }}
                  className={`rounded-lg border px-2 py-2.5 text-center text-xs font-bold transition disabled:opacity-50 ${ticketStyle[tk.status]}`}
                >
                  {tk.code}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              {isTh ? `รายการจองล่าสุด (${bookings.length})` : `Live Bookings (${bookings.length})`}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-2">{isTh ? 'ผู้ใช้' : 'User'}</th>
                    <th className="py-2 pr-2">{isTh ? 'รอบ' : 'Session'}</th>
                    <th className="py-2 pr-2">{isTh ? 'ที่มา' : 'Source'}</th>
                    <th className="py-2 pr-2">{isTh ? 'สถานะ' : 'Status'}</th>
                    <th className="py-2 pr-2">{isTh ? 'บัตร' : 'Ticket'}</th>
                    <th className="py-2">{isTh ? 'จัดการ' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400">
                        {isTh ? 'ยังไม่มีรายการจอง' : 'No bookings yet.'}
                      </td>
                    </tr>
                  )}
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2 pr-2 font-bold">#{b.queueNumber}</td>
                      <td className="py-2 pr-2">
                        <div className="font-medium text-slate-900">{b.user?.fullName ?? b.userId}</div>
                        <div className="text-[11px] text-slate-400">{b.user?.email}</div>
                      </td>
                      <td className="py-2 pr-2 text-slate-600">{b.session.name}</td>
                      <td className="py-2 pr-2">{b.source}</td>
                      <td className="py-2 pr-2">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold">{b.status}</span>
                      </td>
                      <td className="py-2 pr-2 font-semibold text-emerald-700">{b.ticket?.code ?? '-'}</td>
                      <td className="py-2">
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                isTh
                                  ? `ลบรายการจอง #${b.queueNumber} นี้? (หากถือบัตรอยู่ระบบจะปล่อยบัตรคืนให้)`
                                  : `Delete booking #${b.queueNumber}? (Any assigned ticket will be released.)`
                              )
                            ) {
                              onDeleteBooking(b.id);
                            }
                          }}
                          className="rounded border border-rose-300 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                        >
                          {isTh ? 'ลบ' : 'Delete'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* 2. USERS, ROLES, PENALTY RESET & BLACKLIST */}
      {subTab === 'users' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-base font-bold text-slate-900">{t.usersBlacklistTitle}</h2>
          <div className="space-y-2.5">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
              >
                <div className="min-w-[200px]">
                  <div className="text-sm font-semibold text-slate-900">{u.fullName}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`rounded-full px-2 py-0.5 font-bold ${
                        u.accountState === 'blacklisted'
                          ? 'bg-red-100 text-red-800'
                          : u.accountState === 'online_suspended'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {u.accountState === 'blacklisted'
                        ? t.stateBlacklisted
                        : u.accountState === 'online_suspended'
                          ? t.stateSuspended
                          : t.stateNormal}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                      No-show: {u.noShowLevel}/3
                    </span>
                    {u.suspendedUntil && (
                      <span className="text-orange-700">
                        {t.banUntil}: {new Date(u.suspendedUntil).toLocaleDateString(isTh ? 'th-TH' : 'en-US')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Change Role */}
                  <select
                    value={u.role}
                    disabled={busy}
                    onChange={(e) => onUpdateUser(u.id, { role: e.target.value as Role })}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="STUDENT">STUDENT</option>
                    <option value="PERSONNEL">PERSONNEL</option>
                    <option value="STAFF">STAFF</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>

                  {/* Adjust No-show Level directly */}
                  <select
                    value={Math.min(3, u.noShowLevel)}
                    disabled={busy}
                    onChange={(e) => onUpdateUser(u.id, { noShowLevel: Number(e.target.value) })}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                    title="Set no-show strike level"
                  >
                    <option value={0}>0/3</option>
                    <option value={1}>1/3</option>
                    <option value={2}>2/3</option>
                    <option value={3}>3/3</option>
                  </select>

                  {/* One-click Reset Penalty */}
                  {(u.noShowLevel > 0 || u.suspendedUntil) && (
                    <button
                      onClick={() => onResetPenalty(u.id)}
                      disabled={busy}
                      className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      {isTh ? 'รีเซ็ตโทษ' : 'Reset Penalty'}
                    </button>
                  )}

                  {/* Blacklist Toggle */}
                  {u.isBlacklisted ? (
                    <button
                      onClick={() => onBlacklistRemove(u.id)}
                      disabled={busy}
                      className="rounded-lg border border-emerald-300 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                    >
                      {t.blacklistRemove}
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        const reason = window.prompt(
                          isTh ? 'ระบุเหตุผลในการขึ้นบัญชีดำ:' : 'Reason for blacklisting:'
                        );
                        if (reason?.trim()) onBlacklistAdd(u.id, reason.trim());
                      }}
                      disabled={busy}
                      className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      {t.blacklistAdd}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. SESSIONS CRUD */}
      {subTab === 'sessions' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              {isTh ? 'สร้างรอบเวลาใหม่' : 'Create New Session'}
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                value={sessName}
                onChange={(e) => setSessName(e.target.value)}
                placeholder={isTh ? 'ชื่อรอบ เช่น รอบพิเศษ (18:00-19:00)' : 'Session name'}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                max={30}
                value={sessCap}
                onChange={(e) => setSessCap(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="datetime-local"
                value={sessStart}
                onChange={(e) => setSessStart(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="datetime-local"
                value={sessEnd}
                onChange={(e) => setSessEnd(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={sessPrime}
                  onChange={(e) => setSessPrime(e.target.checked)}
                />
                Prime Time
              </label>
              <button
                disabled={busy || !sessName.trim()}
                onClick={() => {
                  onCreateSession({
                    name: sessName.trim(),
                    startAt: new Date(sessStart).toISOString(),
                    endAt: new Date(sessEnd).toISOString(),
                    ticketCapacity: sessCap,
                    status: 'OPEN',
                    isPrimeTime: sessPrime,
                  });
                  setSessName('');
                }}
                className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {isTh ? '+ สร้างรอบ' : '+ Create Session'}
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {s.name} {s.isPrimeTime && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">Prime</span>}
                  </div>
                  <div className="text-xs text-slate-500">
                    {new Date(s.startAt).toLocaleString(isTh ? 'th-TH' : 'en-US')} · Cap: {s.ticketCapacity} · Bookings: {s._count.bookings}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={s.status}
                    disabled={busy}
                    onChange={(e) =>
                      onUpdateSession(s.id, {
                        status: e.target.value as 'UPCOMING' | 'OPEN' | 'ACTIVE' | 'CLOSED',
                      })
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="UPCOMING">UPCOMING</option>
                    <option value="OPEN">OPEN</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                  <button
                    disabled={busy || s._count.bookings > 0}
                    onClick={() => onDeleteSession(s.id)}
                    className="rounded border border-rose-300 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                    title={s._count.bookings > 0 ? 'Cannot delete session with bookings' : 'Delete session'}
                  >
                    {isTh ? 'ลบ' : 'Delete'}
                  </button>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* 4. EQUIPMENT CRUD */}
      {subTab === 'equipment' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              {isTh ? 'เพิ่มอุปกรณ์ใหม่' : 'Add Equipment Item'}
            </h2>
            <div className="grid gap-3 md:grid-cols-3">
              <input
                value={eqTh}
                onChange={(e) => setEqTh(e.target.value)}
                placeholder={isTh ? 'ชื่อภาษาไทย' : 'Thai name'}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={eqEn}
                onChange={(e) => setEqEn(e.target.value)}
                placeholder={isTh ? 'ชื่อภาษาอังกฤษ' : 'English name'}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={eqNote}
                onChange={(e) => setEqNote(e.target.value)}
                placeholder={isTh ? 'หมายเหตุ (ไม่บังคับ)' : 'Note (optional)'}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              disabled={busy || !eqTh.trim() || !eqEn.trim()}
              onClick={() => {
                onCreateEquipment({ nameTh: eqTh.trim(), nameEn: eqEn.trim(), note: eqNote.trim() || null });
                setEqTh('');
                setEqEn('');
                setEqNote('');
              }}
              className="mt-3 rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {isTh ? '+ เพิ่มอุปกรณ์' : '+ Add Equipment'}
            </button>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
            {equipment.map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 text-sm">
                <div>
                  <span className="font-semibold text-slate-900">{isTh ? item.nameTh : item.nameEn}</span>
                  <span className="ml-2 text-xs text-slate-500">({item.conditionStatus})</span>
                </div>
                <button
                  disabled={busy}
                  onClick={() => onDeleteEquipment(item.id)}
                  className="rounded border border-rose-300 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-50"
                >
                  {isTh ? 'ลบ' : 'Delete'}
                </button>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* 5. POLICIES */}
      {subTab === 'policies' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-base font-bold text-slate-900">{t.policiesTitle}</h2>
          <div className="space-y-3">
            {policies.map((p) => {
              const val = drafts[p.key] ?? p.value;
              return (
                <div key={p.key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
                  <div className="min-w-[200px] flex-1">
                    <div className="font-mono text-sm font-semibold text-slate-900">{p.key}</div>
                    <div className="text-xs text-slate-500">{p.description}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={val}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [p.key]: e.target.value }))}
                      className="w-28 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                    <button
                      onClick={() => onUpdatePolicy(p.key, val)}
                      disabled={busy}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                    >
                      {t.save}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. AUDIT LOG */}
      {subTab === 'audit' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-base font-bold text-slate-900">{t.auditTitle}</h2>
          <div className="max-h-[480px] space-y-2 overflow-y-auto">
            {auditLogs.map((log) => (
              <div key={log.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>{log.action}</span>
                  <span className="font-normal text-slate-400">
                    {new Date(log.createdAt).toLocaleString(isTh ? 'th-TH' : 'en-US')}
                  </span>
                </div>
                <div className="mt-0.5 text-slate-500">
                  {log.actor?.email ?? 'system'} · {log.entityType} ({log.entityId.slice(0, 8)}…)
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
