import { translations } from '../locales/translations';
import { Locale, UserDto } from '../types';

interface Props {
  locale: Locale;
  demoUsers: UserDto[];
  busy: boolean;
  onLogin: (email: string) => void;
}

export function LoginView({ locale, demoUsers, busy, onLogin }: Props) {
  const t = translations[locale];

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{t.devLoginTitle}</h2>
        <p className="text-xs text-slate-500 mt-1">{t.devLoginSubtitle}</p>
      </div>

      <div className="space-y-2">
        {demoUsers.map((u) => (
          <button
            key={u.id}
            onClick={() => onLogin(u.email)}
            disabled={busy}
            className="w-full flex items-center justify-between rounded-xl border border-slate-200 p-3.5 text-left hover:border-brand-500 hover:bg-brand-50/40 transition disabled:opacity-50"
          >
            <div>
              <div className="text-sm font-semibold text-slate-900">{u.fullName}</div>
              <div className="text-xs text-slate-500">{u.email}</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                {u.role}
              </span>
              {u.accountState !== 'normal' && (
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                    u.accountState === 'blacklisted'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {u.accountState}
                </span>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

