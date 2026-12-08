import type {
  Activity,
  InterfaceItem,
  NetworkInput,
  ProcurementPackage,
  ProjectMeta,
  Relationship,
  ScheduleResult,
  SiteConstraint,
  SnetConstraint,
} from '@/types';
import { WorkCalendar } from '../scheduling/calendar';
import { runCPM, statusOf } from '../scheduling/cpm';

/* ========================================================================== */
/* Scenario inputs                                                            */
/* ========================================================================== */

export interface ScenarioInputs {
  /** Civil handover delay: extra working days on a handover activity. */
  handoverDelay: { activityId: string; days: number };
  /** Engineering approval delay: slip of an approval constraint / interface / design activity. */
  approvalDelay: { targetId: string; days: number };
  /** Procurement delivery delay: slip of a package's forecast delivery. */
  procurementDelay: { packageId: string; days: number };
  /** Installation resource availability (% of planned crews). */
  resourceAvailability: number;
  /** Recovery measures selected for the recovery scenario. */
  recoveryMeasures: string[];
}

export const DEFAULT_INPUTS: ScenarioInputs = {
  handoverDelay: { activityId: 'A4110', days: 0 },
  approvalDelay: { targetId: 'SC-03', days: 0 },
  procurementDelay: { packageId: 'PRC-SIG-02', days: 0 },
  resourceAvailability: 100,
  recoveryMeasures: [],
};

/** Activities whose duration is driven by installation crews (resource-driven). */
export function isResourceDriven(a: Activity): boolean {
  if (a.type === 'milestone') return false;
  const phases = [
    'Signalling Installation', 'Telecommunications Installation', 'SCADA Installation',
    'PSD Installation', 'Power Supply Integration',
  ];
  return phases.includes(a.phase) || /fit-out/i.test(a.name);
}

/* ========================================================================== */
/* Project dataset bundle                                                     */
/* ========================================================================== */

export interface ProjectData {
  meta: ProjectMeta;
  activities: Activity[];
  procurement: ProcurementPackage[];
  interfaces: InterfaceItem[];
  constraints: SiteConstraint[];
  facts: Record<string, boolean>;
}

/* ========================================================================== */
/* Forecast modifications (the "levers")                                      */
/* ========================================================================== */

/**
 * All adjustments to the statused network are collected here before the
 * network is built, so every change is explicit and explainable.
 */
export interface ForecastMods {
  procShift: Record<string, number>; // working days added to a package's forecast delivery
  acceptanceDays: Record<string, number>; // override remaining acceptance days per package
  ifShift: Record<string, number>; // working days added to an interface's forecast resolution
  scShift: Record<string, number>; // working days added to a site constraint's forecast release
  extraDuration: Record<string, number>; // working days added to an activity
  durationFactor: Record<string, number>; // multiplicative factor on (remaining) duration
  logic: Record<string, Relationship[]>; // replacement predecessor lists
  resourceAvailability: number;
}

export function emptyMods(resourceAvailability = 100): ForecastMods {
  return {
    procShift: {}, acceptanceDays: {}, ifShift: {}, scShift: {},
    extraDuration: {}, durationFactor: {}, logic: {}, resourceAvailability,
  };
}

/** One line of the engine's audit trail. */
export interface Adjustment {
  activityId: string;
  kind: 'Physical-progress remaining' | 'Procurement' | 'Interface' | 'Site constraint' | 'Scenario delay' | 'Resource availability' | 'Recovery measure';
  source: string;
  detail: string;
}

export interface BuiltNetwork {
  input: NetworkInput;
  adjustments: Adjustment[];
  /** Constraints that cannot be applied as logic (e.g. on activities already in progress). */
  unappliedFlags: Adjustment[];
}

/* ========================================================================== */
/* Network builders                                                           */
/* ========================================================================== */

/**
 * BEFORE THE DELAY forecast network.
 *
 * Starts from the contractor's statused schedule and makes the hidden
 * conditions explicit:
 *   1. Remaining durations of in-progress work are checked against VERIFIED
 *      physical progress: remaining = max(statused remaining, ⌈OD × (1 − physical%)⌉).
 *      Assumption: the remaining physical work proceeds at the planned production rate.
 *   2. Procurement: installation cannot start before equipment is delivered,
 *      accepted and staged → start-no-earlier-than (SNET) on install activities.
 *   3. Interfaces that block start and are not Agreed/Closed → SNET at forecast resolution.
 *   4. Unresolved site constraints (access, permits, approvals) → SNET at forecast release.
 *   5. Scenario levers and recovery measures (via ForecastMods).
 * Constraints only act on NOT-STARTED activities; for in-progress activities
 * they are reported as flags (remaining work is not automatically suspended).
 */
export function buildForecastNetwork(data: ProjectData, cal: WorkCalendar, mods: ForecastMods): BuiltNetwork {
  const D = cal.indexOnOrAfter(data.meta.dataDate);
  const adjustments: Adjustment[] = [];
  const unappliedFlags: Adjustment[] = [];
  const durationOverride: Record<string, number> = {};
  const snet: SnetConstraint[] = [];
  const actById = new Map(data.activities.map((a) => [a.id, a]));

  /* 1 — durations */
  for (const a of data.activities) {
    const st = statusOf(a, true);
    if (st === 'Completed' || a.type === 'milestone') continue;
    let dur = st === 'In Progress' ? a.remainingDuration : a.originalDuration;
    if (st === 'In Progress') {
      const physRem = Math.ceil(a.originalDuration * (1 - a.physicalPct / 100));
      if (physRem > dur) {
        adjustments.push({
          activityId: a.id, kind: 'Physical-progress remaining', source: `${a.id} verified ${a.physicalPct}% vs reported ${a.reportedPct}%`,
          detail: `Remaining duration ${dur} → ${physRem} wd (OD ${a.originalDuration} × (1 − ${a.physicalPct}%))`,
        });
        dur = physRem;
      }
    }
    if (isResourceDriven(a) && mods.resourceAvailability !== 100) {
      const adj = Math.ceil((dur * 100) / Math.max(10, mods.resourceAvailability));
      if (adj !== dur) {
        adjustments.push({
          activityId: a.id, kind: 'Resource availability', source: `Crew availability ${mods.resourceAvailability}%`,
          detail: `Duration ${dur} → ${adj} wd (inversely proportional to crew availability)`,
        });
        dur = adj;
      }
    }
    const f = mods.durationFactor[a.id];
    if (f !== undefined && f !== 1) {
      const adj = Math.max(1, Math.ceil(dur * f));
      adjustments.push({ activityId: a.id, kind: 'Recovery measure', source: 'Acceleration', detail: `Duration ${dur} → ${adj} wd (factor ${f})` });
      dur = adj;
    }
    const extra = mods.extraDuration[a.id];
    if (extra) {
      adjustments.push({ activityId: a.id, kind: 'Scenario delay', source: 'Scenario input', detail: `+${extra} wd added to duration (${dur} → ${dur + extra})` });
      dur += extra;
    }
    durationOverride[a.id] = dur;
  }

  const addSnet = (actId: string, index: number, source: string, kind: Adjustment['kind'], detail: string) => {
    const a = actById.get(actId);
    if (!a) return;
    const st = statusOf(a, true);
    if (st === 'Completed') return;
    if (st === 'In Progress') {
      if (index > D) unappliedFlags.push({ activityId: actId, kind, source, detail: `${detail} — activity already in progress; flagged, not applied as logic` });
      return;
    }
    snet.push({ activityId: actId, index, source });
    adjustments.push({ activityId: actId, kind, source, detail });
  };

  /* 2 — procurement */
  for (const p of data.procurement) {
    if (p.acceptance === 'Accepted') continue;
    const shift = mods.procShift[p.id] ?? 0;
    const delivered = !!p.actualDelivery;
    const deliveryIdx = delivered ? cal.indexOnOrAfter(p.actualDelivery!) : cal.indexOnOrAfter(p.forecastDelivery) + shift;
    const accDays = mods.acceptanceDays[p.id] ?? p.acceptanceDaysRemaining;
    // Acceptance work cannot start before the data date
    const availIdx = Math.max(deliveryIdx, delivered ? D : deliveryIdx) + accDays + p.stagingDays;
    // Supply activity still in progress must finish no earlier than the forecast delivery
    const sup = actById.get(p.supplyActivity);
    if (!delivered && sup && statusOf(sup, true) === 'In Progress') {
      const need = deliveryIdx + 1 - D;
      if (need > (durationOverride[sup.id] ?? 0)) {
        adjustments.push({ activityId: sup.id, kind: 'Procurement', source: `${p.id} forecast delivery${shift ? ` (+${shift} wd scenario)` : ''}`, detail: `Remaining supply duration aligned to forecast delivery ${cal.dateOf(deliveryIdx)}` });
        durationOverride[sup.id] = need;
      }
    }
    for (const id of p.installActivities) {
      addSnet(id, availIdx, `${p.id} ${delivered ? 'acceptance' : 'delivery'}`, 'Procurement',
        `Equipment available ${cal.dateOf(availIdx)} (${delivered ? `delivered ${p.actualDelivery}, ` : `forecast delivery ${cal.dateOf(deliveryIdx)}, `}${accDays} wd acceptance + ${p.stagingDays} wd staging)`);
    }
  }

  /* 3 — interfaces */
  for (const i of data.interfaces) {
    if (!i.blocksStart || i.status === 'Agreed' || i.status === 'Closed') continue;
    const idx = cal.indexOnOrAfter(i.forecastResolution) + (mods.ifShift[i.id] ?? 0);
    for (const id of i.affectedActivities) {
      const a = actById.get(id);
      if (a && statusOf(a, true) === 'In Progress') {
        // An in-progress design/ICD activity cannot finish before the interface closes
        const need = idx + 1 - D;
        if (need > (durationOverride[id] ?? 0)) {
          adjustments.push({ activityId: id, kind: 'Interface', source: i.id, detail: `Remaining duration extended to close with ${i.id} on ${cal.dateOf(idx)}` });
          durationOverride[id] = need;
        }
        continue;
      }
      addSnet(id, idx, i.id, 'Interface', `Cannot start before ${i.id} resolved (forecast ${cal.dateOf(idx)})`);
    }
  }

  /* 4 — site constraints */
  for (const c of data.constraints) {
    if (c.status === 'Resolved') continue;
    const idx = cal.indexOnOrAfter(c.forecastRelease) + (mods.scShift[c.id] ?? 0);
    for (const id of c.affectedActivities) {
      addSnet(id, idx, c.id, 'Site constraint', `Cannot start before ${c.id} (${c.kind}) released — forecast ${cal.dateOf(idx)}`);
    }
  }

  /* 5 — logic changes from recovery measures */
  for (const id of Object.keys(mods.logic)) {
    adjustments.push({ activityId: id, kind: 'Recovery measure', source: 'Logic revision', detail: `Predecessors: ${mods.logic[id].map(fmtRel).join(', ') || 'none'}` });
  }

  return {
    input: { activities: data.activities, durationOverride, logicOverride: mods.logic, snet, useProgress: true },
    adjustments,
    unappliedFlags,
  };
}

export function fmtRel(r: Relationship): string {
  return `${r.pred} ${r.type}${r.lag ? (r.lag > 0 ? '+' : '') + r.lag : ''}`;
}

/* ========================================================================== */
/* Scenario runner                                                            */
/* ========================================================================== */

export interface ScenarioRun {
  key: 'baseline' | 'reported' | 'unmitigated' | 'recovery';
  label: string;
  schedule: ScheduleResult;
  adjustments: Adjustment[];
  unappliedFlags: Adjustment[];
}

/** Map a scenario's delay inputs onto ForecastMods. */
export function applyScenarioDelays(data: ProjectData, inputs: ScenarioInputs, mods: ForecastMods): void {
  const { handoverDelay, approvalDelay, procurementDelay } = inputs;
  if (handoverDelay.days) mods.extraDuration[handoverDelay.activityId] = (mods.extraDuration[handoverDelay.activityId] ?? 0) + handoverDelay.days;
  if (approvalDelay.days) {
    const t = approvalDelay.targetId;
    if (data.constraints.some((c) => c.id === t)) mods.scShift[t] = (mods.scShift[t] ?? 0) + approvalDelay.days;
    else if (data.interfaces.some((i) => i.id === t)) mods.ifShift[t] = (mods.ifShift[t] ?? 0) + approvalDelay.days;
    else mods.extraDuration[t] = (mods.extraDuration[t] ?? 0) + approvalDelay.days;
  }
  if (procurementDelay.days) mods.procShift[procurementDelay.packageId] = (mods.procShift[procurementDelay.packageId] ?? 0) + procurementDelay.days;
}

export function runBaseline(data: ProjectData, cal: WorkCalendar): ScheduleResult {
  return runCPM({ activities: data.activities, useProgress: false }, cal, data.meta.dataDate, data.meta.criticalTolerance);
}

/** The contractor's statused programme: logic + statused remaining durations only. */
export function runReported(data: ProjectData, cal: WorkCalendar): ScheduleResult {
  return runCPM({ activities: data.activities, useProgress: true }, cal, data.meta.dataDate, data.meta.criticalTolerance);
}

export function runForecast(data: ProjectData, cal: WorkCalendar, mods: ForecastMods): { schedule: ScheduleResult; built: BuiltNetwork } {
  const built = buildForecastNetwork(data, cal, mods);
  return { schedule: runCPM(built.input, cal, data.meta.dataDate, data.meta.criticalTolerance), built };
}

export function makeCalendar(data: ProjectData, def: import('@/types').CalendarDef): WorkCalendar {
  return new WorkCalendar(def, data.meta.startDate);
}
