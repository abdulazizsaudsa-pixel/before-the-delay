'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Activity, ScheduleResult } from '@/types';
import type { Analysis } from '@/modules/simulation/analysis';
import { useApp } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { C } from '@/utils/colors';

/**
 * Gantt chart drawn on the engine's own working-day axis (custom SVG, so it can overlay
 * baseline, forecast, float, the data date and the contract date exactly). In Arabic the
 * time axis runs right-to-left.
 */
export function Gantt({ an, acts, sched, zoom }: { an: Analysis; acts: Activity[]; sched: ScheduleResult; zoom: number }) {
  const { openActivity } = useApp();
  const { t, m, d, name, ar, wd } = useT();
  const [hover, setHover] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const rowH = 26, head = 30, labelW = 290;
  const hi = Math.max(an.baseline.projectFinish, sched.projectFinish, an.contractIdx) + 20;
  const W = hi * zoom + 20;
  const H = head + acts.length * rowH + 4;
  const X = (i: number) => (ar ? W - i * zoom : i * zoom);
  const span = (a: number, b: number) => ({ x: Math.min(X(a), X(b)), w: Math.abs(X(b) - X(a)) });

  const ticks = useMemo(() => {
    const out: { i: number; label: string }[] = [];
    const start = new Date(an.cal.dateOf(0));
    const step = zoom < 1.2 ? 6 : zoom < 2.5 ? 3 : 1;
    for (let mo = 0; ; mo += step) {
      const iso = new Date(Date.UTC(start.getUTCFullYear(), mo, 1)).toISOString().slice(0, 10);
      const i = an.cal.indexOnOrAfter(iso);
      if (i > hi) break;
      if (iso >= an.cal.dateOf(0)) out.push({ i, label: m(iso) });
    }
    return out;
  }, [an, hi, zoom, m]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = (ar ? -1 : 1) * Math.max(0, (an.D - 65) * zoom);
  }, [an.D, zoom, ar]);

  const anchor = ar ? 'end' : 'start';
  const pad = ar ? -4 : 4;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-600">
        <Key color={C.base} label={t('Baseline')} thin />
        <Key color={C.crit} label={`${t('Forecast')} — ${t('Critical')}`} />
        <Key color={C.fc} label={`${t('Forecast')} — ${t('Non-critical')}`} />
        <Key color="#cbd5e1" label={t('Completed')} />
        <span className="inline-flex items-center gap-1.5"><svg width="22" height="6"><line x1="0" x2="22" y1="3" y2="3" stroke="#64748b" strokeDasharray="3 2" strokeWidth="1.5" /></svg>{t('Total float')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-blue-700" />{t('Data date')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-red-600" />{t('Contract completion')}</span>
      </div>
      <div ref={scroller} className="mt-2 max-h-[68vh] overflow-auto rounded-md border border-line" data-testid="gantt">
        <div className="flex w-max">
          <svg width={labelW} height={H} className="sticky start-0 z-10 block shrink-0 border-e border-line bg-white" aria-hidden>
            <rect x={0} y={0} width={labelW} height={head} fill="#f8fafc" />
            <text x={ar ? labelW - 8 : 8} y={19} fill="#475569" fontSize="11" fontWeight={600} textAnchor={anchor}>{t('Activity')}</text>
            {acts.map((a, r) => {
              const y = head + r * rowH;
              const nm = name(a);
              return (
                <g key={a.id} onMouseEnter={() => setHover(a.id)} onMouseLeave={() => setHover(null)} onClick={() => openActivity(a.id)} className="cursor-pointer">
                  <rect x={0} y={y} width={labelW} height={rowH} fill={hover === a.id ? '#eff6ff' : r % 2 ? '#fafbfc' : '#fff'} />
                  <text x={ar ? labelW - 8 : 8} y={y + 17} fill="#1d4ed8" fontSize="11" fontFamily="var(--font-mono), monospace" textAnchor={anchor} direction="ltr">{a.id}</text>
                  <text x={ar ? labelW - 66 : 62} y={y + 17} fill="#1e293b" fontSize="11.5" textAnchor={anchor}>{nm.length > 36 ? nm.slice(0, 35) + '…' : nm}</text>
                </g>
              );
            })}
          </svg>
          <svg width={W} height={H} role="img" aria-label={t('Gantt')} className="block">
            <rect x={0} y={0} width={W} height={head} fill="#f8fafc" />
            {ticks.map((k) => (
              <g key={k.i + k.label}>
                <line x1={X(k.i)} x2={X(k.i)} y1={head - 6} y2={H} stroke="#eef1f5" />
                <text x={X(k.i) + pad} y={19} fill="#64748b" fontSize="10.5" textAnchor={anchor}>{k.label}</text>
              </g>
            ))}
            {acts.map((a, r) => {
              const y = head + r * rowH;
              const s = sched.byId[a.id];
              const b = an.baseline.byId[a.id];
              const done = s.status === 'Completed';
              const crit = s.critical && !done;
              const col = done ? '#cbd5e1' : crit ? C.crit : C.fc;
              const bs = span(b.es, b.ef);
              const fs = span(s.es, s.ef);
              const tip = `${a.id} ${name(a)}\n${t('Baseline')}: ${d(an.cal.dateOf(b.es))} → ${d(an.cal.finishDateOf(b.ef, b.es))}\n${t('Forecast')}: ${d(an.cal.dateOf(s.es))} → ${d(an.cal.finishDateOf(s.ef, s.es))}${s.totalFloat !== null ? `\n${t('Total float')}: ${wd(s.totalFloat)}` : ''}`;
              return (
                <g key={a.id} onMouseEnter={() => setHover(a.id)} onMouseLeave={() => setHover(null)} onClick={() => openActivity(a.id)} className="cursor-pointer">
                  <title>{tip}</title>
                  <rect x={0} y={y} width={W} height={rowH} fill={hover === a.id ? '#eff6ff' : r % 2 ? '#fafbfc' : 'transparent'} />
                  {a.type === 'task'
                    ? <rect x={bs.x} y={y + 18} width={Math.max(2, bs.w)} height={3} rx={1.5} fill={C.base} />
                    : <path d={`M ${X(b.es)} ${y + 15} l 4 4 l -4 4 l -4 -4 z`} fill={C.base} />}
                  {a.type === 'task' ? (
                    <>
                      <rect x={fs.x} y={y + 5} width={Math.max(3, fs.w)} height={11} rx={2} fill={col} />
                      {s.status === 'In Progress' && <rect {...(() => { const p = span(s.es, an.D); return { x: p.x, width: Math.max(0, p.w) }; })()} y={y + 5} height={11} rx={2} fill="#fff" opacity={0.45} />}
                      {s.totalFloat !== null && s.totalFloat > 0 && (() => { const f = span(s.ef, s.ef + s.totalFloat); return <line x1={f.x} x2={f.x + f.w} y1={y + 10.5} y2={y + 10.5} stroke="#64748b" strokeDasharray="3 2" strokeWidth={1.5} />; })()}
                    </>
                  ) : (
                    <path d={`M ${X(s.es)} ${y + 4} l 6 6 l -6 6 l -6 -6 z`} fill={done ? '#cbd5e1' : crit ? C.crit : C.fc} stroke="#fff" strokeWidth={1.5} />
                  )}
                </g>
              );
            })}
            <line x1={X(an.D)} x2={X(an.D)} y1={head - 6} y2={H} stroke="#1d4ed8" strokeWidth={1.5} strokeDasharray="4 3" />
            <line x1={X(an.contractIdx)} x2={X(an.contractIdx)} y1={head - 6} y2={H} stroke={C.crit} strokeWidth={1.5} />
          </svg>
        </div>
      </div>
    </div>
  );
}

function Key({ color, label, thin }: { color: string; label: string; thin?: boolean }) {
  return <span className="inline-flex items-center gap-1.5"><span className="inline-block w-5 rounded-sm" style={{ background: color, height: thin ? 3 : 9 }} />{label}</span>;
}
