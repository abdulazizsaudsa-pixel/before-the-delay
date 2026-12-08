import type { Discipline } from '@/types';
import type { Analysis } from '../simulation/analysis';
import type { Risk } from '../risk/rules';
import { plannedPctAt, weightedPct } from '../scheduling/progress';
import { readinessIndex } from '../readiness/readiness';

export interface DisciplineRow {
  discipline: Discipline;
  planned: number;
  reported: number;
  physical: number;
  readiness: number | null;
  spi: number | null; // physical / planned (schedule performance proxy)
  openActivities: number;
  criticalActivities: number;
}

export function disciplineBreakdown(an: Analysis): DisciplineRow[] {
  const groups = new Map<Discipline, typeof an.data.activities>();
  for (const a of an.data.activities) if (a.weight > 0) (groups.get(a.discipline) ?? groups.set(a.discipline, []).get(a.discipline)!).push(a);
  return [...groups.entries()].map(([discipline, acts]) => {
    const planned = plannedPctAt(acts, an.baseline, an.D);
    const physical = weightedPct(acts, (a) => a.physicalPct);
    return {
      discipline,
      planned,
      reported: weightedPct(acts, (a) => a.reportedPct),
      physical,
      readiness: readinessIndex(an.data.activities, an.readiness, (a) => a.discipline === discipline),
      spi: planned > 0.5 ? physical / planned : null,
      openActivities: acts.filter((a) => !a.actualFinish).length,
      criticalActivities: acts.filter((a) => an.unmitigated.byId[a.id].critical && !a.actualFinish).length,
    };
  });
}

export type Health = 'Green' | 'Amber' | 'Red';

export function scheduleHealth(an: Analysis, which: 'reported' | 'unmitigated' | 'recovery'): { health: Health; reason: string } {
  const s = an[which];
  const vsContract = s.projectFinish - an.contractIdx;
  const vsBase = s.projectFinish - an.baseline.projectFinish;
  if (vsContract > 0) return { health: 'Red', reason: `Completion ${vsContract} wd beyond contractual date` };
  if (vsBase > 10 || (which !== 'reported' && an.metrics.eri < 70)) return { health: 'Amber', reason: `Completion ${vsBase} wd behind baseline; ${-vsContract} wd margin to contract` };
  return { health: 'Green', reason: `Completion within ${Math.max(0, vsBase)} wd of baseline` };
}

export interface ReportContent {
  generated: string;
  scenarioLabel: string;
  health: { reported: ReturnType<typeof scheduleHealth>; scenario: ReturnType<typeof scheduleHealth>; recovery: ReturnType<typeof scheduleHealth> };
  summary: string[];
  cpChange: { entered: string[]; left: string[]; reported: string[]; scenario: string[]; recovery: string[] };
  topRisks: Risk[];
  constraints: { ref: string; text: string; date: string }[];
  recommendations: { id: string; title: string; gain: number | null; feasible: boolean; applied: boolean; note: string }[];
  decisions: string[];
}

export function buildReport(an: Analysis, risks: Risk[]): ReportContent {
  const { inputs, cal } = an;
  const f = (i: number) => cal.dateOf(i);
  const levers: string[] = [];
  if (inputs.handoverDelay.days) levers.push(`${inputs.handoverDelay.activityId} handover +${inputs.handoverDelay.days} wd`);
  if (inputs.approvalDelay.days) levers.push(`${inputs.approvalDelay.targetId} approval +${inputs.approvalDelay.days} wd`);
  if (inputs.procurementDelay.days) levers.push(`${inputs.procurementDelay.packageId} delivery +${inputs.procurementDelay.days} wd`);
  if (inputs.resourceAvailability !== 100) levers.push(`installation crews at ${inputs.resourceAvailability}%`);
  const applied = an.measures.filter((m) => m.applied);
  const scenarioLabel = `${levers.length ? levers.join('; ') : 'Current status, no additional delay'}${applied.length ? ` · Recovery: ${applied.map((m) => m.measure.id).join(', ')}` : ' · No recovery measures applied'}`;

  const rep = an.reported.criticalPath, sc = an.unmitigated.criticalPath, rc = an.recovery.criticalPath;
  const entered = sc.filter((x) => !rep.includes(x));
  const left = rep.filter((x) => !sc.includes(x));
  const m = an.metrics;
  const crit = risks.filter((r) => r.severity === 'Critical');
  const summary = [
    `Reported progress is ${m.reported.toFixed(1)}% against ${m.planned.toFixed(1)}% planned; verified physical progress is ${m.physical.toFixed(1)}%. The Execution Readiness Index for the next ${an.data.meta.lookAheadDays} working days is ${m.eri.toFixed(0)}%, ${m.readinessGap > 0 ? `${m.readinessGap.toFixed(0)} points below` : 'above'} reported progress.`,
    `The contractor's statused programme forecasts completion on ${f(an.reported.projectFinish)} (${an.reported.projectFinish - an.baseline.projectFinish} wd vs baseline). When procurement, interface and access constraints and verified progress are linked into the network, completion moves to ${f(an.forecast.projectFinish)}${an.unmitigated.projectFinish !== an.forecast.projectFinish ? `, and to ${f(an.unmitigated.projectFinish)} in the selected scenario` : ''} — ${an.unmitigated.projectFinish > an.contractIdx ? `${an.unmitigated.projectFinish - an.contractIdx} wd beyond` : `${an.contractIdx - an.unmitigated.projectFinish} wd inside`} the contractual date of ${an.data.meta.contractCompletion}.`,
    applied.length
      ? `With ${applied.length} recovery measure(s) applied, completion is forecast on ${f(an.recovery.projectFinish)}, recovering ${an.unmitigated.projectFinish - an.recovery.projectFinish} wd${an.recovery.projectFinish <= an.contractIdx ? ' and restoring the contractual date' : '; the contractual date is still not achieved'}.`
      : `No recovery measures are applied in this scenario.`,
    `${risks.length} emerging risks were detected (${crit.length} critical). The driving constraint is ${sc.slice(0, 3).join(' → ')}.`,
  ];

  const constraints = [
    ...an.data.procurement.filter((p) => p.acceptance !== 'Accepted').map((p) => ({ ref: p.id, text: `${p.package}: ${p.acceptance}${p.inspection === 'NCR Raised' ? ' (NCR raised)' : ''}`, date: p.actualDelivery ? `Delivered ${p.actualDelivery}` : `Forecast ${p.forecastDelivery}` })),
    ...an.data.interfaces.filter((i) => i.status !== 'Agreed' && i.status !== 'Closed').map((i) => ({ ref: i.id, text: i.description, date: `Forecast ${i.forecastResolution} (req. ${i.requiredBy})` })),
    ...an.data.constraints.filter((c) => c.status !== 'Resolved').map((c) => ({ ref: c.id, text: `${c.kind}: ${c.description}`, date: `Release ${c.forecastRelease}` })),
  ];

  const recommendations = an.measures
    .filter((x) => !x.feasible || (x.standaloneGain ?? 0) > 0 || x.selected)
    .sort((a, b) => Number(b.applied) - Number(a.applied) || (b.standaloneGain ?? -1) - (a.standaloneGain ?? -1))
    .map((x) => ({
      id: x.measure.id, title: x.measure.title, gain: x.standaloneGain, feasible: x.feasible, applied: x.applied,
      note: x.feasible ? x.measure.assumptions[0] : `Not feasible: ${x.prereqs.filter((p) => !p.met).map((p) => p.label).join('; ')}`,
    }));

  const decisions: string[] = [];
  if (an.unmitigated.projectFinish > an.contractIdx && !applied.length) decisions.push(`Instruct a formal recovery programme: the constraint-aware forecast (${f(an.unmitigated.projectFinish)}) exceeds the contractual completion date.`);
  for (const r of crit.filter((r) => r.rule === 'R01-PROGRESS-READINESS' || r.rule === 'R02-HANDOVER').slice(0, 2)) decisions.push(`${r.id}: ${r.recommendedAction}`);
  for (const x of applied) decisions.push(`Approve ${x.measure.id} — ${x.measure.title}. Accept introduced risk: ${x.measure.introducedRisks[0].toLowerCase()}.`);
  for (const x of an.measures.filter((y) => !y.feasible)) decisions.push(`Unlock ${x.measure.id} (${x.measure.title}) by resolving: ${x.prereqs.filter((p) => !p.met).map((p) => p.label).join('; ')}.`);

  return {
    generated: an.data.meta.dataDate,
    scenarioLabel,
    health: { reported: scheduleHealth(an, 'reported'), scenario: scheduleHealth(an, 'unmitigated'), recovery: scheduleHealth(an, 'recovery') },
    summary,
    cpChange: { entered, left, reported: rep, scenario: sc, recovery: rc },
    topRisks: risks.slice(0, 8),
    constraints,
    recommendations,
    decisions,
  };
}
