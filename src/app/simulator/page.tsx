'use client';

import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RotateCcw } from 'lucide-react';
import { useAnalysis, useApp } from '@/state/AppState';
import { Card, LinkedText, PageHeader, StatusPill } from '@/components/ui';
import { MilestoneTimeline } from '@/components/charts';
import { cx, fmtDate, signed } from '@/utils/format';
import { AXIS, SERIES } from '@/utils/colors';
import type { ScenarioInputs } from '@/modules/simulation/engine';

function Slider({ label, value, min, max, step = 1, unit, onChange, children }: { label: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (v: number) => void; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-ink-850 p-3">
      <div className="flex items-center justify-between text-[12.5px]"><span className="font-medium text-slate-200">{label}</span><span className="num text-cyan-200">{value}{unit}</span></div>
      {children && <div className="mt-2">{children}</div>}
      <input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="mt-2 w-full accent-teal-400" />
    </div>
  );
}

export default function SimulatorPage() {
  const an = useAnalysis();
  const { inputs, setInputs, resetInputs } = useApp();
  const [showAudit, setShowAudit] = useState(false);
  const acts = an.data.activities;
  const set = (f: (p: ScenarioInputs) => ScenarioInputs) => setInputs(f);
  const handovers = acts.filter((a) => /handover to Systems/i.test(a.name) && !a.actualFinish);
  const approvalTargets = [
    ...an.data.constraints.filter((c) => c.kind === 'Engineering Approval' && c.status !== 'Resolved').map((c) => ({ id: c.id, l: `${c.id} — ${c.description.slice(0, 48)}` })),
    ...an.data.interfaces.filter((i) => i.status !== 'Closed' && i.status !== 'Agreed').map((i) => ({ id: i.id, l: `${i.id} — ${i.description.slice(0, 48)}` })),
    ...acts.filter((a) => a.phase === 'Engineering and Design' && !a.actualFinish).map((a) => ({ id: a.id, l: `${a.id} — ${a.name.slice(0, 48)}` })),
  ];
  const packages = an.data.procurement.filter((p) => p.acceptance !== 'Accepted');

  const fin = (k: 'baseline' | 'reported' | 'unmitigated' | 'recovery') => an[k].projectFinish;
  const chart = [
    { k: 'Baseline', v: 0, c: SERIES.baseline },
    { k: 'Reported', v: fin('reported') - fin('baseline'), c: SERIES.reported },
    { k: 'Unmitigated', v: fin('unmitigated') - fin('baseline'), c: SERIES.unmitigated },
    { k: 'Recovery', v: fin('recovery') - fin('baseline'), c: SERIES.recovery },
  ];

  const changed = useMemo(() => acts.filter((a) => !a.actualFinish).map((a) => {
    const f = an.forecast.byId[a.id], u = an.unmitigated.byId[a.id], r = an.recovery.byId[a.id];
    return { a, f, u, r, du: u.ef - f.ef, dr: r.ef - u.ef };
  }).filter((x) => x.du !== 0 || x.dr !== 0).sort((x, y) => Math.abs(y.du) + Math.abs(y.dr) - (Math.abs(x.du) + Math.abs(x.dr))), [acts, an]);

  const scLevers = an.unmitigatedAdjustments.filter((x) => x.kind === 'Scenario delay' || x.kind === 'Resource availability' || x.source.includes('scenario'));
  const anyLever = inputs.handoverDelay.days || inputs.approvalDelay.days || inputs.procurementDelay.days || inputs.resourceAvailability !== 100;

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="05 · Future Impact Simulator" title="What happens next if…"
        subtitle="Change a condition and the engine re-runs the full CPM forward and backward pass on the constraint-aware network. Nothing is multiplied by a factor: every date moves only as far as logic, float and constraints allow."
        actions={<button className="btn" onClick={resetInputs}><RotateCcw size={13} /> Reset scenario</button>} />

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Controls */}
        <div className="space-y-3 xl:sticky xl:top-16 xl:self-start">
          <Card eyebrow="Delay scenario" title="Scenario levers">
            <div className="space-y-3">
              <Slider label="Civil handover delay" value={inputs.handoverDelay.days} min={0} max={80} unit=" wd" onChange={(v) => set((p) => ({ ...p, handoverDelay: { ...p.handoverDelay, days: v } }))}>
                <select aria-label="Handover activity" className="input w-full text-[12px]" value={inputs.handoverDelay.activityId} onChange={(e) => set((p) => ({ ...p, handoverDelay: { ...p.handoverDelay, activityId: e.target.value } }))}>
                  {handovers.map((h) => <option key={h.id} value={h.id}>{h.id} — {h.name.slice(0, 44)}</option>)}
                </select>
              </Slider>
              <Slider label="Engineering approval delay" value={inputs.approvalDelay.days} min={0} max={80} unit=" wd" onChange={(v) => set((p) => ({ ...p, approvalDelay: { ...p.approvalDelay, days: v } }))}>
                <select aria-label="Approval item" className="input w-full text-[12px]" value={inputs.approvalDelay.targetId} onChange={(e) => set((p) => ({ ...p, approvalDelay: { ...p.approvalDelay, targetId: e.target.value } }))}>
                  {approvalTargets.map((t) => <option key={t.id} value={t.id}>{t.l}</option>)}
                </select>
              </Slider>
              <Slider label="Procurement delivery delay" value={inputs.procurementDelay.days} min={0} max={80} unit=" wd" onChange={(v) => set((p) => ({ ...p, procurementDelay: { ...p.procurementDelay, days: v } }))}>
                <select aria-label="Procurement package" className="input w-full text-[12px]" value={inputs.procurementDelay.packageId} onChange={(e) => set((p) => ({ ...p, procurementDelay: { ...p.procurementDelay, packageId: e.target.value } }))}>
                  {packages.map((p) => <option key={p.id} value={p.id}>{p.id} — {p.package}{p.actualDelivery ? ' (delivered; delay n/a)' : ''}</option>)}
                </select>
              </Slider>
              <Slider label="Installation resource availability" value={inputs.resourceAvailability} min={50} max={120} step={5} unit="%" onChange={(v) => set((p) => ({ ...p, resourceAvailability: v }))} />
            </div>
          </Card>
          <Card eyebrow="Recovery scenario" title="Resequencing, parallel working & recovery">
            <ul className="space-y-1.5">
              {an.measures.map((m) => (
                <li key={m.measure.id}>
                  <label className={cx('flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-[12px]', m.selected ? 'border-teal-500/40 bg-teal-500/5' : 'border-line', !m.feasible && 'cursor-not-allowed opacity-60')}>
                    <input type="checkbox" className="mt-0.5 accent-teal-400" disabled={!m.feasible} checked={m.selected && m.feasible}
                      onChange={(e) => set((p) => ({ ...p, recoveryMeasures: e.target.checked ? [...p.recoveryMeasures, m.measure.id] : p.recoveryMeasures.filter((x) => x !== m.measure.id) }))} />
                    <span className="flex-1">
                      <span className="num text-slate-500">{m.measure.id}</span> <span className="text-slate-200">{m.measure.title}</span>
                      <span className="block text-[11px] text-slate-500">{m.measure.category} · {m.feasible ? `alone: ${m.standaloneGain! > 0 ? `−${m.standaloneGain} wd` : 'no gain (not driving)'}` : `blocked: ${m.prereqs.filter((p) => !p.met).map((p) => p.label).join('; ')}`}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {/* Results */}
        <div className="space-y-4">
          <div id="sim-results" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {([
              ['Baseline', 'baseline', SERIES.baseline],
              ['Reported programme', 'reported', SERIES.reported],
              ['Unmitigated scenario', 'unmitigated', SERIES.unmitigated],
              ['Recovery scenario', 'recovery', SERIES.recovery],
            ] as const).map(([l, k, c]) => {
              const v = fin(k) - fin('baseline');
              const vc = fin(k) - an.contractIdx;
              return (
                <div key={k} className="card fade-in px-4 py-3.5">
                  <div className="flex items-center gap-1.5 text-[11.5px] text-slate-400"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</div>
                  <div className="num mt-1.5 text-[20px] font-semibold text-white">{fmtDate(an.finish[k])}</div>
                  <div className="mt-1 text-[12px] text-slate-400">{signed(v)} vs baseline</div>
                  <div className="mt-1.5">{vc > 0 ? <StatusPill tone="bad">{vc} wd beyond contract</StatusPill> : <StatusPill tone="good">{-vc} wd margin</StatusPill>}</div>
                </div>
              );
            })}
          </div>

          <div id="scenario-compare" className="grid gap-4 2xl:grid-cols-5">
            <Card className="2xl:col-span-2" eyebrow="Completion variance" title="Schedule variance vs baseline (working days)">
              <div className="h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ top: 22, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke={AXIS.grid} vertical={false} />
                    <XAxis dataKey="k" tick={{ fill: AXIS.text, fontSize: 11 }} axisLine={{ stroke: AXIS.grid }} tickLine={false} />
                    <YAxis tick={{ fill: AXIS.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: '#0a1222', border: '1px solid #213558', borderRadius: 10, fontSize: 12 }} cursor={{ fill: 'rgba(148,163,184,0.06)' }} formatter={(v: number) => [`${v} wd`, 'Variance']} />
                    <ReferenceLine y={an.contractIdx - fin('baseline')} stroke="#fb7185" strokeDasharray="4 3" label={{ value: 'Contract', fill: '#fda4af', fontSize: 10, position: 'insideTopRight' }} />
                    <Bar dataKey="v" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={56}>
                      {chart.map((d) => <Cell key={d.k} fill={d.c} />)}
                      <LabelList dataKey="v" position="top" fill="#e2e8f0" fontSize={11} formatter={(v: number) => (v > 0 ? `+${v}` : v)} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="2xl:col-span-3" eyebrow="Scenario comparison" title="Milestone forecasts by scenario" pad={false}>
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead><tr><th>Milestone</th><th>Baseline</th><th>Unmitigated</th><th className="text-right">Var</th><th>Recovery</th><th className="text-right">Var</th><th className="text-right">TF</th></tr></thead>
                  <tbody>
                    {an.milestones.filter((m) => m.id !== 'M1000').map((m) => (
                      <tr key={m.id}>
                        <td><LinkedText text={m.id} /> <span className="text-slate-400">{m.name.slice(0, 30)}</span></td>
                        <td className="num whitespace-nowrap">{fmtDate(m.baseline)}</td>
                        <td className="num whitespace-nowrap">{fmtDate(m.unmitigated)}</td>
                        <td className={cx('num text-right', m.varUnmitigated > 0 && 'text-orange-300')}>{signed(m.varUnmitigated, '')}</td>
                        <td className="num whitespace-nowrap">{fmtDate(m.recovery)}</td>
                        <td className={cx('num text-right', m.varRecovery > 0 ? 'text-fuchsia-300' : 'text-emerald-300')}>{signed(m.varRecovery, '')}</td>
                        <td className="num text-right">{m.tfUnmitigated ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-line px-4 py-3 text-[12px] text-slate-400">
                Critical path — <span className="text-slate-500">unmitigated:</span> <LinkedText text={an.unmitigated.criticalPath.join(' → ')} />
                <br /><span className="text-slate-500">recovery:</span> <LinkedText text={an.recovery.criticalPath.join(' → ')} />
              </div>
            </Card>
          </div>

          <Card eyebrow="Timeline" title="Milestone forecast comparison">
            <MilestoneTimeline an={an} showRecovery={an.measures.some((x) => x.applied)} />
          </Card>

          <Card eyebrow="Propagation" title={`Affected activities (${changed.length})`} pad={false}>
            {changed.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12.5px] text-slate-500">{anyLever || inputs.recoveryMeasures.length ? 'The change is fully absorbed by float — no activity finish date moves.' : 'Move a lever or select a recovery measure to see dependency-based propagation.'}</p>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table className="tbl">
                  <thead><tr><th>Activity</th><th>Current forecast finish</th><th>Unmitigated finish</th><th className="text-right">Δ</th><th>Recovery finish</th><th className="text-right">Δ</th><th className="text-right">TF unmit.</th><th className="text-right">TF recov.</th></tr></thead>
                  <tbody>
                    {changed.map(({ a, f, u, r, du, dr }) => (
                      <tr key={a.id}>
                        <td><LinkedText text={a.id} /> <span className="text-slate-400">{a.name.slice(0, 36)}</span></td>
                        <td className="num whitespace-nowrap">{fmtDate(an.cal.finishDateOf(f.ef, f.es))}</td>
                        <td className="num whitespace-nowrap">{fmtDate(an.cal.finishDateOf(u.ef, u.es))}</td>
                        <td className={cx('num text-right', du > 0 && 'text-orange-300')}>{signed(du, '')}</td>
                        <td className="num whitespace-nowrap">{fmtDate(an.cal.finishDateOf(r.ef, r.es))}</td>
                        <td className={cx('num text-right', dr < 0 && 'text-emerald-300', dr > 0 && 'text-orange-300')}>{signed(dr, '')}</td>
                        <td className="num text-right">{u.totalFloat ?? '—'}</td>
                        <td className="num text-right">{r.totalFloat ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card eyebrow="Method" title="Assumptions">
              <ul className="list-disc space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-slate-300">
                <li>CPM with forward and backward passes on the {an.cal.def.name} calendar; durations, lags and float in working days. Finish-to-Start is the primary relationship; SS, FF and SF are supported.</li>
                <li>Baseline dates are frozen; all scenarios start from the data date ({fmtDate(an.data.meta.dataDate)}) with actual dates retained (retained logic for remaining work).</li>
                <li>In-progress remaining duration = max(statused remaining, original × (1 − verified physical %)), i.e. remaining physical work at planned production rate.</li>
                <li>Procurement, interface and site constraints become start-no-earlier-than dates on the activities they block (equipment available = delivery + acceptance + staging).</li>
                <li>Resource availability scales the duration of resource-driven installation and fit-out work inversely (e.g. 80% → ×1.25); procurement, approvals and testing are not scaled.</li>
                <li>Recovery measures change logic, durations or constraint dates only when every prerequisite is met; mandatory logic is never deleted.</li>
                <li>Critical = total float ≤ {an.data.meta.criticalTolerance} wd (configurable tolerance), from the calculated project finish.</li>
              </ul>
            </Card>
            <Card eyebrow="Honesty" title="Limitations">
              <ul className="list-disc space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-slate-300">
                <li>Deterministic single-point forecast: no duration uncertainty (Monte Carlo) and no probability of meeting dates.</li>
                <li>Constraints on activities already in progress are flagged but not applied as logic — the engine cannot know which remaining scope is affected ({an.flags.length} flag{an.flags.length === 1 ? '' : 's'}: {an.flags.map((f) => f.activityId).join(', ') || 'none'}).</li>
                <li>Resources are not levelled; crew conflicts are represented only through explicit preferential logic.</li>
                <li>A procurement delay on a package already delivered has no effect — its constraint is acceptance, not delivery.</li>
                <li>Cost impact of recovery measures is not quantified. All data is fictional and outputs are illustrative, not validated forecasts.</li>
              </ul>
            </Card>
          </div>

          <Card eyebrow="Audit trail" title="How the forecast network was built" right={<button className="btn" onClick={() => setShowAudit((s) => !s)}>{showAudit ? 'Hide' : `Show ${an.recoveryAdjustments.length} adjustments`}</button>}>
            {scLevers.length > 0 && <p className="mb-2 text-[12px] text-cyan-200">{scLevers.length} adjustment(s) from scenario levers in effect.</p>}
            {showAudit ? (
              <div className="max-h-[360px] overflow-auto">
                <table className="tbl"><thead><tr><th>Activity</th><th>Type</th><th>Source</th><th>Adjustment</th></tr></thead>
                  <tbody>{an.recoveryAdjustments.map((x, i) => <tr key={i}><td><LinkedText text={x.activityId} /></td><td className="whitespace-nowrap text-slate-400">{x.kind}</td><td className="whitespace-nowrap text-slate-400">{x.source}</td><td>{x.detail}</td></tr>)}</tbody>
                </table>
              </div>
            ) : <p className="text-[12.5px] text-slate-500">Every duration change, constraint date and logic revision applied to the recovery network is listed with its source.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
