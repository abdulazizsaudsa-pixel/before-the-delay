/**
 * Core domain types for BEFORE THE DELAY.
 *
 * Time convention used throughout the engine:
 *   Dates are converted to integer WORKING-DAY indices on the project calendar
 *   (index 0 = first working day on/after the project start date).
 *   An activity occupies [ES, EF) — it starts at the beginning of working day ES
 *   and finishes at the end of working day EF − 1. A milestone has ES = EF.
 *   This "exclusive finish" convention keeps every relationship formula additive.
 */

export type Discipline =
  | 'Project Management'
  | 'Civil'
  | 'Architectural'
  | 'Systems'
  | 'Signalling'
  | 'Telecommunications'
  | 'SCADA'
  | 'PSD'
  | 'Power Supply'
  | 'Procurement'
  | 'Testing and Commissioning';

export type Phase =
  | 'Project Mobilization'
  | 'Engineering and Design'
  | 'Civil and Structural Works'
  | 'Station Construction and Handover'
  | 'Systems Procurement'
  | 'Signalling Installation'
  | 'Telecommunications Installation'
  | 'SCADA Installation'
  | 'PSD Installation'
  | 'Power Supply Integration'
  | 'Systems Integration'
  | 'Testing and Commissioning'
  | 'Trial Running'
  | 'Operational Readiness';

/**
 * Relationship types. FS is the primary type used by the dataset; SS / FF / SF are
 * fully supported by the forward and backward passes so the model can grow.
 */
export type RelType = 'FS' | 'SS' | 'FF' | 'SF';

/**
 * Logic nature — a planner distinguishes between:
 *  - 'mandatory'    : physical / technical necessity (can't install before the room exists)
 *  - 'preferential' : resource or sequencing preference (can be changed by resequencing)
 */
export type LogicNature = 'mandatory' | 'preferential';

export interface Relationship {
  pred: string;
  type: RelType;
  lag: number; // working days, may be negative (lead)
  nature: LogicNature;
  note?: string;
}

export type ActivityType = 'task' | 'milestone';

export interface Activity {
  id: string;
  name: string;
  wbs: string;
  phase: Phase;
  discipline: Discipline;
  type: ActivityType;
  /** Baseline (original) duration in working days. Immutable. */
  originalDuration: number;
  predecessors: Relationship[];
  /** Budget weight used for weighted progress (e.g. value in SAR million). */
  weight: number;
  location?: string;
  /** Progress as at the data date. */
  actualStart?: string; // ISO date
  actualFinish?: string; // ISO date
  /** Contractor-reported percent complete (what the monthly report says). */
  reportedPct: number;
  /** Independently verified physical percent complete (measured / inspected quantities). */
  physicalPct: number;
  /** Planner's remaining duration in working days (as statused in the schedule). */
  remainingDuration: number;
  /** Key milestone flag (contractual / management milestones). */
  keyMilestone?: boolean;
  notes?: string;
}

/** Working-day calendar definition. */
export interface CalendarDef {
  name: string;
  /** JS weekday numbers that are working days (0 = Sunday). KSA default: Sun–Thu. */
  workDays: number[];
  /** ISO dates of non-working exceptions (public holidays). */
  holidays: string[];
}

export interface ProjectMeta {
  name: string;
  code: string;
  type: string;
  scope: string;
  client: string;
  contractor: string;
  startDate: string; // ISO
  dataDate: string; // ISO status date
  contractCompletion: string; // ISO — contractual revenue-service date
  currency: string;
  /** Total float at or below this value (working days) is treated as critical. */
  criticalTolerance: number;
  /** Near-critical threshold for "insufficient float" risk rule. */
  nearCriticalThreshold: number;
  /** Look-ahead window (working days) for readiness assessment. */
  lookAheadDays: number;
}

/* ------------------------------------------------------------------ */
/* Constraint registers                                                */
/* ------------------------------------------------------------------ */

export type ProcInspection = 'Not Inspected' | 'Inspection Scheduled' | 'Passed' | 'NCR Raised';
export type ProcAcceptance = 'Not Delivered' | 'Pending Acceptance' | 'Accepted' | 'Rejected';

export interface ProcurementPackage {
  id: string;
  package: string;
  description: string;
  discipline: Discipline;
  supplyActivity: string; // activity that represents the supply
  installActivities: string[]; // activities that need the equipment on site
  plannedDelivery: string;
  forecastDelivery: string;
  actualDelivery?: string;
  inspection: ProcInspection;
  acceptance: ProcAcceptance;
  /** Working days needed after acceptance before installation can start (receipt, staging). */
  stagingDays: number;
  /** Working days needed for inspection / NCR close-out if not yet accepted. */
  acceptanceDaysRemaining: number;
  notes: string;
}

export type InterfaceStatus = 'Open' | 'In Review' | 'Agreed' | 'Closed';

export interface InterfaceItem {
  id: string;
  description: string;
  disciplines: Discipline[];
  providingParty: string;
  receivingParty: string;
  requiredInformation: string;
  status: InterfaceStatus;
  requiredBy: string; // ISO — required resolution date
  forecastResolution: string; // ISO — current forecast closure
  affectedActivities: string[];
  /** Does the interface physically block the start of the affected activities? */
  blocksStart: boolean;
  notes: string;
}

export type ConstraintKind = 'Site Access' | 'Engineering Approval' | 'Permit' | 'Handover Condition';
export type ConstraintStatus = 'Open' | 'In Progress' | 'Resolved';

export interface SiteConstraint {
  id: string;
  kind: ConstraintKind;
  description: string;
  location: string;
  owner: Discipline;
  status: ConstraintStatus;
  affectedActivities: string[];
  /** Forecast date the constraint will be lifted. */
  forecastRelease: string;
  notes: string;
}

/* ------------------------------------------------------------------ */
/* Engine outputs                                                      */
/* ------------------------------------------------------------------ */

export type ActStatus = 'Not Started' | 'In Progress' | 'Completed';

export interface ScheduledActivity {
  id: string;
  status: ActStatus;
  duration: number; // duration used for this run (remaining for in-progress)
  es: number;
  ef: number;
  ls: number;
  lf: number;
  totalFloat: number | null; // null for completed activities
  freeFloat: number | null;
  critical: boolean;
  /** Which input drove the early start — for explainability. */
  driver: { kind: 'project-start' | 'data-date' | 'actual' | 'logic' | 'constraint'; ref?: string };
}

export interface ScheduleResult {
  byId: Record<string, ScheduledActivity>;
  order: string[]; // topological order
  projectFinish: number; // working-day index (exclusive EF of the latest activity)
  criticalPath: string[]; // driving chain from start to finish
  dataDateIndex: number;
}

/** Start-no-earlier-than constraints injected into the network (working-day index). */
export interface SnetConstraint {
  activityId: string;
  index: number;
  source: string; // e.g. "PRC-01 forecast delivery"
}

export interface NetworkInput {
  activities: Activity[];
  /** Duration override per activity (working days) — used by scenarios/recovery. */
  durationOverride?: Record<string, number>;
  /** Relationship overrides: replace the predecessor list for an activity. */
  logicOverride?: Record<string, Relationship[]>;
  snet?: SnetConstraint[];
  /** When false, progress is ignored (baseline run). */
  useProgress: boolean;
}
