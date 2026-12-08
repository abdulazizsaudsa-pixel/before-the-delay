'use client';

import { useMemo, useState } from 'react';
import { Search, ZoomIn, ZoomOut } from 'lucide-react';
import { useAnalysis, useApp } from '@/state/AppState';
import { Card, Empty, PageHeader, StatusPill } from '@/components/ui';
import { Gantt } from '@/components/Gantt';
import { edgesOf } from '@/modules/dependencies/graph';
import { cx, fmtDate } from '@/utils/format';
import type { Discipline, Phase } from '@/types';

type Which = 'reported' | 'unmitigated' | 'recovery';
const LABEL: Record<Which, string> = { reported: 'Reported programme', unmitigated: 'Constraint-aware forecast (scenario)', recovery: 'Recovery scenario' };

export default function SchedulePage() {
  const an = useAnalysis();
  const { openActivity } = useApp();
  const [view, setView] = useState<'gantt' | 'table'>('gantt');
  const [which, setWhich] = useState<Which>('unmitigated');
  const [disc, setDisc] = useState<'All' | Discipline>('All');
  const [phase, setPhase] = useState<'All' | Phase>('All');
  const [status, setStatus] = useState<'All' | 'Not Started' | 'In Progress' | 'Completed'>('All');
  const [crit, setCrit] = useState<'All' | 'Critical' | 'Near-critical' | 'Non-critical'>('All');
  const [q, setQ] = useState('');
  const [zoom, setZoom] = useState(1.6);
  const sched = an[which];
  const acts = an.data.activities;
  const succMap = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const e of edgesOf(acts)) (m[e.from] ??= []).push(e.to);
    return m;
  }, [acts]);
  const disciplines = [...new Set(acts.map((a) => a.discipline))];
  const phases = [...new Set(acts.map((a) => a.phase))];

  const rows = acts.filter((a) => {
    const s = sched.byId[a.id];
    if (disc !== 'All' && a.discipline !== disc) return false;
    if (phase !== 'All' && a.phase !== phase) return false;
    if (status !== 'All' && s.status !== status) return false;
    if (crit !== 'All') {
      const tf = s.totalFloat;
      const c = tf !== null && s.critical;
      const near = tf !== null && !c && tf <= an.data.meta.nearCriticalThreshold;
      if (crit === 'Critical' && !c) return false;
      if (crit === 'Near-critical' && !near) return false;
      if (crit === 'Non-critical' && (c || near || tf === null)) return false;
    }
    if (q && !`${a.id} ${a.name} ${a.wbs}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const reset = () => { setDisc('All'); setPhase('All'); setStatus('All'); setCrit('All'); setQ(''); };
  const sel = 'input text-[12.5px]';

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="02 · Schedule Intelligence" title="Integrated schedule"
        subtitle={<>{acts.length} activities across 14 phases, calculated by the CPM engine on the {an.cal.def.name} calendar. Completed work is fixed at actual dates; remaining work is scheduled from the data date with retained logic. Select any activity for its dependencies, readiness and downstream impact.</>} />

      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <div className="flex rounded-lg border border-line p-0.5">
            {(['gantt', 'table'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={cx('rounded-md px-3 py-1 text-[12.5px] capitalize', view === v ? 'bg-teal-500/15 text-teal-100' : 'text-slate-400')}>{v}</button>
            ))}
          </div>
          <select aria-label="Schedule" className={sel} value={which} onChange={(e) => setWhich(e.target.value as Which)}>
            {(Object.keys(LABEL) as Which[]).map((k) => <option key={k} value={k}>{LABEL[k]}</option>)}
          </select>
          <select aria-label="Discipline" className={sel} value={disc} onChange={(e) => setDisc(e.target.value as Discipline)}>
            <option value="All">All disciplines</option>{disciplines.map((d) => <option key={d}>{d}</option>)}
          </select>
          <select aria-label="Phase" className={sel} value={phase} onChange={(e) => setPhase(e.target.value as Phase)}>
            <option value="All">All phases</option>{phases.map((d) => <option key={d}>{d}</option>)}
          </select>
          <select aria-label="Status" className={sel} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            {['All', 'Not Started', 'In Progress', 'Completed'].map((d) => <option key={d} value={d}>{d === 'All' ? 'All statuses' : d}</option>)}
          </select>
          <select aria-label="Criticality" className={sel} value={crit} onChange={(e) => setCrit(e.target.value as typeof crit)}>
            {['All', 'Critical', 'Near-critical', 'Non-critical'].map((d) => <option key={d} value={d}>{d === 'All' ? 'All criticality' : d}</option>)}
          </select>
          <label className="relative">
            <Search size={13} className="absolute left-2 top-2 text-slate-500" />
            <input aria-label="Search activities" className={cx(sel, 'w-44 pl-7')} placeholder="Search ID / name" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button className="btn" onClick={reset}>Reset</button>
          {view === 'gantt' && (
            <div className="ml-auto flex gap-1">
              <button className="btn px-2" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, z / 1.4))}><ZoomOut size={14} /></button>
              <button className="btn px-2" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(6, z * 1.4))}><ZoomIn size={14} /></button>
            </div>
          )}
        </div>
        <div className="p-3 md:p-4">
          <div className="mb-2 text-[12px] text-slate-400">{rows.length} of {acts.length} activities · project finish {fmtDate(an.cal.dateOf(sched.projectFinish))} ({LABEL[which]})</div>
          {rows.length === 0 ? (
            <Empty title="No activities match these filters">Adjust or reset the filters above.</Empty>
          ) : view === 'gantt' ? (
            <Gantt an={an} acts={rows} sched={sched} zoom={zoom} />
          ) : (
            <div className="max-h-[70vh] overflow-auto rounded-lg border border-line">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>ID</th><th>Description</th><th>WBS</th><th>Discipline</th><th className="text-right">OD</th><th className="text-right">RD</th>
                    <th>Planned start</th><th>Planned finish</th><th>Actual start</th><th>Actual finish</th>
                    <th>Forecast start</th><th>Forecast finish</th><th className="text-right">% rep</th><th className="text-right">% phys</th>
                    <th>Predecessors</th><th>Successors</th><th className="text-right">TF</th><th>Critical</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => {
                    const s = sched.byId[a.id], b = an.baseline.byId[a.id];
                    return (
                      <tr key={a.id} className="cursor-pointer" onClick={() => openActivity(a.id)}>
                        <td className="num text-cyan-300">{a.id}</td>
                        <td className="min-w-[260px]">{a.name}</td>
                        <td className="num whitespace-nowrap text-slate-400">{a.wbs}</td>
                        <td className="whitespace-nowrap">{a.discipline}</td>
                        <td className="num text-right">{a.originalDuration}</td>
                        <td className="num text-right">{s.status === 'Completed' ? 0 : s.duration}</td>
                        <td className="num whitespace-nowrap">{fmtDate(an.cal.dateOf(b.es))}</td>
                        <td className="num whitespace-nowrap">{fmtDate(an.cal.finishDateOf(b.ef, b.es))}</td>
                        <td className="num whitespace-nowrap">{fmtDate(a.actualStart)}</td>
                        <td className="num whitespace-nowrap">{fmtDate(a.actualFinish)}</td>
                        <td className="num whitespace-nowrap">{s.status === 'Not Started' ? fmtDate(an.cal.dateOf(s.es)) : '—'}</td>
                        <td className="num whitespace-nowrap">{s.status === 'Completed' ? '—' : fmtDate(an.cal.finishDateOf(s.ef, s.es))}</td>
                        <td className="num text-right">{a.reportedPct}</td>
                        <td className={cx('num text-right', a.reportedPct - a.physicalPct >= 8 && 'text-amber-200')}>{a.physicalPct}</td>
                        <td className="num whitespace-nowrap text-[11.5px] text-slate-400">{a.predecessors.map((r) => `${r.pred}${r.type !== 'FS' ? ' ' + r.type : ''}${r.lag ? (r.lag > 0 ? '+' : '') + r.lag : ''}`).join(', ') || '—'}</td>
                        <td className="num whitespace-nowrap text-[11.5px] text-slate-400">{(succMap[a.id] ?? []).join(', ') || '—'}</td>
                        <td className={cx('num text-right', s.totalFloat !== null && s.totalFloat <= 0 && 'text-rose-300')}>{s.totalFloat ?? '—'}</td>
                        <td>{s.status === 'Completed' ? <span className="text-slate-500">—</span> : s.critical ? <StatusPill tone="bad">Yes</StatusPill> : s.totalFloat! <= an.data.meta.nearCriticalThreshold ? <StatusPill tone="warn">Near</StatusPill> : <span className="text-slate-500">No</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-[11px] text-slate-500">OD = original duration, RD = remaining duration used in the selected schedule (working days). Planned = baseline (immutable). Forecast = selected schedule. TF = total float (LF − EF). Near-critical ≤ {an.data.meta.nearCriticalThreshold} wd.</p>
        </div>
      </Card>
    </div>
  );
}
