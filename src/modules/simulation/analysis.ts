import type { CalendarDef, ScheduleResult } from '@/types';
import { WorkCalendar } from '../scheduling/calendar';
import { weightedPct, plannedPctAt } from '../scheduling/progress';
import { assessReadiness, readinessIndex, type ActivityReadiness } from '../readiness/readiness';
import { RECOVERY_MEASURES, evaluatePrereqs, type PrereqResult, type RecoveryMeasure } from '../recovery/catalog';
import {
  applyScenarioDelays, emptyMods, runBaseline, runForecast, runReported,
  type Adjustment, type ForecastMods, type ProjectData, type ScenarioInputs,
} from './engine';

export interface MeasureEvaluation {
  measure: RecoveryMeasure;
  feasible: boolean;
  prereqs: PrereqResult[];
  /** Working days gained at project completion when applied ALONE to the unmitigated scenario. */
  standaloneGain: number | null;
  selected: boolean;
  applied: boolean; // selected AND feasible
}

export interface MilestoneRow {
  id: string;
  name: string;
  baseline: string;
  reported: string;
  unmitigated: string;
  recovery: string;
  varReported: number; // working days vs baseline (+ = late)
  varUnmitigated: number;
  varRecovery: number;
  tfUnmitigated: number | null;
}

export interface Analysis {
  data: ProjectData;
  cal: WorkCalendar;
  inputs: ScenarioInputs;
  D: number;
  baseline: ScheduleResult;
  reported: ScheduleResult;
  /** Constraint-aware forecast WITHOUT scenario levers (the "truth today"). */
  forecast: ScheduleResult;
  unmitigated: ScheduleResult;
  recovery: ScheduleResult;
  forecastAdjustments: Adjustment[];
  unmitigatedAdjustments: Adjustment[];
  recoveryAdjustments: Adjustment[];
  flags: Adjustment[];
  readiness: Record<string, ActivityReadiness>;
  metrics: {
    planned: number;
    reported: number;
    physical: number;
    eri: number;
    progressGap: number; // reported − physical
    readinessGap: number; // reported − ERI
  };
  measures: MeasureEvaluation[];
  milestones: MilestoneRow[];
  contractIdx: number;
  /** Finish date helpers */
  finish: Record<'baseline' | 'reported' | 'forecast' | 'unmitigated' | 'recovery', string>;
}

/** Build ForecastMods for a scenario: delays + (optionally) recovery measures. */
export function buildMods(data: ProjectData, inputs: ScenarioInputs, measureIds: string[]): { mods: ForecastMods; applied: string[] } {
  const mods = emptyMods(inputs.resourceAvailability);
  applyScenarioDelays(data, inputs, mods);
  const applied: string[] = [];
  for (const id of measureIds) {
    const m = RECOVERY_MEASURES.find((x) => x.id === id);
    if (!m) continue;
    const { feasible } = evaluatePrereqs(m, { data, inputs });
    if (!feasible) continue; // never apply a measure whose prerequisites are not satisfied
    m.apply(mods, { data, inputs });
    applied.push(id);
  }
  return { mods, applied };
}

export function analyze(data: ProjectData, calendar: CalendarDef, inputs: ScenarioInputs): Analysis {
  const cal = new WorkCalendar(calendar, data.meta.startDate);
  const D = cal.indexOnOrAfter(data.meta.dataDate);
  const baseline = runBaseline(data, cal);
  const reported = runReported(data, cal);
  const fc = runForecast(data, cal, emptyMods(100));
  const um = runForecast(data, cal, buildMods(data, inputs, []).mods);
  const rcMods = buildMods(data, inputs, inputs.recoveryMeasures);
  const rc = runForecast(data, cal, rcMods.mods);

  const readiness = assessReadiness(data, cal, reported, fc.schedule);
  const acts = data.activities;
  const planned = plannedPctAt(acts, baseline, D);
  const rep = weightedPct(acts, (a) => a.reportedPct);
  const phy = weightedPct(acts, (a) => a.physicalPct);
  const eri = readinessIndex(acts, readiness) ?? 100;

  const measures: MeasureEvaluation[] = RECOVERY_MEASURES.map((m) => {
    const { results, feasible } = evaluatePrereqs(m, { data, inputs });
    let gain: number | null = null;
    if (feasible) {
      const one = runForecast(data, cal, buildMods(data, inputs, [m.id]).mods).schedule;
      gain = um.schedule.projectFinish - one.projectFinish;
    }
    const selected = inputs.recoveryMeasures.includes(m.id);
    return { measure: m, feasible, prereqs: results, standaloneGain: gain, selected, applied: selected && feasible };
  });

  const msIds = acts.filter((a) => a.keyMilestone).map((a) => a.id);
  const d = (s: ScheduleResult, id: string) => cal.dateOf(s.byId[id].es);
  const milestones: MilestoneRow[] = msIds.map((id) => {
    const a = acts.find((x) => x.id === id)!;
    const b = baseline.byId[id].es;
    return {
      id, name: a.name,
      baseline: d(baseline, id), reported: d(reported, id), unmitigated: d(um.schedule, id), recovery: d(rc.schedule, id),
      varReported: reported.byId[id].es - b, varUnmitigated: um.schedule.byId[id].es - b, varRecovery: rc.schedule.byId[id].es - b,
      tfUnmitigated: um.schedule.byId[id].totalFloat,
    };
  });

  const fin = (s: ScheduleResult) => cal.dateOf(s.projectFinish);
  return {
    data, cal, inputs, D, baseline, reported,
    forecast: fc.schedule, unmitigated: um.schedule, recovery: rc.schedule,
    forecastAdjustments: fc.built.adjustments,
    unmitigatedAdjustments: um.built.adjustments,
    recoveryAdjustments: rc.built.adjustments,
    flags: fc.built.unappliedFlags,
    readiness,
    metrics: { planned, reported: rep, physical: phy, eri, progressGap: rep - phy, readinessGap: rep - eri },
    measures, milestones,
    contractIdx: cal.indexOnOrAfter(data.meta.contractCompletion),
    finish: { baseline: fin(baseline), reported: fin(reported), forecast: fin(fc.schedule), unmitigated: fin(um.schedule), recovery: fin(rc.schedule) },
  };
}
