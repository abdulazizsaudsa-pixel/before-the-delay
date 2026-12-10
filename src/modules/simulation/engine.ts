import type {
  Activity, CalendarDef, InterfaceItem, NetworkInput, ProcurementPackage, ProjectMeta,
  ReadinessItem, RecoveryAction, Relationship, ScheduleResult, SnetConstraint,
} from '@/types';
import { WorkCalendar } from '../scheduling/calendar';
import { runCPM, statusOf } from '../scheduling/cpm';

/* ========================================================================== */
/* Dataset bundle                                                              */
/* ========================================================================== */

export interface ProjectData {
  meta: ProjectMeta;
  activities: Activity[];
  procurement: ProcurementPackage[];
  interfaces: InterfaceItem[];
  /** Readiness & constraint register (site handover, drawings, permits/access, resources). */
  items: ReadinessItem[];
  facts: Record<string, boolean>;
  /** Working calendar of the project (imported schedules); the demo uses the KSA calendar. */
  calendar?: CalendarDef;
  /** 'p6' = imported from a Primavera P6 .xer file; otherwise the fictional demonstration data. */
  source?: 'demo' | 'p6';
}

/* ========================================================================== */
/* Scenario inputs                                                             */
/* ========================================================================== */

export interface ScenarioInputs {
  /** Civil handover delay: extra working days on a handover activity. */
  handoverDelay: { activityId: string; days: number };
  /** Design / approval delay: slip of an "Approved drawings" item, an interface or a design activity. */
  approvalDelay: { targetId: string; days: number };
  /** Material delivery delay: slip of a package's forecast delivery. */
  procurementDelay: { packageId: string; days: number };
  /** Installation resource availability (% of planned crews). */
  resourceAvailability: number;
  /** Recovery actions; every action not Rejected is part of the recovery scenario. */
  actions: RecoveryAction[];
}

export const DEFAULT_LEVERS: Omit<ScenarioInputs, 'actions'> = {
  handoverDelay: { activityId: 'A4110', days: 0 },
  approvalDelay: { targetId: 'RI-03', days: 0 },
  procurementDelay: { packageId: 'PRC-SIG-02', days: 0 },
  resourceAvailability: 100,
};

/** Activities whose duration is driven by installation crews. */
export function isResourceDriven(a: Activity): boolean {
  if (a.type === 'milestone') return false;
  const phases = ['Signalling Installation', 'Telecommunications Installation', 'SCADA Installation', 'PSD Installation', 'Power Supply Integration'];
  return phases.includes(a.phase) || /fit-out/i.test(a.name);
}

/** Largest duration reduction credited to added resources (diminishing returns / congestion). */
export const MAX_CRASH = 0.3;

/* ========================================================================== */
/* Forecast levers                                                             */
/* ========================================================================== */

/** All adjustments to the statused network, collected before it is built (explainability). */
export interface ForecastMods {
  procShift: Record<string, number>; // wd added to a package's forecast delivery
  acceptanceDays: Record<string, number>; // override of remaining acceptance days
  ifShift: Record<string, number>; // wd added to an interface's forecast resolution
  itemShift: Record<string, number>; // wd added to a register item's due date
  /** Absolute "cleared by" working-day index from recovery actions (register / procurement / interface ref). */
  clearBy: Record<string, number>;
  extraDuration: Record<string, number>;
  durationFactor: Record<string, number>;
  /** Added crews from recovery actions: duration factor applied to work after the crew arrives. */
  crew: Record<string, { factor: number; before: number; ref: string }>;
  logic: Record<string, Relationship[]>;
  resourceAvailability: number;
}

export function emptyMods(resourceAvailability = 100): ForecastMods {
  return { procShift: {}, acceptanceDays: {}, ifShift: {}, itemShift: {}, clearBy: {}, extraDuration: {}, durationFactor: {}, crew: {}, logic: {}, resourceAvailability };
}

export type AdjustmentKind = 'physical' | 'procurement' | 'interface' | 'register' | 'scenario' | 'resources' | 'recovery' | 'logic';

/** One line of the engine's audit trail (structured so it can be shown in any language). */
export interface Adjustment {
  activityId: string;
  kind: AdjustmentKind;
  ref: string; // source reference (activity, register item, package, interface, action)
  from?: number | string;
  to?: number | string;
  date?: string;
}

export interface BuiltNetwork {
  input: NetworkInput;
  adjustments: Adjustment[];
  /** Constraints that could not be applied as logic (activity already in progress). */
  flags: Adjustment[];
}

/* ========================================================================== */
/* Network builder                                                             */
/* ========================================================================== */

/**
 * CONSTRAINT-AWARE FORECAST NETWORK
 *
 * Starts from the statused programme and makes hidden conditions explicit:
 *  1. In-progress remaining duration = max(statused remaining, ⌈OD × (1 − verified physical %)⌉)
 *     — assumes remaining physical work proceeds at the planned production rate.
 *  2. Resource availability scales resource-driven durations inversely; recovery crews
 *     reduce them (bounded by MAX_CRASH).
 *  3. Procurement: installation cannot start before equipment is delivered, accepted and
 *     staged → start-no-earlier-than (SNET) on the installation activities.
 *  4. Interfaces that block start and are not Agreed/Closed → SNET at forecast resolution.
 *  5. Register items (site handover, drawings, permits/access, resources) that are not
 *     Ready → SNET at their due date.
 *  6. Recovery actions can bring a constraint's clearance forward (never before the data date).
 * Constraints act only on NOT-STARTED activities. For in-progress work they are flagged:
 * the engine cannot know which part of the remaining scope is affected.
 */
export function buildForecastNetwork(data: ProjectData, cal: WorkCalendar, mods: ForecastMods): BuiltNetwork {
  const D = cal.indexOnOrAfter(data.meta.dataDate);
  const adjustments: Adjustment[] = [];
  const flags: Adjustment[] = [];
  const durationOverride: Record<string, number> = {};
  const snet: SnetConstraint[] = [];
  const byId = new Map(data.activities.map((a) => [a.id, a]));
  const cleared = (ref: string, idx: number) => (mods.clearBy[ref] !== undefined ? Math.max(D, Math.min(idx, mods.clearBy[ref])) : idx);

  /* 1–2 durations */
  for (const a of data.activities) {
    const st = statusOf(a, true);
    if (st === 'Completed' || a.type === 'milestone') continue;
    let dur = st === 'In Progress' ? a.remainingDuration : a.originalDuration;
    if (st === 'In Progress') {
      const physRem = Math.ceil(a.originalDuration * (1 - a.physicalPct / 100));
      if (physRem > dur) {
        adjustments.push({ activityId: a.id, kind: 'physical', ref: a.id, from: dur, to: physRem });
        dur = physRem;
      }
    }
    if (isResourceDriven(a) && mods.resourceAvailability !== 100) {
      const adj = Math.ceil((dur * 100) / Math.max(10, mods.resourceAvailability));
      if (adj !== dur) adjustments.push({ activityId: a.id, kind: 'resources', ref: `${mods.resourceAvailability}%`, from: dur, to: adj });
      dur = adj;
    }
    const f = mods.durationFactor[a.id];
    if (f !== undefined && f !== 1) {
      const adj = Math.max(1, Math.ceil(dur * Math.max(1 - MAX_CRASH, f)));
      adjustments.push({ activityId: a.id, kind: 'recovery', ref: 'crew', from: dur, to: adj });
      dur = adj;
    }
    const c = mods.crew[a.id];
    if (c && c.factor < 1) {
      const before = Math.min(dur, Math.max(0, c.before));
      const adj = before + Math.ceil((dur - before) * Math.max(1 - MAX_CRASH, c.factor));
      if (adj !== dur) adjustments.push({ activityId: a.id, kind: 'recovery', ref: c.ref, from: dur, to: adj });
      dur = adj;
    }
    const extra = mods.extraDuration[a.id];
    if (extra) {
      adjustments.push({ activityId: a.id, kind: 'scenario', ref: a.id, from: dur, to: dur + extra });
      dur += extra;
    }
    durationOverride[a.id] = dur;
  }

  const addSnet = (actId: string, index: number, ref: string, kind: AdjustmentKind) => {
    const a = byId.get(actId);
    if (!a) return;
    const st = statusOf(a, true);
    if (st === 'Completed') return;
    if (st === 'In Progress') {
      if (index > D) flags.push({ activityId: actId, kind, ref, date: cal.dateOf(index) });
      return;
    }
    snet.push({ activityId: actId, index, source: ref });
    adjustments.push({ activityId: actId, kind, ref, date: cal.dateOf(index) });
  };
  /** In-progress work that cannot finish before a constraint clears (design / ICD activities). */
  const extendTo = (actId: string, idx: number, ref: string, kind: AdjustmentKind) => {
    const need = idx + 1 - D;
    if (need > (durationOverride[actId] ?? 0)) {
      adjustments.push({ activityId: actId, kind, ref, from: durationOverride[actId], to: need, date: cal.dateOf(idx) });
      durationOverride[actId] = need;
    }
  };

  /* 3 — procurement */
  for (const p of data.procurement) {
    if (p.acceptance === 'Accepted') continue;
    const delivered = !!p.actualDelivery;
    const deliveryIdx = delivered ? cal.indexOnOrAfter(p.actualDelivery!) : cal.indexOnOrAfter(p.forecastDelivery) + (mods.procShift[p.id] ?? 0);
    const accDays = mods.acceptanceDays[p.id] ?? p.acceptanceDaysRemaining;
    const ready = cleared(p.id, Math.max(deliveryIdx, delivered ? D : deliveryIdx) + accDays);
    const availIdx = ready + p.stagingDays;
    const sup = byId.get(p.supplyActivity);
    if (!delivered && sup && statusOf(sup, true) === 'In Progress') extendTo(sup.id, Math.min(deliveryIdx, ready), p.id, 'procurement');
    for (const id of p.installActivities) addSnet(id, availIdx, p.id, 'procurement');
  }

  /* 4 — interfaces */
  for (const i of data.interfaces) {
    if (!i.blocksStart || i.status === 'Agreed' || i.status === 'Closed') continue;
    const idx = cleared(i.id, cal.indexOnOrAfter(i.forecastResolution) + (mods.ifShift[i.id] ?? 0));
    for (const id of i.affectedActivities) {
      const a = byId.get(id);
      if (a && statusOf(a, true) === 'In Progress') extendTo(id, idx, i.id, 'interface');
      else addSnet(id, idx, i.id, 'interface');
    }
  }

  /* 5 — readiness register */
  for (const r of data.items) {
    if (r.status === 'Ready') continue;
    const idx = cleared(r.id, Math.max(D, cal.indexOnOrAfter(r.dueDate)) + (mods.itemShift[r.id] ?? 0));
    for (const id of r.activityIds) addSnet(id, idx, r.id, 'register');
  }

  /* logic revisions */
  for (const id of Object.keys(mods.logic)) adjustments.push({ activityId: id, kind: 'logic', ref: id, to: mods.logic[id].map(fmtRel).join(', ') });

  return { input: { activities: data.activities, durationOverride, logicOverride: mods.logic, snet, useProgress: true }, adjustments, flags };
}

export function fmtRel(r: Relationship): string {
  return `${r.pred} ${r.type}${r.lag ? (r.lag > 0 ? '+' : '') + r.lag : ''}`;
}

/** Map scenario delay levers onto ForecastMods. */
export function applyScenarioDelays(data: ProjectData, inputs: ScenarioInputs, mods: ForecastMods): void {
  const { handoverDelay: h, approvalDelay: a, procurementDelay: p } = inputs;
  if (h.days) mods.extraDuration[h.activityId] = (mods.extraDuration[h.activityId] ?? 0) + h.days;
  if (a.days) {
    if (data.items.some((x) => x.id === a.targetId)) mods.itemShift[a.targetId] = (mods.itemShift[a.targetId] ?? 0) + a.days;
    else if (data.interfaces.some((x) => x.id === a.targetId)) mods.ifShift[a.targetId] = (mods.ifShift[a.targetId] ?? 0) + a.days;
    else mods.extraDuration[a.targetId] = (mods.extraDuration[a.targetId] ?? 0) + a.days;
  }
  if (p.days) mods.procShift[p.packageId] = (mods.procShift[p.packageId] ?? 0) + p.days;
}

/* ========================================================================== */
/* Runners                                                                     */
/* ========================================================================== */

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
export function makeCalendar(data: ProjectData, def: CalendarDef): WorkCalendar {
  return new WorkCalendar(def, data.meta.startDate);
}
