'use client';

import { useState } from 'react';
import { useAnalysis } from '@/state/AppState';
import { Card, LinkedText, PageHeader, StatusPill } from '@/components/ui';
import { cx, fmtDate } from '@/utils/format';

export default function ControlPage() {
  const an = useAnalysis();
  const [tab, setTab] = useState<'interfaces' | 'procurement'>('interfaces');
  const { cal, reported, unmitigated: sc, D } = an;
  const byId = new Map(an.data.activities.map((a) => [a.id, a]));

  const procRows = an.data.procurement.map((p) => {
    const install = p.installActivities.filter((id) => !byId.get(id)!.actualFinish);
    const notStarted = install.filter((id) => !byId.get(id)!.actualStart);
    const first = notStarted.length ? notStarted.reduce((m, id) => (reported.byId[id].es < reported.byId[m].es ? id : m), notStarted[0]) : null;
    const rosIdx = first ? reported.byId[first].es - p.stagingDays : null;
    const shift = an.inputs.procurementDelay.packageId === p.id && !p.actualDelivery ? an.inputs.procurementDelay.days : 0;
    const deliv = p.actualDelivery ? cal.indexOnOrAfter(p.actualDelivery) : cal.indexOnOrAfter(p.forecastDelivery) + shift;
    const availIdx = p.acceptance === 'Accepted' ? deliv : Math.max(deliv, p.actualDelivery ? D : deliv) + p.acceptanceDaysRemaining;
    const margin = rosIdx === null ? null : rosIdx - availIdx;
    const minTF = first ? Math.min(...notStarted.map((id) => sc.byId[id].totalFloat ?? 1e9)) : null;
    let risk: 'None' | 'Low' | 'Medium' | 'High' = 'None';
    if (margin !== null && margin < 0) risk = minTF !== null && -margin > minTF ? 'High' : minTF !== null && -margin > minTF / 2 ? 'Medium' : 'Low';
    else if (p.acceptance !== 'Accepted') risk = 'Low';
    return { p, first, rosIdx, availIdx, margin, minTF, risk, notStarted, deliv };
  });

  const ifRows = an.data.interfaces.map((i) => {
    const late = cal.indexOnOrAfter(i.forecastResolution) - cal.indexOnOrAfter(i.requiredBy);
    const open = i.affectedActivities.filter((id) => !byId.get(id)!.actualFinish);
    const conseq = open.map((id) => {
      const slip = sc.byId[id].es - reported.byId[id].es;
      return { id, slip, tf: sc.byId[id].totalFloat };
    });
    return { i, late, conseq };
  });

  const toneOf = (r: string) => (r === 'High' ? 'bad' : r === 'Medium' ? 'warn' : r === 'Low' ? 'info' : 'good') as 'bad' | 'warn' | 'info' | 'good';

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="07 · Interface & Procurement Control" title="The registers that drive the programme"
        subtitle="Interfaces and procurement packages are linked to the activities they enable. Their forecast dates feed the constraint-aware network, so a late interface or delivery is visible as schedule consequence — not just as a status colour." />

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="card px-4 py-3"><div className="h-eyebrow">Open interfaces</div><div className="num mt-1 text-[22px] font-semibold text-white">{ifRows.filter((r) => r.i.status !== 'Closed' && r.i.status !== 'Agreed').length}</div><div className="text-[11.5px] text-slate-500">of {ifRows.length} registered</div></div>
        <div className="card px-4 py-3"><div className="h-eyebrow">Interfaces late vs need</div><div className="num mt-1 text-[22px] font-semibold text-amber-200">{ifRows.filter((r) => r.late > 0 && r.i.status !== 'Agreed' && r.i.status !== 'Closed').length}</div><div className="text-[11.5px] text-slate-500">forecast after required date</div></div>
        <div className="card px-4 py-3"><div className="h-eyebrow">Packages not accepted</div><div className="num mt-1 text-[22px] font-semibold text-white">{procRows.filter((r) => r.p.acceptance !== 'Accepted').length}</div><div className="text-[11.5px] text-slate-500">of {procRows.length} packages</div></div>
        <div className="card px-4 py-3"><div className="h-eyebrow">Late for site need</div><div className="num mt-1 text-[22px] font-semibold text-rose-300">{procRows.filter((r) => r.margin !== null && r.margin < 0).length}</div><div className="text-[11.5px] text-slate-500">available after required-on-site</div></div>
      </div>

      <div className="flex rounded-lg border border-line p-0.5 text-[13px] sm:w-fit">
        {(['interfaces', 'procurement'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cx('flex-1 rounded-md px-4 py-1.5 capitalize', tab === t ? 'bg-teal-500/15 text-teal-100' : 'text-slate-400')}>{t === 'interfaces' ? 'Interface management' : 'Procurement management'}</button>
        ))}
      </div>

      {tab === 'interfaces' ? (
        <Card pad={false} title="Interface register">
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>ID</th><th>Interface</th><th>Disciplines</th><th>Providing party</th><th>Receiving party</th><th>Required information</th><th>Status</th><th>Required by</th><th>Forecast</th><th>Affected activities</th><th>Schedule consequence</th></tr></thead>
              <tbody>
                {ifRows.map(({ i, late, conseq }) => {
                  const closed = i.status === 'Agreed' || i.status === 'Closed';
                  return (
                    <tr key={i.id}>
                      <td className="num text-cyan-300">{i.id}</td>
                      <td className="min-w-[220px]">{i.description}</td>
                      <td className="text-[11.5px] text-slate-400">{i.disciplines.join(', ')}</td>
                      <td className="min-w-[120px] text-slate-300">{i.providingParty}</td>
                      <td className="min-w-[120px] text-slate-300">{i.receivingParty}</td>
                      <td className="min-w-[180px] text-[11.5px] text-slate-400">{i.requiredInformation}</td>
                      <td><StatusPill tone={closed ? 'good' : i.status === 'In Review' ? 'warn' : 'bad'}>{i.status}</StatusPill></td>
                      <td className="num whitespace-nowrap">{fmtDate(i.requiredBy)}</td>
                      <td className={cx('num whitespace-nowrap', !closed && late > 0 && 'text-amber-200')}>{fmtDate(i.forecastResolution)}{!closed && late > 0 && <div className="text-[10.5px]">+{late} wd late</div>}</td>
                      <td className="whitespace-nowrap">{i.affectedActivities.map((a) => <div key={a}><LinkedText text={a} /></div>)}</td>
                      <td className="min-w-[200px] text-[12px]">
                        {closed ? <span className="text-slate-500">None — agreed</span> : conseq.length === 0 ? <span className="text-slate-500">Affected work complete</span> : conseq.map((c) => (
                          <div key={c.id}><LinkedText text={c.id} />: {c.slip > 0 ? <span className="text-orange-300">start +{c.slip} wd vs reported</span> : <span className="text-slate-400">no start impact</span>}, TF {c.tf ?? '—'}{c.tf !== null && c.tf <= 0 && <span className="text-rose-300"> (critical)</span>}</div>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <>
          <Card pad={false} title="Procurement register">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Package</th><th>Equipment</th><th>Planned delivery</th><th>Forecast delivery</th><th>Actual delivery</th><th>Inspection</th><th>Acceptance</th><th>Required on site</th><th>Installation activity</th><th className="text-right">Margin</th><th>Delivery risk</th></tr></thead>
                <tbody>
                  {procRows.map((r) => (
                    <tr key={r.p.id}>
                      <td><div className="num text-cyan-300">{r.p.id}</div><div className="text-[11.5px] text-slate-400">{r.p.package}</div></td>
                      <td className="min-w-[220px] text-slate-300">{r.p.description}{r.p.notes && <div className="text-[11px] text-slate-500">{r.p.notes}</div>}</td>
                      <td className="num whitespace-nowrap">{fmtDate(r.p.plannedDelivery)}</td>
                      <td className="num whitespace-nowrap">{r.p.actualDelivery ? '—' : fmtDate(cal.dateOf(r.deliv))}</td>
                      <td className="num whitespace-nowrap">{fmtDate(r.p.actualDelivery)}</td>
                      <td><StatusPill tone={r.p.inspection === 'Passed' ? 'good' : r.p.inspection === 'NCR Raised' ? 'bad' : 'neutral'}>{r.p.inspection}</StatusPill></td>
                      <td><StatusPill tone={r.p.acceptance === 'Accepted' ? 'good' : r.p.acceptance === 'Pending Acceptance' ? 'warn' : 'neutral'}>{r.p.acceptance}</StatusPill></td>
                      <td className="num whitespace-nowrap">{r.rosIdx === null ? <span className="text-slate-500">Installed / started</span> : fmtDate(cal.dateOf(r.rosIdx))}</td>
                      <td className="whitespace-nowrap">{r.p.installActivities.map((a) => <div key={a}><LinkedText text={a} /> <span className="text-[11px] text-slate-500">{byId.get(a)!.actualFinish ? 'done' : byId.get(a)!.actualStart ? 'in progress' : `fc ${fmtDate(cal.dateOf(sc.byId[a].es))}`}</span></div>)}</td>
                      <td className={cx('num text-right', r.margin !== null && r.margin < 0 && 'text-rose-300')}>{r.margin === null ? '—' : `${r.margin > 0 ? '+' : ''}${r.margin} wd`}</td>
                      <td><StatusPill tone={toneOf(r.risk)}>{r.risk}</StatusPill>{r.minTF !== null && r.margin !== null && r.margin < 0 && <div className="mt-0.5 text-[10.5px] text-slate-500">TF of install {r.minTF} wd</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-line px-4 py-2 text-[11px] text-slate-500">Required on site = planned start of the first not-started installation activity (reported programme) minus staging days. Margin = required-on-site − available (delivery + remaining acceptance). Risk compares negative margin with the installation activity’s total float.</p>
          </Card>
          <Card eyebrow="Link to schedule" title="Procurement → installation relationship">
            <div className="space-y-2">
              {procRows.map((r) => {
                const lo = an.cal.indexOnOrAfter('2025-06-01'), hi = an.contractIdx;
                const x = (i: number) => `${Math.max(0, Math.min(100, ((i - lo) / (hi - lo)) * 100))}%`;
                const inst = r.p.installActivities.map((id) => sc.byId[id]);
                return (
                  <div key={r.p.id} className="grid grid-cols-[130px_1fr] items-center gap-3 text-[11.5px]">
                    <div className="num text-slate-300">{r.p.id}</div>
                    <div className="relative h-6 rounded bg-ink-850">
                      <div className="absolute top-0 h-full w-px bg-slate-500" style={{ left: x(D) }} title="Data date" />
                      {inst.map((s, k) => <div key={k} className="absolute top-1.5 h-3 rounded-sm bg-cyan-500/40" style={{ left: x(s.es), width: `calc(${x(s.ef)} - ${x(s.es)})` }} title={`${r.p.installActivities[k]} ${fmtDate(cal.dateOf(s.es))} → ${fmtDate(cal.finishDateOf(s.ef, s.es))}`} />)}
                      <div className="absolute top-0.5 h-5 w-1.5 rounded-sm bg-[#5b8def]" style={{ left: x(cal.indexOnOrAfter(r.p.plannedDelivery)) }} title={`Planned delivery ${fmtDate(r.p.plannedDelivery)}`} />
                      <div className="absolute top-0.5 h-5 w-1.5 rounded-sm bg-[#e76624]" style={{ left: x(r.availIdx) }} title={`Available ${fmtDate(cal.dateOf(r.availIdx))}`} />
                    </div>
                  </div>
                );
              })}
              <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-slate-400"><span><span className="mr-1 inline-block h-2 w-2 bg-[#5b8def]" />Planned delivery</span><span><span className="mr-1 inline-block h-2 w-2 bg-[#e76624]" />Available on site (delivered + accepted)</span><span><span className="mr-1 inline-block h-2 w-3 bg-cyan-500/40" />Installation (scenario forecast)</span><span>│ Data date</span></div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
