'use client';

import { useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import type { Analysis } from '@/modules/simulation/analysis';
import { sCurve } from '@/modules/scheduling/progress';
import type { DisciplineRow } from '@/modules/reporting/report';
import { AXIS, SERIES } from '@/utils/colors';
import { fmtDate, fmtMonth } from '@/utils/format';
import { Legend } from './ui';
import { useApp } from '@/state/AppState';

const tooltipStyle = {
  contentStyle: { background: '#0a1222', border: '1px solid #213558', borderRadius: 10, fontSize: 12, color: '#e2e8f0' },
  labelStyle: { color: '#94a3b8', marginBottom: 4 },
  itemStyle: { padding: 0 },
};

/* ------------------------------------------------------------------ S-curve */
export function SCurveChart({ an, which = 'forecast' }: { an: Analysis; which?: 'forecast' | 'unmitigated' | 'recovery' }) {
  const data = useMemo(() => sCurve(an.data.activities, an.baseline, an[which], an.cal, an.data.meta.dataDate), [an, which]);
  return (
    <div>
      <Legend items={[
        { label: 'Planned (baseline)', color: SERIES.planned },
        { label: 'Reported', color: SERIES.reported },
        { label: 'Physical (verified)', color: SERIES.physical },
        { label: 'Forecast (constraint-aware)', color: SERIES.forecast, dashed: true },
      ]} />
      <div className="mt-3 h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={AXIS.grid} vertical={false} />
            <XAxis dataKey="date" tickFormatter={fmtMonth} tick={{ fill: AXIS.tick, fontSize: 11 }} axisLine={{ stroke: AXIS.grid }} tickLine={false} minTickGap={36} />
            <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: AXIS.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => fmtDate(String(l))} formatter={(v: number, n: string) => [`${v.toFixed(1)}%`, n]} />
            <ReferenceLine x={an.data.meta.dataDate} stroke="#64748b" strokeDasharray="3 3" label={{ value: 'Data date', fill: '#94a3b8', fontSize: 10, position: 'insideTopLeft' }} />
            <Line type="monotone" dataKey="planned" name="Planned" stroke={SERIES.planned} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="reported" name="Reported" stroke={SERIES.reported} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="physical" name="Physical" stroke={SERIES.physical} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="forecast" name="Forecast" stroke={SERIES.forecast} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Weighted by activity budget. History reconstructed linearly between actual dates; forecast spreads remaining verified work over the constraint-aware forecast dates.</p>
    </div>
  );
}

/* --------------------------------------------- Progress vs readiness bars */
export function ProgressReadiness({ an }: { an: Analysis }) {
  const m = an.metrics;
  const rows = [
    { k: 'Planned progress', v: m.planned, c: SERIES.planned, note: 'Baseline earned value at data date' },
    { k: 'Reported progress', v: m.reported, c: SERIES.reported, note: 'Contractor monthly report' },
    { k: 'Physical progress', v: m.physical, c: SERIES.physical, note: 'Verified, measured quantities' },
    { k: 'Execution readiness', v: m.eri, c: '#e2e8f0', note: `Open work fronts due ≤ ${an.data.meta.lookAheadDays} wd with prerequisites in place` },
  ];
  return (
    <div className="space-y-3.5">
      {rows.map((r) => (
        <div key={r.k}>
          <div className="flex items-baseline justify-between text-[12.5px]">
            <span className="text-slate-300">{r.k}</span>
            <span className="num text-[15px] font-semibold text-white">{r.v.toFixed(1)}%</span>
          </div>
          <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-ink-700">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${r.v}%`, background: r.c }} />
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{r.note}</div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------- Milestone timeline */
export function MilestoneTimeline({ an, showRecovery = true }: { an: Analysis; showRecovery?: boolean }) {
  const { openActivity } = useApp();
  const [hover, setHover] = useState<string | null>(null);
  const rows = an.milestones.filter((m) => m.id !== 'M1000');
  const idx = (iso: string) => an.cal.indexOnOrAfter(iso);
  const all = rows.flatMap((r) => [r.baseline, r.reported, r.unmitigated, r.recovery].map(idx));
  const lo = Math.min(an.D, ...all) - 10;
  const hi = Math.max(an.contractIdx, ...all) + 15;
  const W = 1000, rowH = 46, top = 26, left = 230, right = 20;
  const x = (i: number) => left + ((i - lo) / (hi - lo)) * (W - left - right);
  const H = top + rows.length * rowH + 10;
  const ticks: number[] = [];
  for (let d = new Date(an.cal.dateOf(lo)); d <= new Date(an.cal.dateOf(hi)); d.setUTCMonth(d.getUTCMonth() + 3)) {
    ticks.push(idx(new Date(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1)).toISOString().slice(0, 10)));
  }
  const series = [
    { k: 'baseline' as const, c: SERIES.baseline, l: 'Baseline' },
    { k: 'reported' as const, c: SERIES.reported, l: 'Reported' },
    { k: 'unmitigated' as const, c: SERIES.unmitigated, l: 'Scenario forecast' },
    ...(showRecovery ? [{ k: 'recovery' as const, c: SERIES.recovery, l: 'Recovery' }] : []),
  ];
  return (
    <div>
      <Legend items={series.map((s) => ({ label: s.l, color: s.c }))} />
      <div className="mt-2 w-full overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[640px]" role="img" aria-label="Milestone forecast timeline">
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={x(t)} x2={x(t)} y1={top - 6} y2={H - 6} stroke={AXIS.grid} />
              <text x={x(t)} y={14} fill={AXIS.tick} fontSize="10.5" textAnchor="middle">{fmtMonth(an.cal.dateOf(t))}</text>
            </g>
          ))}
          <line x1={x(an.D)} x2={x(an.D)} y1={top - 6} y2={H - 6} stroke="#64748b" strokeDasharray="3 3" />
          <line x1={x(an.contractIdx)} x2={x(an.contractIdx)} y1={top - 6} y2={H - 6} stroke="#fb7185" strokeDasharray="4 3" />
          <text x={x(an.contractIdx) + 4} y={top + 2} fill="#fda4af" fontSize="10">Contract</text>
          {rows.map((r, i) => {
            const y = top + i * rowH + rowH / 2;
            const xs = series.map((s) => ({ ...s, i: idx(r[s.k]) }));
            const minX = Math.min(...xs.map((p) => x(p.i))), maxX = Math.max(...xs.map((p) => x(p.i)));
            return (
              <g key={r.id} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)} onClick={() => openActivity(r.id)} className="cursor-pointer">
                <rect x={0} y={y - rowH / 2} width={W} height={rowH} fill={hover === r.id ? '#111d33' : 'transparent'} />
                <text x={8} y={y - 3} fill={AXIS.text} fontSize="12">{r.name.length > 34 ? r.name.slice(0, 33) + '…' : r.name}</text>
                <text x={8} y={y + 12} fill={AXIS.tick} fontSize="10.5" fontFamily="monospace">{r.id} · {r.varUnmitigated > 0 ? '+' : ''}{r.varUnmitigated} wd vs baseline</text>
                <line x1={minX} x2={maxX} y1={y} y2={y} stroke="#334155" strokeWidth={2} />
                {xs.map((p) => (
                  <path key={p.k} d={`M ${x(p.i)} ${y - 7} L ${x(p.i) + 7} ${y} L ${x(p.i)} ${y + 7} L ${x(p.i) - 7} ${y} Z`} fill={p.c} stroke="#0a1222" strokeWidth={2} />
                ))}
                {hover === r.id && (
                  <g>
                    <rect x={Math.min(maxX + 12, W - 210)} y={y - 34} width={200} height={68} rx={8} fill="#0a1222" stroke="#213558" />
                    {xs.map((p, k) => (
                      <text key={p.k} x={Math.min(maxX + 22, W - 200)} y={y - 18 + k * 15} fill="#e2e8f0" fontSize="11"><tspan fill={p.c}>◆</tspan> {p.l}: {fmtDate(r[p.k])}</text>
                    ))}
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* ------------------------------------------------- Discipline breakdown */
export function DisciplineChart({ rows }: { rows: DisciplineRow[] }) {
  const data = rows.map((r) => ({ name: r.discipline, Planned: +r.planned.toFixed(1), Reported: +r.reported.toFixed(1), Physical: +r.physical.toFixed(1) }));
  return (
    <div>
      <Legend items={[{ label: 'Planned', color: SERIES.planned }, { label: 'Reported', color: SERIES.reported }, { label: 'Physical', color: SERIES.physical }]} />
      <div className="mt-2 h-[340px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid stroke={AXIS.grid} horizontal={false} />
            <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: AXIS.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" width={150} tick={{ fill: AXIS.text, fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ fill: 'rgba(148,163,184,0.06)' }} formatter={(v: number, n: string) => [`${v}%`, n]} />
            <Bar dataKey="Planned" fill={SERIES.planned} radius={[0, 3, 3, 0]} isAnimationActive={false} />
            <Bar dataKey="Reported" fill={SERIES.reported} radius={[0, 3, 3, 0]} isAnimationActive={false} />
            <Bar dataKey="Physical" fill={SERIES.physical} radius={[0, 3, 3, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
