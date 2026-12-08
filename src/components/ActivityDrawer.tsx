'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { Network, X } from 'lucide-react';
import { useApp } from '@/state/AppState';
import { downstream, edgesOf } from '@/modules/dependencies/graph';
import { fmtRel } from '@/modules/simulation/engine';
import { cx, fmtDate } from '@/utils/format';
import { SERIES } from '@/utils/colors';
import { ActLink, Meter, SeverityBadge, StatusPill } from './ui';

export function ActivityDrawer() {
  const { selectedActivity: id, openActivity, analysis: an, risks, setFocusNode } = useApp();
  const info = useMemo(() => {
    if (!id || !an) return null;
    const a = an.data.activities.find((x) => x.id === id);
    if (!a) return null;
    const edges = edgesOf(an.data.activities);
    const succ = edges.filter((e) => e.from === id);
    const down = downstream(id, edges);
    const ms = an.data.activities.filter((x) => x.keyMilestone && down.has(x.id));
    return { a, succ, down, ms };
  }, [id, an]);

  if (!id || !an || !info) return null;
  const { a, succ, down, ms } = info;
  const cal = an.cal;
  const rows = [
    { k: 'Baseline', s: an.baseline.byId[id], c: SERIES.baseline },
    { k: 'Reported', s: an.reported.byId[id], c: SERIES.reported },
    { k: 'Scenario forecast', s: an.unmitigated.byId[id], c: SERIES.unmitigated },
    { k: 'Recovery', s: an.recovery.byId[id], c: SERIES.recovery },
  ];
  const rd = an.readiness[id];
  const procs = an.data.procurement.filter((p) => p.installActivities.includes(id) || p.supplyActivity === id);
  const ifs = an.data.interfaces.filter((i) => i.affectedActivities.includes(id));
  const scs = an.data.constraints.filter((c) => c.affectedActivities.includes(id));
  const adj = [...an.unmitigatedAdjustments, ...an.flags].filter((x) => x.activityId === id);
  const myRisks = risks.filter((r) => r.activityId === id || r.sources.includes(id));
  const status = an.reported.byId[id].status;

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end" role="dialog" aria-label={`Activity ${id}`}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[1px]" onClick={() => openActivity(null)} />
      <aside className="fade-in relative flex h-full w-full max-w-[560px] flex-col border-l border-line bg-ink-950 shadow-2xl">
        <header className="border-b border-line px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="num text-[13px] text-cyan-300">{a.id}</span>
                <StatusPill tone={status === 'Completed' ? 'good' : status === 'In Progress' ? 'info' : 'neutral'}>{status}</StatusPill>
                {an.unmitigated.byId[id].critical && <StatusPill tone="bad">Critical</StatusPill>}
              </div>
              <h3 className="mt-1 text-[16px] font-semibold text-white">{a.name}</h3>
              <div className="mt-1 text-[12px] text-slate-400">{a.phase} · {a.discipline} · WBS {a.wbs}{a.location ? ` · ${a.location}` : ''}</div>
            </div>
            <button className="btn px-2" onClick={() => openActivity(null)} aria-label="Close"><X size={14} /></button>
          </div>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-[12.5px]">
          {/* Dates */}
          <section>
            <div className="h-eyebrow mb-2">Dates by schedule</div>
            <table className="tbl">
              <thead><tr><th>Schedule</th><th>Start</th><th>Finish</th><th>Dur</th><th>TF</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.k}>
                    <td><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: r.c }} />{r.k}</td>
                    <td className="num">{fmtDate(cal.dateOf(r.s.es))}</td>
                    <td className="num">{fmtDate(cal.finishDateOf(r.s.ef, r.s.es))}</td>
                    <td className="num">{r.s.duration}</td>
                    <td className={cx('num', r.s.totalFloat !== null && r.s.totalFloat <= 0 && 'text-rose-300')}>{r.s.totalFloat ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1.5 text-[11px] text-slate-500">Actual: {a.actualStart ? `started ${fmtDate(a.actualStart)}` : 'not started'}{a.actualFinish ? `, finished ${fmtDate(a.actualFinish)}` : ''}. Durations in working days; finish shown as last working day.</p>
          </section>

          {/* Progress */}
          {a.type === 'task' && (
            <section className="grid grid-cols-2 gap-3">
              <div><div className="flex justify-between text-slate-400"><span>Reported</span><span className="num text-slate-200">{a.reportedPct}%</span></div><Meter value={a.reportedPct} color={SERIES.reported} /></div>
              <div><div className="flex justify-between text-slate-400"><span>Physical (verified)</span><span className="num text-slate-200">{a.physicalPct}%</span></div><Meter value={a.physicalPct} color={SERIES.physical} /></div>
            </section>
          )}

          {/* Readiness */}
          {rd && (
            <section>
              <div className="mb-2 flex items-center justify-between"><div className="h-eyebrow">Execution readiness</div><span className="num text-[13px] font-semibold text-white">{rd.score}%</span></div>
              {rd.conditions.length === 0 ? <p className="text-slate-500">No prerequisites — ready.</p> : (
                <ul className="space-y-1.5">
                  {rd.conditions.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 rounded-md bg-ink-900 px-2.5 py-1.5">
                      <StatusPill tone={c.state === 'met' ? 'good' : c.state === 'partial' ? 'warn' : 'bad'}>{c.state}</StatusPill>
                      <div><div className="text-slate-200"><span className="text-slate-500">{c.family} · </span>{c.label}</div><div className="text-[11.5px] text-slate-500">{c.evidence}</div></div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Logic */}
          <section className="grid grid-cols-2 gap-4">
            <div>
              <div className="h-eyebrow mb-1.5">Predecessors</div>
              {a.predecessors.length === 0 ? <p className="text-slate-500">None (start)</p> : a.predecessors.map((r) => (
                <div key={r.pred} className="flex items-center gap-1.5 py-0.5"><ActLink id={r.pred} /><span className="num text-slate-400">{fmtRel(r).split(' ')[1]}</span>{r.nature === 'preferential' && <span className="text-[10.5px] text-amber-300/80">pref.</span>}</div>
              ))}
            </div>
            <div>
              <div className="h-eyebrow mb-1.5">Successors</div>
              {succ.length === 0 ? <p className="text-slate-500">None (finish)</p> : succ.map((e) => (
                <div key={e.to} className="flex items-center gap-1.5 py-0.5"><ActLink id={e.to} /><span className="num text-slate-400">{e.rel.type}{e.rel.lag ? `${e.rel.lag > 0 ? '+' : ''}${e.rel.lag}` : ''}</span></div>
              ))}
            </div>
          </section>

          {/* Constraints */}
          {(procs.length || ifs.length || scs.length) ? (
            <section>
              <div className="h-eyebrow mb-1.5">Associated constraints</div>
              <ul className="space-y-1.5">
                {procs.map((p) => <li key={p.id} className="rounded-md bg-ink-900 px-2.5 py-1.5"><span className="num text-cyan-300">{p.id}</span> {p.package} — <span className="text-slate-400">{p.acceptance}; {p.actualDelivery ? `delivered ${fmtDate(p.actualDelivery)}` : `forecast ${fmtDate(p.forecastDelivery)}`}</span></li>)}
                {ifs.map((i) => <li key={i.id} className="rounded-md bg-ink-900 px-2.5 py-1.5"><span className="num text-cyan-300">{i.id}</span> {i.description} — <span className="text-slate-400">{i.status}, forecast {fmtDate(i.forecastResolution)}</span></li>)}
                {scs.map((c) => <li key={c.id} className="rounded-md bg-ink-900 px-2.5 py-1.5"><span className="num text-cyan-300">{c.id}</span> {c.description} — <span className="text-slate-400">{c.status}, release {fmtDate(c.forecastRelease)}</span></li>)}
              </ul>
            </section>
          ) : null}

          {/* Engine adjustments */}
          {adj.length > 0 && (
            <section>
              <div className="h-eyebrow mb-1.5">Forecast engine adjustments (audit trail)</div>
              <ul className="space-y-1 text-[12px] text-slate-300">{adj.map((x, i) => <li key={i}>• <span className="text-slate-500">{x.kind}:</span> {x.detail}</li>)}</ul>
            </section>
          )}

          {/* Downstream */}
          <section>
            <div className="h-eyebrow mb-1.5">Downstream impact</div>
            <p className="text-slate-300">{down.size} downstream activities{ms.length ? '; key milestones reached:' : '.'}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">{ms.map((m) => <span key={m.id} className="chip text-slate-200 ring-line"><ActLink id={m.id} /> {fmtDate(cal.dateOf(an.unmitigated.byId[m.id].es))}</span>)}</div>
            <Link href="/dependencies/" onClick={() => { setFocusNode(id); openActivity(null); }} className="btn mt-3"><Network size={13} /> Trace in dependency network</Link>
          </section>

          {myRisks.length > 0 && (
            <section>
              <div className="h-eyebrow mb-1.5">Linked risks</div>
              <ul className="space-y-1.5">{myRisks.slice(0, 6).map((r) => <li key={r.id} className="flex items-start gap-2"><SeverityBadge s={r.severity} /><span className="text-slate-300"><span className="num text-slate-500">{r.id}</span> {r.description}</span></li>)}</ul>
            </section>
          )}
          {a.notes && <p className="rounded-md border border-line px-3 py-2 text-slate-400">Note: {a.notes}</p>}
        </div>
      </aside>
    </div>
  );
}
