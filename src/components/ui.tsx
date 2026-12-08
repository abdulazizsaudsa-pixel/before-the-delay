'use client';

import { useEffect, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, Clock3, OctagonAlert, X, XCircle } from 'lucide-react';
import type { ActStatus, ReadyStatus } from '@/types';
import type { Severity } from '@/modules/risk/rules';
import { useApp } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { cx } from '@/utils/format';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-[21px] font-semibold text-slate-900 md:text-[23px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-[13.5px] leading-relaxed text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, right, children, className, id, pad = true, sub }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; id?: string; pad?: boolean; sub?: ReactNode }) {
  return (
    <section id={id} className={cx('card fade-in', className)}>
      {(title || right) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="h-section">{title}</h2>}
            {sub && <p className="mt-0.5 text-[12.5px] text-slate-500">{sub}</p>}
          </div>
          {right}
        </header>
      )}
      <div className={cx(pad && 'card-pad')}>{children}</div>
    </section>
  );
}

const TONE = { good: 'text-green-700', warn: 'text-amber-700', bad: 'text-red-700', neutral: 'text-slate-900' } as const;
export type Tone = keyof typeof TONE;

export function Stat({ label, value, sub, tone = 'neutral', icon, id }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: Tone; icon?: ReactNode; id?: string }) {
  return (
    <div id={id} className="card fade-in px-4 py-3">
      <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-slate-500">
        <span>{label}</span>
        {icon}
      </div>
      <div className={cx('mt-1 text-[22px] font-semibold leading-tight num', TONE[tone])}>{value}</div>
      {sub && <div className="mt-1 text-[12px] leading-snug text-slate-500">{sub}</div>}
    </div>
  );
}

const SEV: Record<Severity, { cls: string; Icon: typeof AlertTriangle }> = {
  Critical: { cls: 'bg-red-50 text-red-700 ring-red-200', Icon: OctagonAlert },
  High: { cls: 'bg-amber-50 text-amber-800 ring-amber-200', Icon: AlertTriangle },
  Medium: { cls: 'bg-yellow-50 text-yellow-800 ring-yellow-200', Icon: AlertTriangle },
  Low: { cls: 'bg-slate-50 text-slate-600 ring-slate-200', Icon: CircleDashed },
};
export function SevBadge({ s }: { s: Severity }) {
  const { sev } = useT();
  const { cls, Icon } = SEV[s];
  return <span className={cx('chip', cls)}><Icon size={12} />{sev(s)}</span>;
}

const READY: Record<ReadyStatus | 'n/a', { cls: string; Icon: typeof AlertTriangle }> = {
  Ready: { cls: 'bg-green-50 text-green-800 ring-green-200', Icon: CheckCircle2 },
  Pending: { cls: 'bg-amber-50 text-amber-800 ring-amber-200', Icon: Clock3 },
  Blocked: { cls: 'bg-red-50 text-red-700 ring-red-200', Icon: XCircle },
  'n/a': { cls: 'bg-white text-slate-400 ring-slate-200', Icon: CircleDashed },
};
export function ReadyBadge({ s, compact }: { s: ReadyStatus | 'n/a'; compact?: boolean }) {
  const { t } = useT();
  const { cls, Icon } = READY[s];
  return (
    <span className={cx('chip', cls)} title={t(s)}>
      <Icon size={12} />
      {!compact && t(s)}
    </span>
  );
}

export function StatusPill({ s }: { s: ActStatus }) {
  const { t } = useT();
  const cls = s === 'Completed' ? 'bg-green-50 text-green-800 ring-green-200' : s === 'In Progress' ? 'bg-blue-50 text-blue-800 ring-blue-200' : 'bg-slate-50 text-slate-600 ring-slate-200';
  return <span className={cx('chip', cls)}>{t(s)}</span>;
}

export function CritTag() {
  const { t } = useT();
  return <span className="chip bg-red-600 text-white ring-red-600">{t('Critical')}</span>;
}

/** Activity ID that opens the activity panel. */
export function ActLink({ id, withName }: { id: string; withName?: boolean }) {
  const { openActivity, data } = useApp();
  const { name } = useT();
  const a = data.activities.find((x) => x.id === id);
  if (!a) return <span className="mono text-slate-700">{id}</span>;
  return (
    <button type="button" onClick={() => openActivity(id)} className="text-start">
      <span className="link-id" dir="ltr">{id}</span>
      {withName && <span className="ms-1.5 text-slate-800 hover:text-blue-700">{name(a)}</span>}
    </button>
  );
}

/** Any reference: activities open the panel, register / package / interface IDs are shown as tags. */
export function Ref({ id }: { id: string }) {
  const { data } = useApp();
  if (data.activities.some((a) => a.id === id)) return <ActLink id={id} />;
  return <span className="mono rounded bg-slate-100 px-1 py-0.5 text-slate-700" dir="ltr">{id}</span>;
}

export function Meter({ value, tone = 'blue', className }: { value: number; tone?: 'blue' | 'green' | 'amber' | 'red' | 'slate'; className?: string }) {
  const c = { blue: 'bg-blue-600', green: 'bg-green-600', amber: 'bg-amber-500', red: 'bg-red-600', slate: 'bg-slate-400' }[tone];
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-slate-200', className)}>
      <div className={cx('h-full rounded-full', c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-slate-300 px-4 py-6 text-center text-[13px] text-slate-500">{children}</div>;
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cx('rounded px-2.5 py-1 text-[12.5px] font-medium transition', value === o.value ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { t } = useT();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="no-print fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-[8vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className={cx('w-full rounded-lg bg-white shadow-xl fade-in', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="h-section">{title}</h2>
          <button type="button" className="btn btn-ghost px-1.5" onClick={onClose} aria-label={t('Close')}><X size={16} /></button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Errors({ list }: { list: { en: string; ar: string }[] }) {
  const { L } = useT();
  if (!list.length) return null;
  return (
    <ul className="mt-3 space-y-1 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800">
      {list.map((e, i) => <li key={i}>• {L(e)}</li>)}
    </ul>
  );
}

/** Small "x → y" with a coloured delta. Positive = later (bad). */
export function DeltaWd({ n }: { n: number }) {
  const { signedWd } = useT();
  return <span className={cx('num font-medium', n > 0 ? 'text-red-700' : n < 0 ? 'text-green-700' : 'text-slate-500')} dir="ltr">{signedWd(n)}</span>;
}
