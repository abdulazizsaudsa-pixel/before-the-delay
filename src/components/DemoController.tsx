'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useApp } from '@/state/AppState';
import type { Analysis } from '@/modules/simulation/analysis';
import type { Risk } from '@/modules/risk/rules';
import { DEFAULT_INPUTS, type ScenarioInputs } from '@/modules/simulation/engine';
import { fmtDate } from '@/utils/format';
import { cx } from '@/utils/format';

/** Demo storyline. Narratives are computed from the live analysis — no canned numbers. */
interface Step {
  route: string;
  title: string;
  focus?: string; // element id to highlight
  inputs?: (p: ScenarioInputs) => ScenarioInputs;
  risk?: (r: Risk[]) => string | null;
  node?: string;
  text: (an: Analysis, risks: Risk[]) => string;
}

export const DEMO_RECOVERY = ['RM-01', 'RM-03', 'RM-08', 'RM-05'];

const STEPS: Step[] = [
  {
    route: '/', title: 'The project looks healthy', focus: 'kpi-row', inputs: () => DEFAULT_INPUTS,
    text: (an) => `The monthly report shows ${an.metrics.reported.toFixed(1)}% complete against ${an.metrics.planned.toFixed(1)}% planned, and the contractor's statused programme forecasts Revenue Service Readiness on ${fmtDate(an.finish.reported)} — inside the contractual date of ${fmtDate(an.data.meta.contractCompletion)}. On paper: a minor, recoverable slip.`,
  },
  {
    route: '/', title: 'Progress ≠ readiness', focus: 'readiness-gap',
    text: (an) => `Before The Delay measures readiness from prerequisites, not claims. Only ${an.metrics.eri.toFixed(0)}% of the work fronts due in the next ${an.data.meta.lookAheadDays} working days can actually start. Linking those constraints into the network moves completion to ${fmtDate(an.finish.forecast)} — ${an.forecast.projectFinish - an.reported.projectFinish} working days later than reported.`,
  },
  {
    route: '/risks/', title: 'Open the Hidden Risk Detector', focus: 'risk-summary',
    text: (_an, risks) => `Ten deterministic rules scan the schedule and the constraint registers. ${risks.length} risks are detected — ${risks.filter((r) => r.severity === 'Critical').length} critical — each traceable to an activity, register item and the values that triggered it.`,
  },
  {
    route: '/risks/', title: 'A civil handover constraint', focus: 'risk-detail',
    risk: (rs) => rs.find((r) => r.rule === 'R02-HANDOVER' && r.activityId === 'A4110')?.id ?? null,
    text: (an, risks) => {
      const s = an.unmitigated.byId.A4110;
      const fit = an.data.activities.find((a) => a.id === 'A4010')!;
      const r = risks.find((x) => x.rule === 'R02-HANDOVER' && x.activityId === 'A4110');
      return `NE2 equipment-room handover (A4110) is forecast to finish ${fmtDate(an.cal.finishDateOf(s.ef, s.es))}. The fit-out is reported at ${fit.reportedPct}% but verified at ${fit.physicalPct}%, the roof rework (SC-01) keeps rooms dusty and IF-001 is open. ${r ? `${r.evidence.length} systems activities planned to start earlier are blocked.` : ''}`;
    },
  },
  {
    route: '/dependencies/', title: 'Trace the dependency chain', focus: 'network', node: 'A4110',
    text: (an) => `Selecting A4110 highlights every downstream activity: signalling, telecom, PSD, SCADA, static and dynamic testing, IST, trial running and Revenue Service. The critical chain now runs ${an.unmitigated.criticalPath.slice(0, 4).join(' → ')} …`,
  },
  {
    route: '/simulator/', title: 'Simulate a further handover slip', focus: 'sim-results',
    inputs: (p) => ({ ...p, handoverDelay: { activityId: 'A4110', days: 20 }, recoveryMeasures: [] }),
    text: (an) => `A further 20 working-day slip on the NE2 handover is pushed through the CPM network (forward and backward pass — not a multiplier). Revenue Service Readiness moves to ${fmtDate(an.finish.unmitigated)}, ${Math.max(0, an.unmitigated.projectFinish - an.contractIdx)} wd beyond contract completion.`,
  },
  {
    route: '/recovery/', title: 'Apply a recovery strategy', focus: 'recovery-measures',
    inputs: (p) => ({ ...p, recoveryMeasures: DEMO_RECOVERY }),
    text: (an) => `The strategy attacks the driving constraint: sectional handover of priority rooms, temporary dust control, expedited Lot 2 shipment and zone-based static testing. ${an.measures.filter((m) => m.applied).length} measures pass their prerequisite checks; RM-07 is refused because IF-002 is not agreed.`,
  },
  {
    route: '/simulator/', title: 'Recalculated outcome', focus: 'scenario-compare',
    text: (an) => `Recalculated: Revenue Service Readiness ${fmtDate(an.finish.recovery)} under recovery versus ${fmtDate(an.finish.unmitigated)} unmitigated — ${an.unmitigated.projectFinish - an.recovery.projectFinish} working days recovered, ${an.recovery.projectFinish <= an.contractIdx ? 'back inside' : 'still beyond'} the contractual date. The Executive Report now reflects this scenario.`,
  },
];

export function DemoController() {
  const { demo, setDemo, analysis, risks, setInputs, setFocusRisk, setFocusNode, openActivity } = useApp();
  const router = useRouter();
  const step = STEPS[demo.step];

  useEffect(() => {
    if (!demo.active || !step) return;
    openActivity(null);
    if (step.inputs) setInputs(step.inputs);
    if (step.node) setFocusNode(step.node);
    router.push(step.route);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo.active, demo.step]);

  // Risk focus depends on the recomputed risk list
  useEffect(() => {
    if (demo.active && step?.risk) setFocusRisk(step.risk(risks));
  }, [demo.active, step, risks, setFocusRisk]);

  // Highlight + scroll the focus element
  useEffect(() => {
    if (!demo.active || !step?.focus) return;
    let el: HTMLElement | null = null;
    const t = setTimeout(() => {
      el = document.getElementById(step.focus!);
      if (el) {
        el.classList.add('demo-focus');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 450);
    return () => { clearTimeout(t); el?.classList.remove('demo-focus'); document.querySelectorAll('.demo-focus').forEach((n) => n.classList.remove('demo-focus')); };
  }, [demo.active, demo.step, step]);

  if (!demo.active || !step || !analysis) return null;
  const go = (n: number) => setDemo({ active: true, step: Math.max(0, Math.min(STEPS.length - 1, n)) });

  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-3">
      <div className="fade-in w-full max-w-3xl rounded-2xl border border-cyan-500/40 bg-ink-950/95 p-4 shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="num rounded-md bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-200">STEP {demo.step + 1} / {STEPS.length}</span>
          <h3 className="flex-1 text-[14.5px] font-semibold text-white">{step.title}</h3>
          <button className="btn px-2" onClick={() => setDemo({ active: false, step: 0 })} aria-label="Exit demo"><X size={13} /></button>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-300">{step.text(analysis, risks)}</p>
        <div className="mt-3 flex items-center gap-2">
          <div className="flex flex-1 gap-1">
            {STEPS.map((_, i) => <button key={i} aria-label={`Go to step ${i + 1}`} onClick={() => go(i)} className={cx('h-1.5 flex-1 rounded-full transition', i <= demo.step ? 'bg-cyan-400' : 'bg-ink-700')} />)}
          </div>
          <button className="btn" disabled={demo.step === 0} onClick={() => go(demo.step - 1)}><ChevronLeft size={13} /> Back</button>
          {demo.step < STEPS.length - 1 ? (
            <button className="btn btn-primary" onClick={() => go(demo.step + 1)}>Next <ChevronRight size={13} /></button>
          ) : (
            <button className="btn btn-primary" onClick={() => { setDemo({ active: false, step: 0 }); router.push('/report/'); }}>Open report <ChevronRight size={13} /></button>
          )}
        </div>
      </div>
    </div>
  );
}
