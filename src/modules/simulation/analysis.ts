import type { CalendarDef, ScheduleResult } from '@/types';
import { WorkCalendar } from '../scheduling/calendar';
import { weightedPct, plannedPctAt } from '../scheduling/progress';
import { assessReadiness, readinessIndex, type ActivityReadiness } from '../readiness/readiness';
import { RECOVERY_MEASURES, evaluatePrereqs, type PrereqResult, type RecoveryMeasure } from '../recovery/catalog';
import { applyAction, checkAction, type ActionCheck } from '../recovery/actions';
import {
  applyScenarioDelays, emptyMods, runBaseline, runForecast, runReported,
  type Adjustment, type ForecastMods, type ProjectData, type ScenarioInputs,
} from './engine';

export interface MeasureEvaluation {
  measure: RecoveryMeasure;
  feasible: boolean;
  prereqs: PrereqResult[];
  /** Working days gained at completion when applied ALONE to the scenario without intervention. */
  standaloneGain: number | null;
  /** Already in the action plan. */
  inPlan: boolean;
}

export interface ActionEvaluation extends ActionCheck {
  applied: boolean;
  /** Completion gain when this action alone is added to the scenario without intervention. */
  standaloneGain: number | null;
  /** Completion lost if this action were removed from the full recovery plan. */
  marginalGain: number | null;
}

export type ScheduleKey = 'baseline' | 'forecast' | 'unmitigated' | 'recovery' | 'reported';

export interface MilestoneRow {
  id: string;
  dates: Record<ScheduleKey, string>;
  /** Working days vs baseline (+ = late). */
  variance: Record<ScheduleKey, number>;
  float: Record<ScheduleKey, number | null>;
}

export interface Analysis {
  data: ProjectData;
  cal: WorkCalendar;
  inputs: ScenarioInputs;
  D: number;
  /** Immutable baseline (no progress). */
  baseline: ScheduleResult;
  /** The contractor's statused programme (reference). */
  reported: ScheduleResult;
  /** Current forecast: statused network + verified progress + constraints, no scenario levers. */
  forecast: ScheduleResult;
  /** Scenario without intervention: current forecast + scenario delays. */
  unmitigated: ScheduleResult;
  /** Scenario with recovery: scenario + feasible recovery actions. */
  recovery: ScheduleResult;
  adjustments: Record<'forecast' | 'unmitigated' | 'recovery', Adjustment[]>;
  flags: Adjustment[];
  readiness: Record<string, ActivityReadiness>;
  metrics: {
    planned: number;
    reported: number;
    physical: number;
    eri: number;
    /** Reported − planned, percentage points (negative = behind plan). */
    progressVariance: number;
    /** Reported − verified physical, percentage points. */
    progressGap: number;
  };
  measures: MeasureEvaluation[];
  actions: ActionEvaluation[];
  milestones: MilestoneRow[];
  contractIdx: number;
  finish: Record<ScheduleKey, string>;
  finishIdx: Record<ScheduleKey, number>;
  /** True if the scenario levers change anything. */
  hasScenario: boolean;
}

export function leverMods(data: ProjectData, inputs: ScenarioInputs): ForecastMods {
  const mods = emptyMods(inputs.resourceAvailability);
  applyScenarioDelays(data, inputs, mods);
  return mods;
}

export function analyze(data: ProjectData, calendar: CalendarDef, inputs: ScenarioInputs): Analysis {
  const cal = new WorkCalendar(calendar, data.meta.startDate);
  const D = cal.indexOnOrAfter(data.meta.dataDate);
  const ctx = { data, inputs };
  const baseline = runBaseline(data, cal);
  const reported = runReported(data, cal);
  const fc = runForecast(data, cal, emptyMods(100));
  const um = runForecast(data, cal, leverMods(data, inputs));

  /* Recovery actions */
  const checks = inputs.actions.map((a) => checkAction(a, ctx, cal, um.schedule));
  const applicable = checks.filter((c) => c.active && c.feasible);
  const withActions = (list: ActionCheck[]) => {
    const mods = leverMods(data, inputs);
    for (const c of list) applyAction(c.action, mods, ctx, cal, um.schedule);
    return runForecast(data, cal, mods);
  };
  const rc = withActions(applicable);
  const actions: ActionEvaluation[] = checks.map((c) => {
    const applied = c.active && c.feasible;
    if (!c.feasible) return { ...c, applied, standaloneGain: null, marginalGain: null };
    const alone = withActions([c]).schedule.projectFinish;
    const without = applied ? withActions(applicable.filter((x) => x !== c)).schedule.projectFinish : rc.schedule.projectFinish;
    return { ...c, applied, standaloneGain: um.schedule.projectFinish - alone, marginalGain: applied ? without - rc.schedule.projectFinish : null };
  });

  /* Library of options (for adding to the plan) */
  // The recovery library is written for the demonstration network; it is not offered for imported schedules.
  const library = data.source === 'p6' ? [] : RECOVERY_MEASURES;
  const measures: MeasureEvaluation[] = library.map((m) => {
    const { results, feasible } = evaluatePrereqs(m, ctx);
    let gain: number | null = null;
    if (feasible) {
      const mods = leverMods(data, inputs);
      m.apply(mods, ctx);
      gain = um.schedule.projectFinish - runForecast(data, cal, mods).schedule.projectFinish;
    }
    return { measure: m, feasible, prereqs: results, standaloneGain: gain, inPlan: inputs.actions.some((a) => a.kind === 'technical-measure' && a.relatedRef === m.id && a.status !== 'Rejected') };
  });

  const readiness = assessReadiness(data, cal, reported, fc.schedule);
  const acts = data.activities;
  const planned = plannedPctAt(acts, baseline, D);
  const rep = weightedPct(acts, (a) => a.reportedPct);
  const phy = weightedPct(acts, (a) => a.physicalPct);
  const eri = readinessIndex(acts, readiness) ?? 100;

  const S: Record<ScheduleKey, ScheduleResult> = { baseline, reported, forecast: fc.schedule, unmitigated: um.schedule, recovery: rc.schedule };
  const keys = Object.keys(S) as ScheduleKey[];
  const map = <T,>(f: (k: ScheduleKey) => T) => Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<ScheduleKey, T>;
  const milestones: MilestoneRow[] = acts.filter((a) => a.keyMilestone).map((a) => ({
    id: a.id,
    dates: map((k) => cal.dateOf(S[k].byId[a.id].es)),
    variance: map((k) => S[k].byId[a.id].es - baseline.byId[a.id].es),
    float: map((k) => S[k].byId[a.id].totalFloat),
  }));

  const { handoverDelay: h, approvalDelay: ap, procurementDelay: p } = inputs;
  return {
    data, cal, inputs, D, baseline, reported,
    forecast: fc.schedule, unmitigated: um.schedule, recovery: rc.schedule,
    adjustments: { forecast: fc.built.adjustments, unmitigated: um.built.adjustments, recovery: rc.built.adjustments },
    flags: fc.built.flags,
    readiness,
    metrics: { planned, reported: rep, physical: phy, eri, progressVariance: rep - planned, progressGap: rep - phy },
    measures, actions, milestones,
    contractIdx: cal.indexOnOrAfter(data.meta.contractCompletion),
    finish: map((k) => cal.dateOf(S[k].projectFinish)),
    finishIdx: map((k) => S[k].projectFinish),
    hasScenario: !!(h.days || ap.days || p.days || inputs.resourceAvailability !== 100),
  };
}
