'use client';

import { useMemo } from 'react';
import { Check, X } from 'lucide-react';
import { useAnalysis, useApp } from '@/state/AppState';
import { Card, LinkedText, PageHeader, StatusPill } from '@/components/ui';
import { buildMods } from '@/modules/simulation/analysis';
import { runForecast } from '@/modules/simulation/engine';
import { cx, fmtDate, signed } from '@/utils/format';
import { SERIES } from '@/utils/colors';

const STRATEGIES = [
  { id: 'S1', name: 'Resolve the driving constraint', ids: ['RM-01', 'RM-03', 'RM-08'], idea: 'Attack the cause: release NE2 rooms earlier and bring Lot 2 forward.' },
  { id: 'S2', name: 'Compress the downstream sequence', ids: ['RM-02', 'RM-05'], idea: 'Accept the late handover; recover time in installation and testing.' },
  { id: 'S3', name: 'Combined strategy', ids: ['RM-01', 'RM-03', 'RM-08', 'RM-05'], idea: 'Release the constraint and protect the test window — without a second crew.' },
  { id: 'S4', name: 'Add resources only', ids: ['RM-06', 'RM-04'], idea: 'Accelerate the NE2 fit-out and PSD acceptance with more people.' },
];

export default function RecoveryPage() {
  const an = useAnalysis();
  const { inputs, setInputs } = useApp();
  const sel = inputs.recoveryMeasures;

  const strategies = useMemo(() => STRATEGIES.map((s) => {
    const { mods, applied } = buildMods(an.data, inputs, s.ids);
    const r = runForecast(an.data, an.cal, mods).schedule;
    return { ...s, applied, blocked: s.ids.filter((x) => !applied.includes(x)), finish: r.projectFinish, cp: r.criticalPath };
  }), [an, inputs]);

  // Marginal contribution of each measure inside the current selection
  const marginal = useMemo(() => {
    const out: Record<string, number> = {};
    for (const id of sel) {
      const without = runForecast(an.data, an.cal, buildMods(an.data, inputs, sel.filter((x) => x !== id)).mods).schedule.projectFinish;
      out[id] = without - an.recovery.projectFinish;
    }
    return out;
  }, [an, inputs, sel]);

  const um = an.unmitigated.projectFinish;
  const toggle = (id: string, on: boolean) => setInputs((p) => ({ ...p, recoveryMeasures: on ? [...new Set([...p.recoveryMeasures, id])] : p.recoveryMeasures.filter((x) => x !== id) }));

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="06 · Recovery Planning" title="Recover time where it is actually lost"
        subtitle={<>Unmitigated completion is <b className="text-white">{fmtDate(an.finish.unmitigated)}</b> ({um > an.contractIdx ? `${um - an.contractIdx} wd beyond` : `${an.contractIdx - um} wd inside`} contract). The driving chain is <LinkedText text={an.unmitigated.criticalPath.slice(0, 4).join(' → ')} />. Each option below is recalculated through the CPM engine; a measure is only applied when its prerequisites are satisfied by the data.</>} />

      <Card eyebrow="Compare alternatives" title="Recovery strategies — recalculated" pad={false}>
        <div className="grid gap-px bg-line md:grid-cols-2 2xl:grid-cols-4">
          {strategies.map((s) => {
            const gain = um - s.finish;
            const vc = s.finish - an.contractIdx;
            const active = s.ids.every((x) => sel.includes(x)) && sel.length === s.ids.length;
            return (
              <div key={s.id} className={cx('flex flex-col bg-ink-900 p-4', active && 'bg-teal-500/5')}>
                <div className="flex items-center justify-between"><span className="num text-[11px] text-slate-500">{s.id}</span>{active && <StatusPill tone="info">In recovery scenario</StatusPill>}</div>
                <div className="mt-1 text-[14px] font-semibold text-white">{s.name}</div>
                <p className="mt-1 text-[12px] text-slate-400">{s.idea}</p>
                <div className="mt-3 flex items-end gap-2"><span className="num text-[22px] font-semibold text-white">{gain > 0 ? `−${gain}` : '0'}</span><span className="pb-1 text-[12px] text-slate-400">wd recovered</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-ink-700"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (gain / Math.max(1, um - an.baseline.projectFinish)) * 100)}%`, background: SERIES.recovery }} /></div>
                <div className="mt-2 text-[12px] text-slate-300">Completion <span className="num text-white">{fmtDate(an.cal.dateOf(s.finish))}</span></div>
                <div className="mt-1">{vc > 0 ? <StatusPill tone="bad">{vc} wd beyond contract</StatusPill> : <StatusPill tone="good">Contract met · {-vc} wd margin</StatusPill>}</div>
                <div className="mt-2 text-[11.5px] text-slate-500">Measures: {s.ids.map((x) => <span key={x} className={cx('num mr-1', s.blocked.includes(x) ? 'text-rose-300 line-through' : 'text-slate-300')}>{x}</span>)}</div>
                {s.blocked.length > 0 && <div className="text-[11px] text-rose-300">{s.blocked.join(', ')} blocked by prerequisites</div>}
                <div className="mt-1 text-[11px] text-slate-500">New driver: <span className="num">{s.cp.slice(0, 3).join(' → ')}</span></div>
                <button className="btn btn-primary mt-auto self-start" style={{ marginTop: 12 }} onClick={() => setInputs((p) => ({ ...p, recoveryMeasures: s.ids }))}>Apply to recovery scenario</button>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card px-4 py-3"><div className="h-eyebrow">Unmitigated</div><div className="num mt-1 text-[19px] font-semibold text-white">{fmtDate(an.finish.unmitigated)}</div></div>
        <div className="card px-4 py-3"><div className="h-eyebrow">Recovery scenario ({an.measures.filter((m) => m.applied).length} measures)</div><div className="num mt-1 text-[19px] font-semibold text-white">{fmtDate(an.finish.recovery)}</div></div>
        <div className="card px-4 py-3"><div className="h-eyebrow">Recovered</div><div className="num mt-1 text-[19px] font-semibold text-fuchsia-200">{signed(an.recovery.projectFinish - um)}</div></div>
      </div>

      <div id="recovery-measures" className="grid gap-4 lg:grid-cols-2">
        {an.measures.map((m) => {
          const M = m.measure;
          return (
            <Card key={M.id} eyebrow={`${M.id} · ${M.category}`} title={M.title} right={
              <label className={cx('flex items-center gap-2 text-[12px]', !m.feasible && 'opacity-50')}>
                <input type="checkbox" className="accent-teal-400" disabled={!m.feasible} checked={m.applied} onChange={(e) => toggle(M.id, e.target.checked)} />
                {m.feasible ? 'Include' : 'Blocked'}
              </label>
            } className={cx(m.applied && 'border-teal-500/40')}>
              <p className="text-[12.5px] leading-relaxed text-slate-300">{M.intervention}</p>
              <div className="mt-3 grid gap-3 text-[12px] sm:grid-cols-2">
                <div>
                  <div className="h-eyebrow mb-1">Expected schedule impact</div>
                  {m.feasible ? (
                    <div className="text-slate-200">
                      Alone: <b className="num">{m.standaloneGain! > 0 ? `−${m.standaloneGain} wd` : '0 wd'}</b>
                      {m.applied && <> · in selection: <b className="num">{marginal[M.id] > 0 ? `−${marginal[M.id]} wd` : '0 wd'}</b></>}
                      {m.standaloneGain === 0 && <div className="text-[11px] text-slate-500">Not on the driving path on its own — may only help in combination.</div>}
                    </div>
                  ) : <div className="text-rose-200">Not calculated — prerequisites not satisfied.</div>}
                </div>
                <div><div className="h-eyebrow mb-1">Affected activities</div><div className="flex flex-wrap gap-1">{M.affectedActivities.map((a) => <span key={a} className="chip ring-line"><LinkedText text={a} /></span>)}</div></div>
                <div><div className="h-eyebrow mb-1">Dependencies</div><ul className="space-y-0.5 text-slate-300">{M.dependencies.map((d) => <li key={d}>• {d}</li>)}</ul></div>
                <div><div className="h-eyebrow mb-1">Assumptions</div><ul className="space-y-0.5 text-slate-300">{M.assumptions.map((d) => <li key={d}>• {d}</li>)}</ul></div>
                <div><div className="h-eyebrow mb-1">Risks introduced</div><ul className="space-y-0.5 text-amber-100/90">{M.introducedRisks.map((d) => <li key={d}>• {d}</li>)}</ul></div>
                <div>
                  <div className="h-eyebrow mb-1">Prerequisites (checked against data)</div>
                  <ul className="space-y-1">{m.prereqs.map((p) => (
                    <li key={p.label} className="flex gap-1.5">{p.met ? <Check size={13} className="mt-0.5 shrink-0 text-emerald-300" /> : <X size={13} className="mt-0.5 shrink-0 text-rose-300" />}
                      <span><span className={p.met ? 'text-slate-200' : 'text-rose-200'}>{p.label}</span><span className="num block text-[11px] text-slate-500">{p.evidence}</span></span></li>
                  ))}</ul>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
