'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, CircleDot, Info, OctagonAlert, XCircle } from 'lucide-react';
import { cx } from '@/utils/format';
import type { Severity } from '@/modules/risk/rules';
import { severityColor } from '@/modules/risk/rules';
import { useApp } from '@/state/AppState';

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow: string; title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div>
        <div className="h-eyebrow text-cyan-400/90">{eyebrow}</div>
        <h1 className="mt-1 text-[22px] font-semibold tracking-tight text-white md:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-[13.5px] leading-relaxed text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 no-print">{actions}</div>}
    </div>
  );
}

export function Card({ title, eyebrow, right, children, className, id, pad = true }: { title?: ReactNode; eyebrow?: string; right?: ReactNode; children: ReactNode; className?: string; id?: string; pad?: boolean }) {
  return (
    <section id={id} className={cx('card fade-in', className)}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-3 border-b border-line/70 px-4 py-3 md:px-5">
          <div>
            {eyebrow && <div className="h-eyebrow mb-0.5">{eyebrow}</div>}
            {title && <h2 className="h-section">{title}</h2>}
          </div>
          {right}
        </header>
      )}
      <div className={cx(pad && 'card-pad')}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone, icon, hint }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'warn' | 'bad' | 'accent'; icon?: ReactNode; hint?: string }) {
  const toneCls = { good: 'text-emerald-300', warn: 'text-amber-200', bad: 'text-rose-300', accent: 'text-cyan-200' }[tone ?? 'accent'];
  return (
    <div className="card fade-in px-4 py-3.5" title={hint}>
      <div className="flex items-center justify-between">
        <div className="h-eyebrow">{label}</div>
        {icon && <div className="text-slate-500">{icon}</div>}
      </div>
      <div className={cx('mt-1.5 text-[24px] font-semibold leading-none num', tone ? toneCls : 'text-white')}>{value}</div>
      {sub && <div className="mt-1.5 text-[12px] leading-snug text-slate-400">{sub}</div>}
    </div>
  );
}

export function SeverityBadge({ s }: { s: Severity }) {
  const Icon = { Critical: OctagonAlert, High: AlertTriangle, Medium: Info, Low: CircleDot }[s];
  return (
    <span className={cx('chip', severityColor(s))}>
      <Icon size={11} /> {s}
    </span>
  );
}

export function StatusPill({ tone, children }: { tone: 'good' | 'warn' | 'bad' | 'neutral' | 'info'; children: ReactNode }) {
  const cls = {
    good: 'text-emerald-200 bg-emerald-500/10 ring-emerald-400/30',
    warn: 'text-amber-200 bg-amber-500/10 ring-amber-400/30',
    bad: 'text-rose-200 bg-rose-500/10 ring-rose-400/30',
    neutral: 'text-slate-300 bg-slate-500/10 ring-slate-400/25',
    info: 'text-cyan-200 bg-cyan-500/10 ring-cyan-400/30',
  }[tone];
  const Icon = { good: CheckCircle2, warn: AlertTriangle, bad: XCircle, neutral: CircleDot, info: Info }[tone];
  return (
    <span className={cx('chip', cls)}>
      <Icon size={11} />
      {children}
    </span>
  );
}

/** Clickable activity reference that opens the activity detail panel. */
export function ActLink({ id, className }: { id: string; className?: string }) {
  const { openActivity } = useApp();
  return (
    <button type="button" onClick={() => openActivity(id)} className={cx('link-id', className)}>
      {id}
    </button>
  );
}

/** Renders a text containing activity IDs (A1234 / M1234) with clickable links. */
export function LinkedText({ text }: { text: string }) {
  const parts = text.split(/\b([AM]\d{4,5})\b/g);
  return (
    <>
      {parts.map((p, i) => (/^[AM]\d{4,5}$/.test(p) ? <ActLink key={i} id={p} /> : <span key={i}>{p}</span>))}
    </>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line px-6 py-10 text-center">
      <CircleDot className="mb-2 text-slate-600" size={20} />
      <div className="text-[13px] font-medium text-slate-300">{title}</div>
      {children && <div className="mt-1 text-[12px] text-slate-500">{children}</div>}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-slate-300">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden>
            <line x1="1" y1="4" x2="17" y2="4" stroke={i.color} strokeWidth="2.5" strokeDasharray={i.dashed ? '4 3' : undefined} strokeLinecap="round" />
          </svg>
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function Meter({ value, color, max = 100 }: { value: number; color: string; max?: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-700">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
    </div>
  );
}
