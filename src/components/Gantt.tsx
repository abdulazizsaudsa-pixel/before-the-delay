'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Activity, ScheduleResult } from '@/types';
import type { Analysis } from '@/modules/simulation/analysis';
import { useApp } from '@/state/AppState';
import { AXIS, SERIES, STATUS } from '@/utils/colors';
import { fmtDate, fmtMonth } from '@/utils/format';
import { Legend } from './ui';

/**
 * Custom SVG Gantt chart (no third-party Gantt dependency — full control over
 * baseline/forecast overlay, float bars and data-date line).
 */
export function Gantt({ an, acts, sched, zoom }: { an: Analysis; acts: Activity[]; sched: ScheduleResult; zoom: number }) {
  const { openActivity } = useApp();
  const [hover, setHover] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const rowH = 26, head = 34, labelW = 300;
  const lo = 0;
  const hi = Math.max(an.baseline.projectFinish, sched.projectFinish, an.contractIdx) + 20;
  const pxPerDay = zoom; // px per working day
  const W = (hi - lo) * pxPerDay + 20;
  const H = head + acts.length * rowH + 6;
  const x = (i: number) => (i - lo) * pxPerDay;

  const ticks = useMemo(() => {
    const out: { i: number; label: string }[] = [];
    const start = new Date(an.cal.dateOf(lo));
    const step = zoom < 1.2 ? 6 : zoom < 2.5 ? 3 : 1;
    for (let y = start.getUTCFullYear(), m = 0; ; m += step) {
      const d = new Date(Date.UTC(y, m, 1));
      const iso = d.toISOString().slice(0, 10);
      const i = an.cal.indexOnOrAfter(iso);
      if (i > hi) break;
      if (iso >= an.cal.start) out.push({ i, label: fmtMonth(iso) });
    }
    return out;
  }, [an, hi, zoom]);

  // Open the chart scrolled to ~3 months before the data date (where decisions are made)
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = Math.max(0, (an.D - 65) * pxPerDay);
  }, [an.D, pxPerDay]);

  return (
    <div>
      <Legend items={[
        { label: 'Baseline', color: SERIES.baseline },
        { label: 'Forecast — critical', color: STATUS.bad },
        { label: 'Forecast — non-critical', color: '#22d3ee' },
        { label: 'Total float', color: '#475569', dashed: true },
        { label: 'Completed', color: '#64748b' },
      ]} />
      <div ref={scroller} className="mt-2 max-h-[70vh] overflow-auto rounded-lg border border-line">
        <div className="flex w-max">
        {/* Sticky activity label column */}
        <svg width={labelW} height={H} className="sticky left-0 z-10 block shrink-0 border-r border-line bg-ink-900" aria-hidden>
          <rect x={0} y={0} width={labelW} height={head} fill="#0d1729" />
          <text x={8} y={22} fill={AXIS.tick} fontSize="10.5">ACTIVITY</text>
          {acts.map((a, r) => {
            const y = head + r * rowH;
            return (
              <g key={a.id} onMouseEnter={() => setHover(a.id)} onMouseLeave={() => setHover(null)} onClick={() => openActivity(a.id)} className="cursor-pointer">
                <rect x={0} y={y} width={labelW} height={rowH} fill={hover === a.id ? '#111d33' : r % 2 ? '#0a1222' : '#0a1222'} />
                <text x={8} y={y + 17} fill={SERIES.reported} fontSize="11" fontFamily="monospace">{a.id}</text>
                <text x={62} y={y + 17} fill={AXIS.text} fontSize="11.5">{a.name.length > 38 ? a.name.slice(0, 37) + '…' : a.name}</text>
              </g>
            );
          })}
        </svg>
        <svg width={W} height={H} role="img" aria-label="Gantt chart" className="block">
          <rect x={0} y={0} width={W} height={head} fill="#0d1729" />
          {ticks.map((t) => (
            <g key={t.i + t.label}>
              <line x1={x(t.i)} x2={x(t.i)} y1={head - 8} y2={H} stroke={AXIS.grid} />
              <text x={x(t.i) + 3} y={20} fill={AXIS.tick} fontSize="10.5">{t.label}</text>
            </g>
          ))}
          {acts.map((a, r) => {
            const y = head + r * rowH;
            const s = sched.byId[a.id];
            const b = an.baseline.byId[a.id];
            const crit = s.critical && s.status !== 'Completed';
            const col = s.status === 'Completed' ? '#64748b' : crit ? STATUS.bad : '#22d3ee';
            const isHover = hover === a.id;
            return (
              <g key={a.id} onMouseEnter={() => setHover(a.id)} onMouseLeave={() => setHover(null)} onClick={() => openActivity(a.id)} className="cursor-pointer">
                <rect x={0} y={y} width={W} height={rowH} fill={isHover ? '#111d33' : r % 2 ? '#0a1222' : 'transparent'} />
                {/* baseline */}
                {a.type === 'task' ? (
                  <rect x={x(b.es)} y={y + 18} width={Math.max(2, (b.ef - b.es) * pxPerDay)} height={3} rx={1.5} fill={SERIES.baseline} opacity={0.9} />
                ) : (
                  <path d={`M ${x(b.es)} ${y + 15} l 4 4 l -4 4 l -4 -4 z`} fill={SERIES.baseline} />
                )}
                {/* forecast / actual */}
                {a.type === 'task' ? (
                  <>
                    <rect x={x(s.es)} y={y + 6} width={Math.max(3, (s.ef - s.es) * pxPerDay)} height={10} rx={3} fill={col} opacity={s.status === 'Completed' ? 0.6 : 0.85} />
                    {s.status === 'In Progress' && (
                      <rect x={x(s.es)} y={y + 6} width={Math.max(0, (an.D - s.es) * pxPerDay)} height={10} rx={3} fill="#0a1222" opacity={0.35} />
                    )}
                    {s.totalFloat !== null && s.totalFloat > 0 && (
                      <line x1={x(s.ef)} x2={x(s.ef + s.totalFloat)} y1={y + 11} y2={y + 11} stroke="#475569" strokeDasharray="3 2" strokeWidth={1.5} />
                    )}
                  </>
                ) : (
                  <path d={`M ${x(s.es)} ${y + 4} l 7 7 l -7 7 l -7 -7 z`} fill={col} stroke="#0a1222" strokeWidth={1.5} />
                )}
                {isHover && (
                  <g pointerEvents="none">
                    <rect x={Math.min(x(s.ef) + 12, W - 250)} y={y - 4} width={240} height={52} rx={6} fill="#0a1222" stroke="#213558" />
                    <text x={Math.min(x(s.ef) + 20, W - 242)} y={y + 11} fill="#e2e8f0" fontSize="11">{a.id} · {s.status}{s.totalFloat !== null ? ` · TF ${s.totalFloat} wd` : ''}</text>
                    <text x={Math.min(x(s.ef) + 20, W - 242)} y={y + 26} fill="#94a3b8" fontSize="10.5">Forecast {fmtDate(an.cal.dateOf(s.es))} → {fmtDate(an.cal.finishDateOf(s.ef, s.es))}</text>
                    <text x={Math.min(x(s.ef) + 20, W - 242)} y={y + 40} fill="#94a3b8" fontSize="10.5">Baseline {fmtDate(an.cal.dateOf(b.es))} → {fmtDate(an.cal.finishDateOf(b.ef, b.es))}</text>
                  </g>
                )}
              </g>
            );
          })}
          <line x1={x(an.D)} x2={x(an.D)} y1={head - 8} y2={H} stroke="#cbd5e1" strokeDasharray="4 3" opacity={0.7} />
          <text x={x(an.D) + 4} y={head - 2} fill="#cbd5e1" fontSize="10">Data date</text>
          <line x1={x(an.contractIdx)} x2={x(an.contractIdx)} y1={head - 8} y2={H} stroke={STATUS.bad} strokeDasharray="4 3" opacity={0.7} />
          <text x={x(an.contractIdx) + 4} y={head - 2} fill="#fda4af" fontSize="10">Contract</text>
        </svg>
        </div>
      </div>
    </div>
  );
}
