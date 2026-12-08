import type { Relationship } from '@/types';
import type { ForecastMods, ProjectData, ScenarioInputs } from '../simulation/engine';

export type RecoveryCategory =
  | 'Resequencing'
  | 'Parallel Working'
  | 'Approval Prioritization'
  | 'Procurement Expediting'
  | 'Resource Increase'
  | 'Interface Resolution'
  | 'Work Package Revision'
  | 'Testing Protection';

export interface PrereqResult {
  label: string;
  met: boolean;
  evidence: string; // the data that proves (or disproves) the prerequisite
}

export interface RecoveryContext {
  data: ProjectData;
  inputs: ScenarioInputs;
}

export interface RecoveryMeasure {
  id: string;
  title: string;
  category: RecoveryCategory;
  intervention: string;
  affectedActivities: string[];
  dependencies: string[];
  assumptions: string[];
  introducedRisks: string[];
  prerequisites: (ctx: RecoveryContext) => PrereqResult[];
  /** Mutates the forecast levers. Only called when ALL prerequisites are met. */
  apply: (mods: ForecastMods, ctx: RecoveryContext) => void;
}

const act = (ctx: RecoveryContext, id: string) => ctx.data.activities.find((a) => a.id === id)!;
const preds = (ctx: RecoveryContext, mods: ForecastMods, id: string): Relationship[] =>
  mods.logic[id] ?? act(ctx, id).predecessors;

/**
 * Remove a relationship — permitted ONLY for preferential (resource/sequence) logic.
 * Mandatory (physical/technical) logic can never be deleted by a recovery measure.
 */
function removePreferential(ctx: RecoveryContext, mods: ForecastMods, succ: string, pred: string) {
  const list = preds(ctx, mods, succ);
  const rel = list.find((r) => r.pred === pred);
  if (!rel) return;
  if (rel.nature !== 'preferential') throw new Error(`Refused: ${pred} → ${succ} is mandatory logic and cannot be removed`);
  mods.logic[succ] = list.filter((r) => r !== rel);
}

/** Replace a relationship with an overlapping one (re-sequencing). */
function replaceRel(ctx: RecoveryContext, mods: ForecastMods, succ: string, pred: string, next: Relationship) {
  const list = preds(ctx, mods, succ);
  mods.logic[succ] = list.map((r) => (r.pred === pred ? next : r));
}

export const RECOVERY_MEASURES: RecoveryMeasure[] = [
  {
    id: 'RM-01',
    title: 'Sectional handover of NE2 priority equipment rooms',
    category: 'Work Package Revision',
    intervention:
      'Revise the NE2 handover work package: hand over the Signalling and Telecom equipment rooms (SER/TER) ahead of full station completion, 15 working days before the end of the remaining NE2 fit-out.',
    affectedActivities: ['A4010', 'A4110', 'A6020', 'A7020'],
    dependencies: ['SC-01 roof rework still governs dust-free condition', 'Joint room inspection by Engineer'],
    assumptions: [
      'Remaining NE2 fit-out after the lead (≈15 wd) is in public areas, not inside SER/TER.',
      'Rooms can be secured and protected from dust from adjacent works.',
    ],
    introducedRisks: ['Dust ingress / damage to installed equipment from adjacent finishing works', 'Additional joint inspections and access control effort'],
    prerequisites: (ctx) => {
      const a = act(ctx, 'A4010');
      return [
        { label: 'NE2 fit-out verified physical progress ≥ 70%', met: a.physicalPct >= 70, evidence: `A4010 physical ${a.physicalPct}%` },
        { label: 'Temporary protection available for handed-over rooms', met: !!ctx.data.facts.ne2TemporaryProtectionAvailable, evidence: `Fact ne2TemporaryProtectionAvailable = ${ctx.data.facts.ne2TemporaryProtectionAvailable}` },
      ];
    },
    apply: (mods, ctx) => {
      for (const succ of ['A6020', 'A7020']) {
        replaceRel(ctx, mods, succ, 'A4110', { pred: 'A4010', type: 'FS', lag: -15, nature: 'mandatory', note: 'Sectional handover of SER/TER (lead 15 wd)' });
      }
    },
  },
  {
    id: 'RM-02',
    title: 'Second signalling installation crew (NE2 and NE3 in parallel)',
    category: 'Parallel Working',
    intervention:
      'Mobilise a second equipment-room installation crew so NE3 does not wait for NE2. Removes the preferential crew-sequence links NE1→NE2→NE3.',
    affectedActivities: ['A6010', 'A6020', 'A6030'],
    dependencies: ['Signalling Lot 2 equipment available for both stations'],
    assumptions: ['A second qualified crew can be released from the installation resource pool.', 'Supervision and test equipment are sufficient for two fronts.'],
    introducedRisks: ['Thinner supervision on two fronts', 'Higher demand on Lot 2 delivery sequencing'],
    prerequisites: (ctx) => [
      { label: 'Installation resource availability ≥ 90% (crew can be released)', met: ctx.inputs.resourceAvailability >= 90, evidence: `Resource availability ${ctx.inputs.resourceAvailability}%` },
      { label: 'Links to remove are preferential (not technical) logic', met: true, evidence: 'A6010→A6020 and A6020→A6030 are flagged preferential in the dataset' },
    ],
    apply: (mods, ctx) => {
      removePreferential(ctx, mods, 'A6020', 'A6010');
      removePreferential(ctx, mods, 'A6030', 'A6020');
    },
  },
  {
    id: 'RM-03',
    title: 'Expedite Signalling Lot 2 — split shipment by air freight',
    category: 'Procurement Expediting',
    intervention: 'Ship NE2/NE3 interlocking cabinets by air immediately after FAT instead of consolidated sea freight (−10 wd on delivery).',
    affectedActivities: ['A5005', 'A6020', 'A6030'],
    dependencies: ['FAT witnessed and passed', 'Customs pre-clearance'],
    assumptions: ['Air freight transit 10 working days shorter than sea freight.', 'FAT date holds.'],
    introducedRisks: ['Freight cost premium', 'If FAT fails, no benefit is realised'],
    prerequisites: (ctx) => {
      const p = ctx.data.procurement.find((x) => x.id === 'PRC-SIG-02')!;
      return [
        { label: 'Package not yet shipped/delivered', met: !p.actualDelivery, evidence: `PRC-SIG-02 acceptance status: ${p.acceptance}` },
        { label: 'FAT date confirmed', met: p.inspection === 'Inspection Scheduled' || p.inspection === 'Passed', evidence: `PRC-SIG-02 inspection: ${p.inspection}` },
      ];
    },
    apply: (mods) => {
      mods.procShift['PRC-SIG-02'] = (mods.procShift['PRC-SIG-02'] ?? 0) - 10;
    },
  },
  {
    id: 'RM-04',
    title: 'Accelerated PSD NCR close-out with supplier engineers on site',
    category: 'Procurement Expediting',
    intervention: 'Supplier fits replacement DCU filter boards on site under NCR-PSD-031, halving the remaining acceptance period (30 → 15 wd).',
    affectedActivities: ['A9000', 'A9010', 'A9020'],
    dependencies: ['Replacement boards available', 'Engineer witness of re-test'],
    assumptions: ['Root cause is confined to the filter board.', 'Re-test can be witnessed within 5 working days of retrofit.'],
    introducedRisks: ['Re-test failure would return acceptance to the original path'],
    prerequisites: (ctx) => {
      const p = ctx.data.procurement.find((x) => x.id === 'PRC-PSD-01')!;
      return [
        { label: 'NCR root cause identified', met: !!ctx.data.facts.ncrRootCauseIdentified, evidence: `Fact ncrRootCauseIdentified = ${ctx.data.facts.ncrRootCauseIdentified}` },
        { label: 'Equipment delivered and awaiting acceptance', met: !!p.actualDelivery && p.acceptance === 'Pending Acceptance', evidence: `Delivered ${p.actualDelivery ?? '—'}, acceptance ${p.acceptance}` },
      ];
    },
    apply: (mods) => {
      mods.acceptanceDays['PRC-PSD-01'] = 15;
    },
  },
  {
    id: 'RM-05',
    title: 'Zone-based signalling static testing',
    category: 'Resequencing',
    intervention: 'Start static tests on completed zones while NE3 equipment-room installation finishes: A11000 waits only for NE3 installation to finish 10 wd before tests complete (FS → FF+10).',
    affectedActivities: ['A6030', 'A11000'],
    dependencies: ['Approved static test procedures', 'Zone isolation of the NE3 interlocking area'],
    assumptions: ['Test zones are electrically and logically independent.', 'NE3 tests are the last test block.'],
    introducedRisks: ['Possible re-testing at zone boundaries', 'Test team works alongside installation crews'],
    prerequisites: (ctx) => [
      { label: 'Static test procedures approved', met: !!ctx.data.facts.staticTestProceduresApproved, evidence: `Fact staticTestProceduresApproved = ${ctx.data.facts.staticTestProceduresApproved}` },
    ],
    apply: (mods, ctx) => {
      replaceRel(ctx, mods, 'A11000', 'A6030', { pred: 'A6030', type: 'FF', lag: 10, nature: 'mandatory', note: 'Zone-based testing: NE3 tests close 10 wd after NE3 installation' });
    },
  },
  {
    id: 'RM-06',
    title: 'Additional finishing resources on NE2 fit-out',
    category: 'Resource Increase',
    intervention: 'Add a second finishing gang and extended shifts to the remaining NE2 fit-out; accelerate remaining duration by 25% (maximum credible crash).',
    affectedActivities: ['A4010', 'A4110'],
    dependencies: ['Labour available from completed NE1 fit-out'],
    assumptions: ['Work fronts allow two gangs without congestion.', 'Productivity of extended shifts ≥ 85%.'],
    introducedRisks: ['Cost of additional labour', 'Quality risk on finishes; congestion with roof rework'],
    prerequisites: (ctx) => {
      const a = act(ctx, 'A4010');
      return [
        { label: 'Activity in progress with open work fronts', met: !!a.actualStart && !a.actualFinish, evidence: `A4010 started ${a.actualStart ?? '—'}` },
        { label: 'Resource availability ≥ 100% (labour can be added)', met: ctx.inputs.resourceAvailability >= 100, evidence: `Resource availability ${ctx.inputs.resourceAvailability}%` },
      ];
    },
    apply: (mods) => {
      mods.durationFactor['A4010'] = 0.75;
    },
  },
  {
    id: 'RM-07',
    title: 'Early IST start on NE1–NE2 sections',
    category: 'Testing Protection',
    intervention: 'Begin integrated systems testing on NE1–NE2 while PSD–signalling integration completes at NE3 (A12010: FS → SS+10 on A11020).',
    affectedActivities: ['A11020', 'A12010', 'M12900'],
    dependencies: ['IF-002 PSD↔Signalling door-control interface agreed'],
    assumptions: ['IST test scripts can be partitioned by station.'],
    introducedRisks: ['IST re-runs if the door-control interface changes'],
    prerequisites: (ctx) => {
      const i = ctx.data.interfaces.find((x) => x.id === 'IF-002')!;
      return [
        { label: 'IF-002 door-control interface Agreed or Closed', met: i.status === 'Agreed' || i.status === 'Closed', evidence: `IF-002 status: ${i.status} (forecast ${i.forecastResolution})` },
      ];
    },
    apply: (mods, ctx) => {
      replaceRel(ctx, mods, 'A12010', 'A11020', { pred: 'A11020', type: 'SS', lag: 10, nature: 'mandatory', note: 'Partitioned IST' });
    },
  },
  {
    id: 'RM-08',
    title: 'Temporary dust control & cooling to release NE2 rooms',
    category: 'Interface Resolution',
    intervention: 'Install temporary roof sheeting, dust screens and portable cooling over SER/TER to release the NE2 rooms 15 wd before roof rework completes (closes IF-001 / SC-01 earlier).',
    affectedActivities: ['A4110', 'A6020', 'A7020', 'A9010'],
    dependencies: ['Temporary protection kit re-used from NE1', 'Engineer acceptance of temporary room conditions'],
    assumptions: ['Temporary measures meet equipment environmental limits until permanent HVAC is commissioned.'],
    introducedRisks: ['Equipment warranty conditions if environment limits are exceeded', 'Rework of temporary measures'],
    prerequisites: (ctx) => {
      const c = ctx.data.constraints.find((x) => x.id === 'SC-01')!;
      return [
        { label: 'Temporary protection kit available', met: !!ctx.data.facts.ne2TemporaryProtectionAvailable, evidence: `Fact ne2TemporaryProtectionAvailable = ${ctx.data.facts.ne2TemporaryProtectionAvailable}` },
        { label: 'Roof rework actively in progress (not unstarted)', met: c.status === 'In Progress', evidence: `SC-01 status: ${c.status}` },
      ];
    },
    apply: (mods) => {
      mods.scShift['SC-01'] = (mods.scShift['SC-01'] ?? 0) - 15;
      mods.ifShift['IF-001'] = (mods.ifShift['IF-001'] ?? 0) - 15;
    },
  },
  {
    id: 'RM-09',
    title: 'Prioritised approval workshop for DCN-014 (NE3 platform edge)',
    category: 'Approval Prioritization',
    intervention: 'Hold a joint design-review workshop with the Engineer to approve DCN-014 in one cycle (−20 wd on SC-03 release).',
    affectedActivities: ['A9020'],
    dependencies: ['IF-005 as-built survey issued before the workshop'],
    assumptions: ['Engineer agrees to a single combined review cycle.'],
    introducedRisks: ['Approval with comments may require follow-up submittal'],
    prerequisites: (ctx) => {
      const c = ctx.data.constraints.find((x) => x.id === 'SC-03')!;
      const i = ctx.data.interfaces.find((x) => x.id === 'IF-005')!;
      return [
        { label: 'Approval still open', met: c.status !== 'Resolved', evidence: `SC-03 status: ${c.status}` },
        { label: 'As-built survey (IF-005) forecast before approval date', met: i.forecastResolution <= c.forecastRelease, evidence: `IF-005 forecast ${i.forecastResolution} vs SC-03 ${c.forecastRelease}` },
      ];
    },
    apply: (mods) => {
      mods.scShift['SC-03'] = (mods.scShift['SC-03'] ?? 0) - 20;
    },
  },
];

export function evaluatePrereqs(m: RecoveryMeasure, ctx: RecoveryContext) {
  const results = m.prerequisites(ctx);
  return { results, feasible: results.every((r) => r.met) };
}
