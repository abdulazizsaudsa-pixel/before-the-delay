'use client';

import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { useAnalysis, useApp } from '@/state/AppState';
import { PageHeader } from '@/components/ui';
import { buildReport, disciplineBreakdown } from '@/modules/reporting/report';
import { RULE_LABEL } from '@/modules/risk/rules';
import { cx, fmtDate, signed } from '@/utils/format';

const HEALTH_CLS = { Green: 'bg-emerald-100 text-emerald-800 ring-emerald-300', Amber: 'bg-amber-100 text-amber-800 ring-amber-300', Red: 'bg-rose-100 text-rose-800 ring-rose-300' };

function H2({ n, children }: { n: number; children: React.ReactNode }) {
  return <h2 className="mb-2 mt-6 flex items-baseline gap-2 border-b border-slate-300 pb-1 text-[14px] font-bold uppercase tracking-wide text-slate-900"><span className="font-mono text-[11px] text-teal-700">{String(n).padStart(2, '0')}</span>{children}</h2>;
}

export default function ReportPage() {
  const an = useAnalysis();
  const { risks } = useApp();
  const r = useMemo(() => buildReport(an, risks), [an, risks]);
  const disc = useMemo(() => disciplineBreakdown(an), [an]);
  const m = an.metrics;
  const f = (i: number) => fmtDate(an.cal.dateOf(i));
  const [printNote, setPrintNote] = useState<string | null>(null);
  const exportPdf = () => {
    // Inside an embedded/sandboxed viewer the browser blocks printing.
    if (window.self !== window.top) {
      setPrintNote('PDF export is blocked inside this embedded viewer. Run the full application (npm run dev) and use Export to PDF, or open this page in its own browser tab.');
      return;
    }
    window.print();
  };

  return (
    <div>
      <div className="no-print">
        <PageHeader eyebrow="08 · Executive Report" title="Management report — current scenario"
          subtitle="Generated from the live calculation engine for the scenario currently selected in the simulator and recovery workspace. Export uses the browser’s print engine with an A4 print stylesheet (choose “Save as PDF”)."
          actions={<button className="btn btn-primary" onClick={exportPdf}><Printer size={13} /> Export to PDF</button>} />
        {printNote && <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[12.5px] text-amber-100">{printNote}</p>}
      </div>

      <article className="report-page mx-auto max-w-[860px] rounded-lg bg-white px-8 py-9 text-[12.5px] leading-relaxed text-slate-800 shadow-2xl md:px-12">
        <header className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-4">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-teal-700">Before The Delay · Project Intelligence Report</div>
            <h1 className="mt-1 text-[22px] font-bold text-slate-900">{an.data.meta.name}</h1>
            <div className="mt-0.5 text-slate-600">Data date {fmtDate(an.data.meta.dataDate)} · Contract completion {fmtDate(an.data.meta.contractCompletion)}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Schedule health</div>
            <span className={cx('mt-1 inline-block rounded px-2.5 py-1 text-[13px] font-bold ring-1', HEALTH_CLS[r.health.scenario.health])}>{r.health.scenario.health}</span>
            <div className="mt-1 text-[10.5px] text-slate-500">Reported programme: {r.health.reported.health}{an.measures.some((x) => x.applied) ? ` · With recovery: ${r.health.recovery.health}` : ''}</div>
          </div>
        </header>
        <p className="mt-3 rounded bg-slate-100 px-3 py-2 text-[11.5px] text-slate-700"><b>Scenario:</b> {r.scenarioLabel}</p>

        <H2 n={1}>Project health summary</H2>
        <ul className="list-disc space-y-1.5 pl-5">{r.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>

        <H2 n={2}>Progress overview</H2>
        <div className="keep grid grid-cols-4 gap-2 text-center">
          {[['Planned', m.planned], ['Reported', m.reported], ['Physical', m.physical], ['Readiness (ERI)', m.eri]].map(([k, v]) => (
            <div key={k as string} className="rounded border border-slate-300 py-2"><div className="text-[10px] uppercase tracking-wider text-slate-500">{k}</div><div className="font-mono text-[18px] font-bold text-slate-900">{(v as number).toFixed(1)}%</div></div>
          ))}
        </div>
        <table className="keep mt-3 w-full text-[11.5px]">
          <thead><tr className="border-b border-slate-400 text-left text-[10px] uppercase tracking-wider text-slate-500"><th className="py-1">Discipline</th><th className="text-right">Planned</th><th className="text-right">Reported</th><th className="text-right">Physical</th><th className="text-right">Readiness</th></tr></thead>
          <tbody>{disc.map((d) => <tr key={d.discipline} className="border-b border-slate-200"><td className="py-1">{d.discipline}</td><td className="text-right font-mono">{d.planned.toFixed(0)}%</td><td className="text-right font-mono">{d.reported.toFixed(0)}%</td><td className="text-right font-mono">{d.physical.toFixed(0)}%</td><td className="text-right font-mono">{d.readiness === null ? '—' : `${d.readiness.toFixed(0)}%`}</td></tr>)}</tbody>
        </table>

        <H2 n={3}>Milestone forecast</H2>
        <table className="keep w-full text-[11.5px]">
          <thead><tr className="border-b border-slate-400 text-left text-[10px] uppercase tracking-wider text-slate-500"><th className="py-1">Milestone</th><th>Baseline</th><th>Reported</th><th>Forecast</th><th className="text-right">Var</th><th>Recovery</th><th className="text-right">Var</th></tr></thead>
          <tbody>{an.milestones.filter((x) => x.id !== 'M1000').map((x) => (
            <tr key={x.id} className="border-b border-slate-200"><td className="py-1"><span className="font-mono text-[10.5px] text-slate-500">{x.id}</span> {x.name}</td><td className="font-mono">{fmtDate(x.baseline)}</td><td className="font-mono">{fmtDate(x.reported)}</td><td className="font-mono">{fmtDate(x.unmitigated)}</td><td className="text-right font-mono">{signed(x.varUnmitigated, '')}</td><td className="font-mono">{fmtDate(x.recovery)}</td><td className="text-right font-mono">{signed(x.varRecovery, '')}</td></tr>
          ))}</tbody>
        </table>
        <p className="mt-1 text-[10.5px] text-slate-500">Variance in working days vs baseline. Forecast = constraint-aware scenario without recovery.</p>

        <H2 n={4}>Critical path changes</H2>
        <div className="keep space-y-1 text-[11.5px]">
          <p><b>Reported programme:</b> <span className="font-mono">{r.cpChange.reported.join(' → ')}</span></p>
          <p><b>Scenario forecast:</b> <span className="font-mono">{r.cpChange.scenario.join(' → ')}</span></p>
          <p><b>Recovery:</b> <span className="font-mono">{r.cpChange.recovery.join(' → ')}</span></p>
          <p className="text-slate-600">Entered the critical path: <span className="font-mono">{r.cpChange.entered.join(', ') || 'none'}</span>. Left: <span className="font-mono">{r.cpChange.left.join(', ') || 'none'}</span>.</p>
        </div>

        <H2 n={5}>Key emerging risks</H2>
        <table className="w-full text-[11px]">
          <thead><tr className="border-b border-slate-400 text-left text-[10px] uppercase tracking-wider text-slate-500"><th className="py-1">ID</th><th>Severity</th><th>Risk & root cause</th><th>Action</th><th>Resolve by</th></tr></thead>
          <tbody>{r.topRisks.map((x) => (
            <tr key={x.id} className="keep border-b border-slate-200 align-top"><td className="py-1.5 font-mono">{x.id}</td><td className={cx('font-semibold', x.severity === 'Critical' ? 'text-rose-700' : x.severity === 'High' ? 'text-amber-700' : 'text-slate-700')}>{x.severity}</td>
              <td className="pr-2"><div className="text-[10px] text-slate-500">{RULE_LABEL[x.rule]} · {x.activityId}</div>{x.description}<div className="text-slate-500">{x.rootCause}</div></td>
              <td className="pr-2">{x.recommendedAction}</td><td className="whitespace-nowrap font-mono">{fmtDate(x.requiredResolution)}</td></tr>
          ))}</tbody>
        </table>

        <H2 n={6}>Major constraints</H2>
        <table className="keep w-full text-[11px]"><tbody>{r.constraints.map((c) => <tr key={c.ref} className="border-b border-slate-200"><td className="py-1 pr-2 font-mono">{c.ref}</td><td className="pr-2">{c.text}</td><td className="whitespace-nowrap text-slate-600">{c.date}</td></tr>)}</tbody></table>

        <H2 n={7}>Recovery recommendations</H2>
        <table className="w-full text-[11px]">
          <thead><tr className="border-b border-slate-400 text-left text-[10px] uppercase tracking-wider text-slate-500"><th className="py-1">Measure</th><th>Status</th><th className="text-right">Gain alone</th><th>Key assumption / blocker</th></tr></thead>
          <tbody>{r.recommendations.map((x) => (
            <tr key={x.id} className="keep border-b border-slate-200 align-top"><td className="py-1 pr-2"><span className="font-mono">{x.id}</span> {x.title}</td><td className="whitespace-nowrap">{x.applied ? 'Applied' : x.feasible ? 'Available' : 'Blocked'}</td><td className="text-right font-mono">{x.gain === null ? '—' : `${x.gain} wd`}</td><td className="pl-2 text-slate-600">{x.note}</td></tr>
          ))}</tbody>
        </table>
        {an.measures.some((x) => x.applied) && <p className="mt-1.5">Combined recovery scenario: completion {f(an.recovery.projectFinish)} ({an.unmitigated.projectFinish - an.recovery.projectFinish} wd recovered; {an.recovery.projectFinish <= an.contractIdx ? `${an.contractIdx - an.recovery.projectFinish} wd margin to contract` : `${an.recovery.projectFinish - an.contractIdx} wd beyond contract`}).</p>}

        <H2 n={8}>Management decisions required</H2>
        <ol className="list-decimal space-y-1.5 pl-5">{r.decisions.map((d, i) => <li key={i}>{d}</li>)}</ol>

        <footer className="mt-8 border-t border-slate-300 pt-3 text-[10px] leading-relaxed text-slate-500">
          Prepared with BEFORE THE DELAY — an independent professional case study by Abdulaziz Alotaibi. This report uses fictional railway project data in a simulated demonstration environment. It is not affiliated with SYSTRA or any railway operator, and its outputs are illustrative rather than validated forecasts. Dates are calculated by a deterministic CPM engine on the {an.cal.def.name} calendar.
        </footer>
      </article>
    </div>
  );
}
