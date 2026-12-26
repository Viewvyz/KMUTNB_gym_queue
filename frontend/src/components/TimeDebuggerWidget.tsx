import { ChevronLeft, ChevronRight, Clock, Pause, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { ClockState, Locale } from '../types';

export type ShiftUnit = 'minute' | 'hour' | 'day' | 'week' | 'year';

interface Props {
  locale: Locale;
  clock: ClockState | null;
  busy: boolean;
  onShift: (unit: ShiftUnit, amount: number) => void;
  onReset: () => void;
}

const STEP_ROWS: Array<{
  unit: ShiftUnit;
  amount: number;
  labelTh: string;
  labelEn: string;
}> = [
  { unit: 'minute', amount: 10, labelTh: '10 นาที', labelEn: '10 min' },
  { unit: 'minute', amount: 30, labelTh: '30 นาที', labelEn: '30 min' },
  { unit: 'hour', amount: 1, labelTh: '1 ชม.', labelEn: '1 hr' },
  { unit: 'day', amount: 1, labelTh: '1 วัน', labelEn: '1 day' },
  { unit: 'week', amount: 1, labelTh: '1 สัปดาห์', labelEn: '1 week' },
  { unit: 'year', amount: 1, labelTh: '1 ปี', labelEn: '1 year' },
];

function formatOffset(offsetMs: number, isTh: boolean): string {
  const absSec = Math.round(Math.abs(offsetMs) / 1000);
  if (absSec < 30) return isTh ? 'ใกล้เคียงเวลาจริง' : 'Near real time';
  const sign = offsetMs >= 0 ? '+' : '-';

  const years = Math.floor(absSec / (365 * 86400));
  const days = Math.floor((absSec % (365 * 86400)) / 86400);
  const hours = Math.floor((absSec % 86400) / 3600);
  const mins = Math.floor((absSec % 3600) / 60);

  const parts: string[] = [];
  if (years > 0) parts.push(isTh ? `${years} ปี` : `${years}y`);
  if (days > 0) parts.push(isTh ? `${days} วัน` : `${days}d`);
  if (hours > 0) parts.push(isTh ? `${hours} ชม.` : `${hours}h`);
  if (mins > 0 && years === 0) parts.push(isTh ? `${mins} นาที` : `${mins}m`);

  return `${sign}${parts.join(' ')}`;
}

export function TimeDebuggerWidget({ locale, clock, busy, onShift, onReset }: Props) {
  const [open, setOpen] = useState(true);
  if (!clock) return null;

  const isTh = locale === 'th';
  const nowDate = new Date(clock.now);
  const formattedDate = nowDate.toLocaleDateString(isTh ? 'th-TH' : 'en-US', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const formattedTime = nowDate.toLocaleTimeString(isTh ? 'th-TH' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed right-3 top-28 z-40 flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-xl hover:bg-slate-800 transition"
        title={isTh ? 'เปิดนาฬิกาจำลอง' : 'Open time debugger'}
      >
        <ChevronLeft className="h-3.5 w-3.5 text-brand-500" />
        <Clock className="h-3.5 w-3.5 text-brand-500" />
        <span className="font-mono">{formattedTime}</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Time Debugger"
      className="fixed right-3 top-24 z-40 w-[264px] rounded-2xl border border-slate-700 bg-slate-900/95 p-3.5 text-white shadow-2xl backdrop-blur"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-700/80">
        <div className="flex items-center gap-1.5">
          <Clock className="h-4 w-4 text-brand-500" />
          <span className="text-xs font-bold tracking-wide">
            {isTh ? 'นาฬิกาจำลอง (Debugger)' : 'Time Debugger'}
          </span>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          title={isTh ? 'ย่อเก็บ' : 'Collapse'}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Frozen Clock Display */}
      <div className="mt-2.5 rounded-xl bg-slate-950/90 border border-slate-800 p-3 text-center">
        <div className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
          <Pause className="h-2.5 w-2.5" />
          {isTh ? 'หยุดเวลา (ไม่เดินเอง)' : 'FROZEN CLOCK'}
        </div>
        <div className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight text-white">
          {formattedTime}
        </div>
        <div className="text-xs text-slate-300">{formattedDate}</div>
        <div className="mt-1 text-[10px] text-orange-300 font-medium">
          {formatOffset(clock.offsetMs, isTh)}
        </div>
      </div>

      {/* Active Session Indicator */}
      {clock.currentSession && (
        <div className="mt-2 rounded-lg bg-slate-800/80 px-2.5 py-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-slate-100">
              {clock.currentSession.name}
            </span>
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                clock.currentSession.status === 'ACTIVE'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : clock.currentSession.status === 'OPEN'
                    ? 'bg-sky-500/20 text-sky-300'
                    : clock.currentSession.status === 'CLOSED'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-slate-600/40 text-slate-300'
              }`}
            >
              {clock.currentSession.status}
            </span>
          </div>
        </div>
      )}

      {/* ± Step Buttons */}
      <div className="mt-2.5 space-y-1.5">
        {STEP_ROWS.map((row) => (
          <div key={`${row.unit}-${row.amount}`} className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
            <button
              disabled={busy}
              onClick={() => onShift(row.unit, -row.amount)}
              className="rounded-lg border border-slate-700 bg-slate-800 py-1 text-[11px] font-semibold text-slate-200 hover:border-rose-400 hover:bg-rose-500/20 disabled:opacity-40 transition"
            >
              -{row.amount}
            </button>
            <span className="w-[68px] text-center text-[11px] text-slate-300 font-medium">
              {isTh ? row.labelTh : row.labelEn}
            </span>
            <button
              disabled={busy}
              onClick={() => onShift(row.unit, row.amount)}
              className="rounded-lg border border-slate-700 bg-slate-800 py-1 text-[11px] font-semibold text-orange-300 hover:border-brand-500 hover:bg-brand-500/20 disabled:opacity-40 transition"
            >
              +{row.amount}
            </button>
          </div>
        ))}
      </div>

      {/* Reset button */}
      <button
        disabled={busy}
        onClick={onReset}
        className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 border border-slate-600 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40 transition"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        {isTh ? 'รีเซ็ตเป็นเวลาปัจจุบัน' : 'Reset to real time'}
      </button>
    </aside>
  );
}

