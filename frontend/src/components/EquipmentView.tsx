import { useState } from 'react';
import { translations } from '../locales/translations';
import { EquipmentCondition, EquipmentItem, Locale, UserDto } from '../types';

interface Props {
  locale: Locale;
  items: EquipmentItem[];
  user: UserDto | null;
  busy: boolean;
  onReport: (id: string, description: string) => void;
  onUpdateStatus: (id: string, status: EquipmentCondition) => void;
}

export function EquipmentView({ locale, items, user, busy, onReport, onUpdateStatus }: Props) {
  const t = translations[locale];
  const [notes, setNotes] = useState<Record<string, string>>({});
  const isStaff = user?.role === 'STAFF' || user?.role === 'ADMIN';

  const statusStyle: Record<EquipmentCondition, string> = {
    NORMAL: 'bg-emerald-100 text-emerald-800',
    DAMAGED: 'bg-amber-100 text-amber-800',
    OUT_OF_SERVICE: 'bg-rose-100 text-rose-800',
  };

  const statusLabel: Record<EquipmentCondition, string> = {
    NORMAL: t.eqNormal,
    DAMAGED: t.eqDamaged,
    OUT_OF_SERVICE: t.eqOut,
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900">{t.equipmentTitle}</h2>
        <p className="text-xs text-slate-500 mt-1">{t.equipmentSubtitle}</p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {items.map((item) => (
          <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-900">
                  {locale === 'th' ? item.nameTh : item.nameEn}
                </div>
                {item.note && <div className="text-xs text-slate-500 mt-0.5">{item.note}</div>}
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold shrink-0 ${statusStyle[item.conditionStatus]}`}>
                {statusLabel[item.conditionStatus]}
              </span>
            </div>

            {isStaff && (
              <select
                value={item.conditionStatus}
                onChange={(e) => onUpdateStatus(item.id, e.target.value as EquipmentCondition)}
                disabled={busy}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="NORMAL">{t.eqNormal}</option>
                <option value="DAMAGED">{t.eqDamaged}</option>
                <option value="OUT_OF_SERVICE">{t.eqOut}</option>
              </select>
            )}

            {user && (
              <div className="flex gap-2">
                <input
                  value={notes[item.id] ?? ''}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  placeholder={t.reportPlaceholder}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  onClick={() => {
                    const desc = (notes[item.id] ?? '').trim();
                    if (desc.length >= 3) {
                      onReport(item.id, desc);
                      setNotes((prev) => ({ ...prev, [item.id]: '' }));
                    }
                  }}
                  disabled={busy}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  {t.submitReport}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

