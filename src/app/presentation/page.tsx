'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { PROJECT_DATA, CALENDAR } from '@/data';
import { analyze } from '@/modules/simulation/analysis';
import { DEFAULT_INPUTS } from '@/modules/simulation/engine';
import { detectRisks } from '@/modules/risk/rules';
import { DEMO_RECOVERY } from '@/components/DemoController';
import { fmtDate } from '@/utils/format';
import { SERIES } from '@/utils/colors';

/** Portfolio presentation. Figures come from fixed engine runs (status quo + demo scenario), never hard-coded. */
export default function PresentationPage() {
  const base = useMemo(() => analyze(PROJECT_DATA, CALENDAR, DEFAULT_INPUTS), []);
  const demo = useMemo(() => analyze(PROJECT_DATA, CALENDAR, { ...DEFAULT_INPUTS, handoverDelay: { activityId: 'A4110', days: 20 }, recoveryMeasures: DEMO_RECOVERY }), []);
  const risks = useMemo(() => detectRisks(base), [base]);
  const [i, setI] = useState(0);
  const m = base.metrics;

  const slides: { k: string; body: ReactNode }[] = [
    { k: 'Title', body: (
      <div className="flex h-full flex-col justify-center">
        <div className="text-[13px] font-semibold uppercase tracking-[0.3em] text-teal-300">Independent Professional Case Study</div>
        <h1 className="mt-4 text-[64px] font-bold leading-none tracking-tight text-white">BEFORE THE DELAY</h1>
        <p className="mt-3 text-[24px] text-slate-300">Predictive Railway Project Intelligence</p>
        <p className="mt-8 text-[20px] italic text-cyan-200">See the delay before it happens.</p>
        <p className="mt-12 text-[15px] text-slate-400">Abdulaziz Alotaibi · Railway Project Planning, Scheduling, Project Controls & Systems Integration</p>
      </div>) },
    { k: 'The problem', body: (
      <Two title="The problem" lead="Reporting tells management what has already happened.">
        <ul className="space-y-4 text-[19px] text-slate-300">
          <li>• Progress % measures effort claimed, not the conditions needed for the <b className="text-white">next</b> activity.</li>
          <li>• Handover, approvals, deliveries and interfaces live in <b className="text-white">separate registers</b> — outside the programme logic.</li>
          <li>• The programme therefore keeps showing float that no longer exists.</li>
          <li>• By the time slippage appears in the schedule, the cheapest recovery options have expired.</li>
        </ul>
      </Two>) },
    { k: 'The insight', body: (
      <Two title="Reported progress is not readiness" lead={`Fictional demo project, data date ${fmtDate(base.data.meta.dataDate)} — calculated, not illustrated.`}>
        <div className="grid grid-cols-4 gap-4">
          {[['Planned', m.planned, SERIES.planned], ['Reported', m.reported, SERIES.reported], ['Physical', m.physical, SERIES.physical], ['Readiness', m.eri, '#e2e8f0']].map(([k, v, c]) => (
            <div key={k as string} className="rounded-xl border border-line bg-ink-900 p-5"><div className="text-[13px] uppercase tracking-wider text-slate-400">{k}</div><div className="mt-2 font-mono text-[40px] font-semibold" style={{ color: c as string }}>{(v as number).toFixed(0)}%</div></div>
          ))}
        </div>
        <p className="mt-8 text-[20px] leading-relaxed text-slate-300">The contractor’s programme finishes <b className="text-white">{fmtDate(base.finish.reported)}</b>, inside the contract date. Linking verified progress and register constraints into the network moves completion to <b className="text-orange-300">{fmtDate(base.finish.forecast)}</b> — {base.forecast.projectFinish - base.reported.projectFinish} working days of hidden slippage.</p>
      </Two>) },
    { k: 'The solution', body: (
      <Two title="The solution" lead="One calculation engine that connects the schedule to the conditions for executing it.">
        <div className="grid grid-cols-2 gap-4 text-[16px]">
          {[['Executive Intelligence', 'Reported vs physical vs readiness, two versions of completion'], ['Schedule Intelligence', 'CPM-calculated programme, Gantt, float, critical path'], ['Hidden Risk Detector', '10 traceable rules over schedule and registers'], ['Dependency Intelligence', 'Upstream / downstream trace to milestones'], ['Future Impact Simulator', 'Delay levers recalculated through the network'], ['Recovery Planning', 'Measures with prerequisites, assumptions, introduced risks'], ['Interface & Procurement', 'Registers linked to the activities they enable'], ['Executive Report', 'Scenario-specific management report, PDF export']].map(([t, d]) => (
            <div key={t} className="rounded-xl border border-line bg-ink-900 px-4 py-3"><div className="font-semibold text-teal-200">{t}</div><div className="text-slate-400">{d}</div></div>
          ))}
        </div>
      </Two>) },
    { k: 'Methodology', body: (
      <Two title="Methodology" lead="From registers to decisions — every step deterministic and auditable.">
        <div className="flex flex-wrap items-center gap-3 text-[16px]">
          {['Baseline network (immutable)', 'Status: actuals + remaining', 'Verify physical progress', 'Registers → SNET constraints', 'CPM forward / backward pass', 'Readiness & risk rules', 'Scenario & recovery levers', 'Report'].map((s, k, arr) => (
            <span key={s} className="flex items-center gap-3"><span className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-3 py-2 text-cyan-100">{s}</span>{k < arr.length - 1 && <ChevronRight className="text-slate-600" />}</span>
          ))}
        </div>
        <ul className="mt-8 space-y-3 text-[17px] text-slate-300">
          <li>• Readiness scores logic, materials, interfaces and site access for every work front in a {base.data.meta.lookAheadDays}-day look-ahead.</li>
          <li>• Each risk carries the data that triggered it and a resolve-by date = the activity’s late start.</li>
          <li>• Recovery is never assumed: prerequisites are checked against data; mandatory logic cannot be deleted.</li>
        </ul>
      </Two>) },
    { k: 'Scheduling logic', body: (
      <Two title="Scheduling logic" lead={`${base.data.activities.length} activities · ${base.cal.def.name}`}>
        <div className="grid grid-cols-2 gap-6 text-[16px] text-slate-300">
          <div className="space-y-3">
            <p><b className="text-white">Forward pass</b> — ES = max(data date, predecessor-driven start, SNET); EF = ES + duration.</p>
            <p><b className="text-white">Backward pass</b> — LF = min over successors; LS = LF − duration.</p>
            <p><b className="text-white">Float</b> — TF = LF − EF; FF = slack to the earliest successor.</p>
            <p><b className="text-white">Critical path</b> — TF ≤ tolerance, plus the driving chain traced back from completion.</p>
          </div>
          <div className="space-y-3">
            <p><b className="text-white">Progress</b> — actuals fixed; remaining work from data date with retained logic.</p>
            <p><b className="text-white">Verified remaining</b> — max(statused, OD × (1 − physical %)).</p>
            <p><b className="text-white">Relationships</b> — FS primary; SS, FF, SF with lags; preferential vs mandatory logic.</p>
            <p><b className="text-white">Tested</b> — unit tests for propagation, float, critical path, constraints and recovery.</p>
          </div>
        </div>
      </Two>) },
    { k: 'Demonstration', body: (
      <Two title="Demonstration scenario" lead="Eight steps, executable in Demo Mode.">
        <ol className="grid grid-cols-2 gap-x-8 gap-y-3 text-[17px] text-slate-300">
          {['The project appears healthy on reported progress', 'Mismatch: reported progress vs execution readiness', 'Hidden Risk Detector opens', `Civil handover constraint selected (NE2, ${risks.filter((r) => r.rule === 'R02-HANDOVER').length} handover risks)`, 'Dependency Intelligence traces affected systems work', 'Simulator: +20 wd handover slip → milestone impact', 'Recovery strategy applied (prerequisite-checked)', 'Schedule recalculated and compared'].map((s, k) => (
            <li key={s} className="flex gap-3"><span className="font-mono text-teal-300">{k + 1}</span>{s}</li>
          ))}
        </ol>
      </Two>) },
    { k: 'Result', body: (
      <Two title="Result of the demonstration scenario" lead="NE2 handover +20 wd, then recovery strategy RM-01, RM-03, RM-05, RM-08.">
        <div className="grid grid-cols-4 gap-4">
          {[['Baseline', demo.finish.baseline, SERIES.baseline], ['Reported', demo.finish.reported, SERIES.reported], ['Unmitigated', demo.finish.unmitigated, SERIES.unmitigated], ['Recovery', demo.finish.recovery, SERIES.recovery]].map(([k, v, c]) => (
            <div key={k} className="rounded-xl border border-line bg-ink-900 p-5"><div className="flex items-center gap-2 text-[13px] uppercase tracking-wider text-slate-400"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{k}</div><div className="mt-2 font-mono text-[26px] font-semibold text-white">{fmtDate(v)}</div></div>
          ))}
        </div>
        <p className="mt-8 text-[20px] text-slate-300">Contract completion {fmtDate(demo.data.meta.contractCompletion)}. Recovery returns <b className="text-white">{demo.unmitigated.projectFinish - demo.recovery.projectFinish} working days</b>; {demo.recovery.projectFinish <= demo.contractIdx ? 'the contractual date is restored' : 'the contractual date is still at risk'}. One measure (RM-07) is refused because its interface prerequisite is not met.</p>
      </Two>) },
    { k: 'Management value', body: (
      <Two title="Management value" lead="Earlier, cheaper, better-evidenced decisions.">
        <ul className="space-y-4 text-[19px] text-slate-300">
          <li>• <b className="text-white">Earlier warning</b> — slippage visible months before it reaches the reported programme.</li>
          <li>• <b className="text-white">Focus</b> — effort goes to the constraint that drives completion, not the loudest issue.</li>
          <li>• <b className="text-white">Honest recovery</b> — each option shows assumptions, prerequisites and the risks it introduces.</li>
          <li>• <b className="text-white">Traceability</b> — every number links back to an activity or register entry.</li>
        </ul>
        <p className="mt-10 text-[17px] italic text-cyan-200">Demonstrating how a planner thinks — not just what a planner reports.</p>
      </Two>) },
    { k: 'Disclaimer', body: (
      <div className="flex h-full flex-col justify-center">
        <h2 className="text-[40px] font-bold text-white">Thank you</h2>
        <p className="mt-4 text-[18px] text-slate-300">Abdulaziz Alotaibi — Railway Project Planning, Scheduling, Project Controls & Systems Integration</p>
        <p className="mt-10 max-w-3xl rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 text-[15px] leading-relaxed text-amber-50">This application is an independent demonstration built using fictional railway project data. It is not affiliated with SYSTRA or any railway operator, and its outputs are illustrative rather than validated forecasts.</p>
        <Link href="/" className="btn btn-primary mt-8 self-start">Open the application</Link>
      </div>) },
  ];

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') setI((x) => Math.min(slides.length - 1, x + 1));
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [slides.length]);

  return (
    <div className="flex min-h-screen flex-col bg-ink-950">
      <div className="flex items-center justify-between px-6 py-3 text-[12px] text-slate-500">
        <span className="font-bold tracking-[0.2em] text-teal-300">BEFORE THE DELAY</span>
        <span className="num">{i + 1} / {slides.length} · {slides[i].k}</span>
        <Link href="/" className="btn px-2" aria-label="Close presentation"><X size={14} /></Link>
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-4">
        <div key={i} className="fade-in relative aspect-[16/9] w-full max-w-[1280px] overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-ink-900 to-ink-950 p-14 shadow-2xl">
          <div className="absolute left-0 top-0 h-1 bg-gradient-to-r from-teal-400 to-cyan-500" style={{ width: `${((i + 1) / slides.length) * 100}%` }} />
          {slides[i].body}
        </div>
      </div>
      <div className="flex items-center justify-center gap-3 pb-5">
        <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft size={14} /> Previous</button>
        <span className="text-[11px] text-slate-500">← → keys</span>
        <button className="btn btn-primary" disabled={i === slides.length - 1} onClick={() => setI(i + 1)}>Next <ChevronRight size={14} /></button>
      </div>
    </div>
  );
}

function Two({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <h2 className="text-[38px] font-bold tracking-tight text-white">{title}</h2>
      <p className="mt-2 text-[18px] text-teal-200/90">{lead}</p>
      <div className="mt-10 flex-1">{children}</div>
    </div>
  );
}
