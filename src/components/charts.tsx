'use client';

import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Analysis, ScheduleKey } from '@/modules/simulation/analysis';
import { sCurve } from '@/modules/scheduling/progress';
import type { DisciplineRow } from '@/modules/reporting/report';
import { useT } from '@/i18n/useT';
import { C } from '@/utils/colors';

const tip = {
  contentStyle: { background: '#fff', border: '1px solid #e2e7ee', borderRadius: 6, fontSize: 12, color: '#0f172a', boxShadow: '0 4px 12px rgba(15,23,42,.08)' },
  labelStyle: { color: '#475569', marginBottom: 4 },
  itemStyle: { padding: 0 },
};

function LegendRow({ items }: { items: { label: string; color: string; dashed?: boolean; dot?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-600">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          {i.dot ? <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
            : <svg width="20" height="6"><line x1="0" x2="20" y1="3" y2="3" stroke={i.color} strokeWidth="2.5" strokeDasharray={i.dashed ? '4 3' : undefined} /></svg>}
          {i.label}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ S-curve */
export function SCurveChart({ an }: { an: Analysis }) {
  const { t, m, d, ar } = useT();
  const data = useMemo(() => sCurve(an.data.activities, an.baseline, an.forecast, an.cal, an.data.meta.dataDate), [an]);
  return (
    <div>
      <LegendRow items={[
        { label: t('Planned'), color: C.base },
        { label: t('Reported'), color: C.rep, dashed: true },
        { label: t('Verified'), color: C.fc },
        { label: t('Current forecast'), color: C.fc, dashed: true },
      ]} />
      <div className="mt-2 h-[260px]" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: ar ? -12 : 14, left: ar ? 14 : -12, bottom: 0 }}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis dataKey="date" reversed={ar} tickFormatter={m} tick={{ fill: C.axis, fontSize: 11 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} minTickGap={40} />
            <YAxis orientation={ar ? 'right' : 'left'} domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: C.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip {...tip} labelFormatter={(l) => d(String(l))} formatter={(v: number, n: string) => [`${v.toFixed(1)}%`, n]} />
            <ReferenceLine x={an.data.meta.dataDate} stroke="#1d4ed8" strokeDasharray="3 3" label={{ value: t('Data date'), fill: '#1d4ed8', fontSize: 10, position: 'insideTopRight' }} />
            <Line type="monotone" dataKey="planned" name={t('Planned')} stroke={C.base} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="reported" name={t('Reported')} stroke={C.rep} strokeWidth={2} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="physical" name={t('Verified')} stroke={C.fc} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="forecast" name={t('Current forecast')} stroke={C.fc} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-[11.5px] text-slate-500">{ar
        ? 'موزون بميزانية الأنشطة. التاريخ السابق موزع خطياً بين التواريخ الفعلية؛ والتوقع يوزع العمل المتبقي المتحقق على تواريخ التوقع الحالي.'
        : 'Weighted by activity budget. History is spread linearly between actual dates; the forecast spreads remaining verified work over the current forecast dates.'}</p>
    </div>
  );
}

/* ------------------------------------------------- completion date strip */
const SCHED_COLOR: Record<ScheduleKey, string> = { baseline: C.base, reported: C.rep, forecast: C.fc, unmitigated: C.um, recovery: C.rc };

/** Dot plot of completion dates against the contractual date (one axis, direct labels). */
export function CompletionStrip({ an, keys }: { an: Analysis; keys: ScheduleKey[] }) {
  const { t, d, ar, signedWd } = useT();
  const label: Record<ScheduleKey, string> = { baseline: t('Baseline'), reported: t('Reported programme'), forecast: t('Current forecast'), unmitigated: t('Scenario without intervention'), recovery: t('Scenario with recovery') };
  const vals = keys.map((k) => an.finishIdx[k]);
  const lo = Math.min(...vals, an.contractIdx) - 15;
  const hi = Math.max(...vals, an.contractIdx) + 15;
  const pos = (i: number) => { const p = ((i - lo) / (hi - lo)) * 100; return ar ? 100 - p : p; };
  return (
    <div className="space-y-2" data-testid="completion-strip">
      {keys.map((k) => {
        const v = an.finishIdx[k];
        const late = v - an.contractIdx;
        return (
          <div key={k} className="grid grid-cols-[150px_1fr_120px] items-center gap-3 text-[12.5px] sm:grid-cols-[190px_1fr_150px]">
            <span className="text-slate-700">{label[k]}</span>
            <div className="relative h-5">
              <div className="absolute inset-x-0 top-1/2 h-px bg-slate-200" />
              <div className="absolute top-0 h-5 w-0.5 bg-red-600" style={{ left: `${pos(an.contractIdx)}%` }} title={t('Contract completion')} />
              <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white" style={{ left: `${pos(v)}%`, background: SCHED_COLOR[k] }} />
            </div>
            <span className="num flex flex-wrap justify-end gap-x-1.5">
              <span className="font-medium text-slate-900">{d(an.cal.dateOf(v))}</span>
              <span className={late > 0 ? 'text-red-700' : 'text-green-700'} dir="ltr">{signedWd(late)}</span>
            </span>
          </div>
        );
      })}
      <div className="grid grid-cols-[150px_1fr_120px] gap-3 text-[11.5px] text-slate-500 sm:grid-cols-[190px_1fr_150px]">
        <span />
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-red-600" />{t('Contract completion')} {d(an.data.meta.contractCompletion)}</span>
        <span className="text-end">{t('vs contract')}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------- milestone comparison */
export function MilestoneChart({ an, keys }: { an: Analysis; keys: ScheduleKey[] }) {
  const { t, d, name, ar } = useT();
  const label: Record<ScheduleKey, string> = { baseline: t('Baseline'), reported: t('Reported programme'), forecast: t('Current forecast'), unmitigated: t('Without intervention'), recovery: t('With recovery') };
  const rows = an.milestones;
  const all = rows.flatMap((r) => keys.map((k) => an.baseline.byId[r.id].es + r.variance[k]));
  const lo = Math.min(...all) - 20, hi = Math.max(...all, an.contractIdx) + 20;
  const W = 1000, rowH = 34, top = 8, labelW = 260;
  const X = (i: number) => { const p = labelW + ((i - lo) / (hi - lo)) * (W - labelW - 20); return ar ? W - p : p; };
  const H = top + rows.length * rowH + 6;
  return (
    <div>
      <LegendRow items={keys.map((k) => ({ label: label[k], color: SCHED_COLOR[k], dot: true }))} />
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" style={{ direction: 'ltr' }} role="img" aria-label={t('Key milestones')}>
        <line x1={X(an.contractIdx)} x2={X(an.contractIdx)} y1={0} y2={H} stroke={C.crit} strokeWidth={1.5} />
        <line x1={X(an.D)} x2={X(an.D)} y1={0} y2={H} stroke="#1d4ed8" strokeDasharray="4 3" />
        {rows.map((r, i) => {
          const y = top + i * rowH + rowH / 2;
          const a = an.data.activities.find((x) => x.id === r.id)!;
          const pts = keys.map((k) => ({ k, x: X(an.baseline.byId[r.id].es + r.variance[k]) }));
          const xs = pts.map((p) => p.x);
          return (
            <g key={r.id}>
              <line x1={ar ? W - 6 : 6} x2={ar ? 6 : W - 6} y1={y + rowH / 2} y2={y + rowH / 2} stroke={C.grid} />
              <text x={ar ? W - 6 : 6} y={y + 4} fontSize="12.5" fill="#1e293b" textAnchor={ar ? 'end' : 'start'}>{name(a).length > 34 ? name(a).slice(0, 33) + '…' : name(a)}</text>
              <line x1={Math.min(...xs)} x2={Math.max(...xs)} y1={y} y2={y} stroke="#cbd5e1" strokeWidth={2} />
              {pts.map((p) => (
                <circle key={p.k} cx={p.x} cy={y} r={6} fill={SCHED_COLOR[p.k]} stroke="#fff" strokeWidth={2}>
                  <title>{`${label[p.k]}: ${d(r.dates[p.k])}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------- discipline progress */
export function DisciplineChart({ rows }: { rows: DisciplineRow[] }) {
  const { t, disc, ar } = useT();
  const data = rows.map((r) => ({ name: disc(r.discipline), planned: +r.planned.toFixed(1), reported: +r.reported.toFixed(1), physical: +r.physical.toFixed(1) }));
  return (
    <div>
      <LegendRow items={[{ label: t('Planned'), color: C.base }, { label: t('Reported'), color: C.rep }, { label: t('Verified'), color: C.fc }]} />
      <div className="mt-2 h-[300px]" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 10, left: 10, bottom: 0 }} barCategoryGap={6} barGap={2}>
            <CartesianGrid stroke={C.grid} horizontal={false} />
            <XAxis type="number" domain={[0, 100]} reversed={ar} tickFormatter={(v) => `${v}%`} tick={{ fill: C.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" orientation={ar ? 'right' : 'left'} width={130} tick={{ fill: '#334155', fontSize: 11.5 }} axisLine={false} tickLine={false} />
            <Tooltip {...tip} formatter={(v: number, n: string) => [`${v}%`, n]} cursor={{ fill: '#f1f5f9' }} />
            <Bar dataKey="planned" name={t('Planned')} fill={C.base} radius={2} barSize={6} isAnimationActive={false} />
            <Bar dataKey="reported" name={t('Reported')} fill={C.rep} radius={2} barSize={6} isAnimationActive={false} />
            <Bar dataKey="physical" name={t('Verified')} fill={C.fc} radius={2} barSize={6} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
