import { useState } from 'react';
import { translations } from '../locales/translations';
import { AnalyticsSummary, AuditLogItem, Locale, SystemPolicy, UserDto } from '../types';

interface Props {
  locale: Locale;
  policies: SystemPolicy[];
  users: UserDto[];
  auditLogs: AuditLogItem[];
  analytics: AnalyticsSummary | null;
  busy: boolean;
  onUpdatePolicy: (key: string, value: string) => void;
  onBlacklistAdd: (userId: string, reason: string) => void;
  onBlacklistRemove: (userId: string) => void;
}

export function AdminView({
  locale,
  policies,
  users,
  auditLogs,
  analytics,
  busy,
  onUpdatePolicy,
  onBlacklistAdd,
  onBlacklistRemove,
}: Props) {
  const t = translations[locale];
  const [drafts, setDrafts] = useState<Record<string, string>>({});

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

      {/* Policies */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-4">{t.policiesTitle}</h2>
        <div className="space-y-3">
          {policies.map((p) => {
            const val = drafts[p.key] ?? p.value;
            return (
              <div key={p.key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
                <div className="flex-1 min-w-[200px]">
                  <div className="text-sm font-semibold text-slate-900 font-mono">{p.key}</div>
                  <div className="text-xs text-slate-500">{p.description}</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={val}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [p.key]: e.target.value }))}
                    className="w-24 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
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

      {/* Blacklist management */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-4">{t.usersBlacklistTitle}</h2>
        <div className="space-y-2">
          {users
            .filter((u) => u.role === 'STUDENT' || u.role === 'PERSONNEL')
            .map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 p-3">
                <div>
                  <div className="text-sm font-medium text-slate-900">{u.fullName}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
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
                  {u.isBlacklisted ? (
                    <button
                      onClick={() => onBlacklistRemove(u.id)}
                      disabled={busy}
                      className="rounded border border-emerald-300 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                    >
                      {t.blacklistRemove}
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        const reason = window.prompt(
                          locale === 'th' ? 'ระบุเหตุผลในการขึ้นบัญชีดำ:' : 'Reason for blacklisting:'
                        );
                        if (reason?.trim()) onBlacklistAdd(u.id, reason.trim());
                      }}
                      disabled={busy}
                      className="rounded border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      {t.blacklistAdd}
                    </button>
                  )}
                </div>
              </div>
            ))}
        </div>
      </section>

      {/* Audit Log */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-3">{t.auditTitle}</h2>
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {auditLogs.map((log) => (
            <div key={log.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <div className="flex justify-between font-semibold text-slate-800">
                <span>{log.action}</span>
                <span className="text-slate-400 font-normal">
                  {new Date(log.createdAt).toLocaleString(locale === 'th' ? 'th-TH' : 'en-US')}
                </span>
              </div>
              <div className="text-slate-500 mt-0.5">
                {log.actor?.email ?? 'system'} · {log.entityType} ({log.entityId.slice(0, 8)}…)
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

