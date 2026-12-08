'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Network } from 'lucide-react';
import { useAnalysis, useApp } from '@/state/AppState';
import { Card, Empty, LinkedText, PageHeader, SeverityBadge } from '@/components/ui';
import { RULE_LABEL, type RuleId, type Severity } from '@/modules/risk/rules';
import { cx, fmtDate } from '@/utils/format';

const SEVS: Severity[] = ['Critical', 'High', 'Medium', 'Low'];

export default function RisksPage() {
  const an = useAnalysis();
  const { risks, focusRisk, setFocusRisk, setFocusNode } = useApp();
  const [sev, setSev] = useState<'All' | Severity>('All');
  const [rule, setRule] = useState<'All' | RuleId>('All');
  const [disc, setDisc] = useState<string>('All');

  const filtered = risks.filter((r) => (sev === 'All' || r.severity === sev) && (rule === 'All' || r.rule === rule) && (disc === 'All' || r.discipline === disc));
  const selected = risks.find((r) => r.id === focusRisk) ?? filtered[0] ?? null;
  useEffect(() => { if (!focusRisk && risks[0]) setFocusRisk(risks[0].id); }, [focusRisk, risks, setFocusRisk]);
  const byRule = useMemo(() => {
    const m = new Map<RuleId, number>();
    for (const r of risks) m.set(r.rule, (m.get(r.rule) ?? 0) + 1);
    return m;
  }, [risks]);
  const disciplines = [...new Set(risks.map((r) => r.discipline))];

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="03 · Hidden Risk Detector" title="Conditions that will become delays"
        subtitle="A deterministic rule engine compares the reported programme with the constraint-aware forecast, the readiness assessment and the procurement, interface and site registers. Every risk names the data that triggered it; resolution dates are the latest start that still protects completion." />

      <div id="risk-summary" className="grid gap-3 md:grid-cols-[repeat(4,minmax(0,1fr))_2fr]">
        {SEVS.map((s) => (
          <button key={s} onClick={() => setSev(sev === s ? 'All' : s)} className={cx('card px-4 py-3 text-left transition hover:border-cyan-500/40', sev === s && 'border-cyan-500/60')}>
            <SeverityBadge s={s} />
            <div className="num mt-2 text-[24px] font-semibold text-white">{risks.filter((r) => r.severity === s).length}</div>
            <div className="text-[11.5px] text-slate-500">{s === 'Critical' ? 'On the critical path & completion beyond contract' : s === 'High' ? `TF ≤ ${an.data.meta.nearCriticalThreshold} wd` : s === 'Medium' ? 'TF ≤ 40 wd' : 'Float available'}</div>
          </button>
        ))}
        <div className="card px-4 py-3">
          <div className="h-eyebrow mb-2">Detections by rule</div>
          <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 text-[11.5px] sm:grid-cols-2">
            {(Object.keys(RULE_LABEL) as RuleId[]).map((k) => (
              <button key={k} onClick={() => setRule(rule === k ? 'All' : k)} className={cx('flex justify-between gap-2 rounded px-1 text-left hover:bg-ink-800', rule === k ? 'text-cyan-200' : 'text-slate-400')}>
                <span className="truncate">{RULE_LABEL[k]}</span><span className="num text-slate-200">{byRule.get(k) ?? 0}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card pad={false} title={`Risk register — ${filtered.length} of ${risks.length}`} right={
          <div className="flex flex-wrap gap-2">
            <select aria-label="Rule" className="input text-[12px]" value={rule} onChange={(e) => setRule(e.target.value as RuleId)}>
              <option value="All">All rules</option>{(Object.keys(RULE_LABEL) as RuleId[]).map((k) => <option key={k} value={k}>{RULE_LABEL[k]}</option>)}
            </select>
            <select aria-label="Discipline" className="input text-[12px]" value={disc} onChange={(e) => setDisc(e.target.value)}>
              <option value="All">All disciplines</option>{disciplines.map((d) => <option key={d}>{d}</option>)}
            </select>
            {(sev !== 'All' || rule !== 'All' || disc !== 'All') && <button className="btn" onClick={() => { setSev('All'); setRule('All'); setDisc('All'); }}>Clear</button>}
          </div>
        }>
          {filtered.length === 0 ? <div className="p-4"><Empty title="No risks match the filters" /></div> : (
            <div className="max-h-[68vh] overflow-auto">
              <table className="tbl">
                <thead><tr><th>ID</th><th>Severity</th><th>Risk</th><th>Activity</th><th>Discipline</th><th className="text-right">TF</th><th>Resolve by</th></tr></thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} onClick={() => setFocusRisk(r.id)} className={cx('cursor-pointer', selected?.id === r.id && '!bg-cyan-500/10')}>
                      <td className="num text-slate-400">{r.id}</td>
                      <td><SeverityBadge s={r.severity} /></td>
                      <td className="min-w-[280px]"><div className="text-[11px] text-slate-500">{RULE_LABEL[r.rule]}</div>{r.description}</td>
                      <td className="num text-cyan-300">{r.activityId}</td>
                      <td className="whitespace-nowrap text-slate-400">{r.discipline}</td>
                      <td className={cx('num text-right', r.totalFloat !== null && r.totalFloat <= 0 && 'text-rose-300')}>{r.totalFloat ?? '—'}</td>
                      <td className="num whitespace-nowrap">{fmtDate(r.requiredResolution)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div id="risk-detail" className="xl:sticky xl:top-16 xl:self-start">
          {selected ? (
            <Card eyebrow={`${selected.id} · ${RULE_LABEL[selected.rule]}`} title={<LinkedText text={selected.description} />} right={<SeverityBadge s={selected.severity} />}>
              <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-3 text-[12.5px]">
                <dt className="text-slate-500">Affected activity</dt><dd><LinkedText text={`${selected.activityId} — ${an.data.activities.find((a) => a.id === selected.activityId)?.name}`} /></dd>
                <dt className="text-slate-500">Root cause</dt><dd className="text-slate-200"><LinkedText text={selected.rootCause} /></dd>
                <dt className="text-slate-500">Downstream impact</dt><dd className="text-slate-200"><LinkedText text={selected.downstreamImpact} /></dd>
                <dt className="text-slate-500">Severity basis</dt><dd className="text-slate-300">Total float {selected.totalFloat ?? 'n/a'} wd in scenario; completion {an.unmitigated.projectFinish > an.contractIdx ? 'beyond' : 'within'} contract</dd>
                <dt className="text-slate-500">Recommended action</dt><dd className="text-teal-100"><LinkedText text={selected.recommendedAction} /></dd>
                <dt className="text-slate-500">Responsible</dt><dd>{selected.discipline}</dd>
                <dt className="text-slate-500">Resolve by</dt><dd><span className="num font-semibold text-white">{fmtDate(selected.requiredResolution)}</span><div className="text-[11.5px] text-slate-500">{selected.resolutionBasis}</div></dd>
                <dt className="text-slate-500">Evidence</dt><dd><ul className="space-y-0.5 text-slate-300">{selected.evidence.map((e, i) => <li key={i} className="num text-[11.5px]">• {e}</li>)}</ul></dd>
                <dt className="text-slate-500">Source data</dt><dd className="flex flex-wrap gap-1">{[...new Set(selected.sources)].map((s) => <span key={s} className="chip text-slate-300 ring-line"><LinkedText text={s} /></span>)}</dd>
                <dt className="text-slate-500">Milestones</dt><dd className="flex flex-wrap gap-1">{selected.impactedMilestones.length ? selected.impactedMilestones.map((m) => <span key={m} className="chip text-slate-300 ring-line"><LinkedText text={m} /></span>) : <span className="text-slate-500">None downstream</span>}</dd>
              </dl>
              <Link href="/dependencies/" onClick={() => setFocusNode(selected.activityId)} className="btn mt-4"><Network size={13} /> Trace downstream in dependency network</Link>
            </Card>
          ) : <Card><Empty title="No risk selected" /></Card>}
        </div>
      </div>
    </div>
  );
}
