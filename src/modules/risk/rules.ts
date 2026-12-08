import type { Activity, Discipline, ScheduleResult } from '@/types';
import type { Analysis } from '../simulation/analysis';
import { downstream, edgesOf } from '../dependencies/graph';

/**
 * HIDDEN RISK DETECTOR — deterministic rule engine.
 *
 * Every risk is produced by an explicit rule evaluated against the dataset and
 * the calculated schedules. Each risk carries its source references (activity,
 * register item) and the evidence values used, so nothing is asserted that
 * cannot be traced back to data.
 *
 * Schedules used:
 *   • reported  – contractor's statused programme (what management sees)
 *   • scenario  – constraint-aware forecast of the CURRENT scenario (unmitigated)
 */

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
export type RuleId =
  | 'R01-PROGRESS-READINESS' | 'R02-HANDOVER' | 'R03-APPROVAL' | 'R04-PROCUREMENT-LATE'
  | 'R05-NOT-ACCEPTED' | 'R06-SITE-ACCESS' | 'R07-TESTING-DEPENDENCY' | 'R08-INTERFACE'
  | 'R09-FLOAT-EROSION' | 'R10-MILESTONE-EXPOSURE';

export const RULE_LABEL: Record<RuleId, string> = {
  'R01-PROGRESS-READINESS': 'Progress reported without execution readiness',
  'R02-HANDOVER': 'Civil handover late for systems installation',
  'R03-APPROVAL': 'Engineering approval pending before installation',
  'R04-PROCUREMENT-LATE': 'Procurement not delivered by required date',
  'R05-NOT-ACCEPTED': 'Equipment delivered but not accepted',
  'R06-SITE-ACCESS': 'Site access / permit restriction',
  'R07-TESTING-DEPENDENCY': 'Testing dependent on incomplete installation',
  'R08-INTERFACE': 'Interface approval blocking downstream work',
  'R09-FLOAT-EROSION': 'Insufficient remaining float',
  'R10-MILESTONE-EXPOSURE': 'Milestone exposed to upstream constraints',
};

export interface Risk {
  id: string;
  rule: RuleId;
  description: string;
  activityId: string;
  rootCause: string;
  sources: string[]; // traceable references (activity IDs, register IDs)
  evidence: string[]; // data values that triggered the rule
  downstreamImpact: string;
  impactedMilestones: string[];
  severity: Severity;
  recommendedAction: string;
  discipline: Discipline;
  requiredResolution: string; // ISO date or 'Immediate'
  resolutionBasis: string;
  totalFloat: number | null;
  slipVsReported: number; // wd the scenario forecast start is later than the reported start
}

const SEV_RANK: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };

export function detectRisks(an: Analysis): Risk[] {
  const { data, cal, reported, D } = an;
  const sc = an.unmitigated;
  const acts = data.activities;
  const byId = new Map(acts.map((a) => [a.id, a]));
  const edges = edgesOf(acts);
  const keyMs = new Set(acts.filter((a) => a.keyMilestone).map((a) => a.id));
  const late = sc.projectFinish > an.contractIdx;
  const tol = data.meta.criticalTolerance;
  const near = data.meta.nearCriticalThreshold;
  const risks: Omit<Risk, 'id'>[] = [];

  const fmt = (i: number) => cal.dateOf(i);
  const tf = (id: string) => sc.byId[id].totalFloat;
  const severityFor = (id: string): Severity => {
    const f = tf(id);
    if (f === null) return 'Low';
    if (f <= tol && late) return 'Critical';
    if (f <= tol || f <= near) return 'High';
    if (f <= 40) return 'Medium';
    return 'Low';
  };
  const milestonesOf = (id: string) => [...downstream(id, edges)].filter((x) => keyMs.has(x));
  /** Latest date the affected activity may start without delaying completion. */
  const resolution = (id: string) => {
    const s = sc.byId[id];
    if (s.status !== 'Not Started') return { date: 'Immediate', basis: `${id} is already in progress` };
    if (s.ls <= D) return { date: 'Immediate', basis: `Late start of ${id} (${fmt(s.ls)}) has already passed` };
    return { date: fmt(s.ls), basis: `Late start of ${id} in the scenario forecast (TF ${s.totalFloat} wd)` };
  };
  const impactText = (id: string, extra = '') => {
    const ms = milestonesOf(id);
    const s = sc.byId[id];
    const slip = s.es - reported.byId[id].es;
    const parts = [] as string[];
    if (slip > 0) parts.push(`${id} forecast start ${fmt(s.es)} is ${slip} wd later than the reported programme`);
    parts.push(s.totalFloat === null ? 'float n/a' : s.totalFloat <= tol ? 'no float — on the critical path' : `${s.totalFloat} wd total float remaining`);
    if (ms.length) parts.push(`reaches ${ms.join(', ')}`);
    return parts.join('; ') + extra;
  };
  const push = (r: Omit<Risk, 'id' | 'severity' | 'requiredResolution' | 'resolutionBasis' | 'totalFloat' | 'slipVsReported' | 'impactedMilestones' | 'downstreamImpact'> & { severity?: Severity; downstreamImpact?: string }) => {
    const res = resolution(r.activityId);
    risks.push({
      ...r,
      severity: r.severity ?? severityFor(r.activityId),
      requiredResolution: res.date,
      resolutionBasis: res.basis,
      totalFloat: tf(r.activityId),
      slipVsReported: sc.byId[r.activityId].es - reported.byId[r.activityId].es,
      impactedMilestones: milestonesOf(r.activityId),
      downstreamImpact: r.downstreamImpact ?? impactText(r.activityId),
    });
  };

  /* R01 — progress reported but readiness / physical progress lacking */
  for (const a of acts) {
    if (!a.actualStart || a.actualFinish) continue;
    const gap = a.reportedPct - a.physicalPct;
    const rd = an.readiness[a.id];
    const blockers = rd?.conditions.filter((c) => c.state === 'unmet') ?? [];
    if (gap >= 8 || blockers.length) {
      const repEF = reported.byId[a.id].ef;
      const scEF = sc.byId[a.id].ef;
      push({
        rule: 'R01-PROGRESS-READINESS', activityId: a.id, discipline: a.discipline,
        description: `${a.name}: reported ${a.reportedPct}% but ${gap >= 8 ? `verified physical progress is ${a.physicalPct}%` : `work front not fully available`}`,
        rootCause: [
          gap >= 8 ? `Reported progress exceeds verified quantities by ${gap} pts` : '',
          blockers.length ? `Unmet readiness: ${blockers.map((b) => `${b.ref} (${b.evidence})`).join('; ')}` : '',
        ].filter(Boolean).join('. '),
        sources: [a.id, ...blockers.map((b) => b.ref)],
        evidence: [`Reported ${a.reportedPct}%`, `Physical ${a.physicalPct}%`, `Statused remaining ${a.remainingDuration} wd`, `Readiness ${rd?.score ?? '—'}%`],
        downstreamImpact: impactText(a.id, scEF > repEF ? `; finish moves ${scEF - repEF} wd later than reported (${fmt(scEF - 1)})` : ''),
        recommendedAction: gap >= 8
          ? `Re-status ${a.id} on measured quantities (remaining ≈ ${Math.ceil(a.originalDuration * (1 - a.physicalPct / 100))} wd), agree a quantity-based progress rule with the contractor and issue a recovery look-ahead for the outstanding scope.`
          : `Confirm work-front availability daily and re-sequence crews to unrestricted areas until ${blockers.map((b) => b.ref).join(', ')} is released.`,
      });
    }
  }

  /* R02 — civil handover late for systems installation */
  const SYSTEMS: Discipline[] = ['Signalling', 'Telecommunications', 'SCADA', 'PSD', 'Power Supply'];
  for (const h of acts.filter((a) => /handover to Systems/i.test(a.name) && a.type === 'task' && !a.actualFinish)) {
    const hEF = sc.byId[h.id].ef;
    const blocked = acts.filter((s) =>
      SYSTEMS.includes(s.discipline) && !s.actualStart &&
      s.predecessors.some((r) => r.pred === h.id && r.type === 'FS') && hEF > reported.byId[s.id].es);
    if (!blocked.length) continue;
    const worst = blocked.reduce((m, s) => ((tf(s.id) ?? 1e9) < (tf(m.id) ?? 1e9) ? s : m), blocked[0]);
    push({
      rule: 'R02-HANDOVER', activityId: h.id, discipline: h.discipline,
      description: `${h.name} forecast ${fmt(hEF - 1)} — after the planned start of ${blocked.length} systems activit${blocked.length > 1 ? 'ies' : 'y'}`,
      rootCause: `Handover forecast driven by ${driverText(sc, h.id, byId)}`,
      sources: [h.id, ...h.predecessors.map((r) => r.pred), ...blocked.map((b) => b.id)],
      evidence: blocked.map((b) => `${b.id} planned start ${fmt(reported.byId[b.id].es)}`),
      downstreamImpact: `Blocks ${blocked.map((b) => b.id).join(', ')}; most exposed ${worst.id} (${tf(worst.id) ?? '—'} wd float); reaches ${milestonesOf(h.id).join(', ')}`,
      severity: severityFor(worst.id),
      recommendedAction: `Agree a sectional handover of priority equipment rooms, set a weekly handover readiness review for ${h.location ?? h.id}, and close blocking conditions (${[...new Set([...data.interfaces.filter((i) => i.affectedActivities.includes(h.id)).map((i) => i.id), ...data.constraints.filter((c) => c.affectedActivities.includes(h.id) && c.status !== 'Resolved').map((c) => c.id)])].join(', ') || 'snag list'}).`,
    });
  }

  /* R03 — engineering approvals pending before installation */
  for (const c of data.constraints.filter((c) => c.kind === 'Engineering Approval' && c.status !== 'Resolved')) {
    const idx = cal.indexOnOrAfter(c.forecastRelease) + (an.inputs.approvalDelay.targetId === c.id ? an.inputs.approvalDelay.days : 0);
    for (const id of c.affectedActivities) {
      const a = byId.get(id)!;
      if (a.actualFinish) continue;
      const planned = a.actualStart ? D : reported.byId[id].es;
      if (idx <= planned) continue;
      push({
        rule: 'R03-APPROVAL', activityId: id, discipline: c.owner,
        description: `${c.description} — forecast approval ${fmt(idx)} is after the planned start of ${id}`,
        rootCause: `${c.id} ${c.status}; approval forecast ${idx - planned} wd after planned installation start`,
        sources: [c.id, id], evidence: [`Forecast release ${fmt(idx)}`, `Planned start ${fmt(planned)}`],
        recommendedAction: `Escalate ${c.id} for a prioritised review (single combined review cycle); prepare a conditional start for unaffected scope of ${id}.`,
      });
    }
  }
  // Design / ICD activities still open beyond their reported finish
  for (const a of acts.filter((x) => x.phase === 'Engineering and Design' && x.actualStart && !x.actualFinish)) {
    const extra = sc.byId[a.id].ef - reported.byId[a.id].ef;
    if (extra <= 0) continue;
    push({
      rule: 'R03-APPROVAL', activityId: a.id, discipline: a.discipline,
      description: `${a.name} cannot close until open interface approvals are resolved`,
      rootCause: `Forecast finish ${fmt(sc.byId[a.id].ef - 1)} is ${extra} wd later than reported (${fmt(reported.byId[a.id].ef - 1)})`,
      sources: [a.id, ...data.interfaces.filter((i) => i.affectedActivities.includes(a.id)).map((i) => i.id)],
      evidence: [`Reported ${a.reportedPct}%`, `Physical ${a.physicalPct}%`],
      recommendedAction: `Freeze the ICD with the agreed items and manage the residual door-control interface as a controlled change, so integration work is not held by one item.`,
    });
  }

  /* R04 — procurement not delivered by the required-on-site date */
  for (const p of data.procurement.filter((p) => !p.actualDelivery)) {
    const shift = an.inputs.procurementDelay.packageId === p.id ? an.inputs.procurementDelay.days : 0;
    const avail = cal.indexOnOrAfter(p.forecastDelivery) + shift + p.acceptanceDaysRemaining + p.stagingDays;
    const install = p.installActivities.filter((id) => !byId.get(id)!.actualStart);
    if (!install.length) continue;
    const first = install.reduce((m, id) => (reported.byId[id].es < reported.byId[m].es ? id : m), install[0]);
    const ros = reported.byId[first].es;
    if (avail <= ros) continue;
    const exposed = install.reduce((m, id) => ((tf(id) ?? 1e9) < (tf(m) ?? 1e9) ? id : m), install[0]);
    push({
      rule: 'R04-PROCUREMENT-LATE', activityId: exposed, discipline: 'Procurement',
      description: `${p.id} ${p.package}: equipment available ${fmt(avail)}, required on site ${fmt(ros)} for ${first}`,
      rootCause: `Forecast delivery ${cal.dateOf(cal.indexOnOrAfter(p.forecastDelivery) + shift)} (planned ${p.plannedDelivery}); ${p.inspection}`,
      sources: [p.id, p.supplyActivity, ...install],
      evidence: [`Planned delivery ${p.plannedDelivery}`, `Forecast ${p.forecastDelivery}${shift ? ` +${shift} wd scenario` : ''}`, `+${p.acceptanceDaysRemaining} wd acceptance, +${p.stagingDays} wd staging`],
      recommendedAction: `Expedite ${p.id}: confirm FAT date, consider split shipment of the items for ${first}, and align installation sequence with the delivery order.`,
    });
  }

  /* R05 — delivered but not accepted */
  for (const p of data.procurement.filter((p) => p.actualDelivery && p.acceptance !== 'Accepted')) {
    const install = p.installActivities.filter((id) => !byId.get(id)!.actualStart);
    if (!install.length) continue;
    const exposed = install.reduce((m, id) => ((tf(id) ?? 1e9) < (tf(m) ?? 1e9) ? id : m), install[0]);
    const avail = D + p.acceptanceDaysRemaining + p.stagingDays;
    push({
      rule: 'R05-NOT-ACCEPTED', activityId: exposed, discipline: p.discipline,
      description: `${p.id} ${p.package} delivered ${p.actualDelivery} but not accepted (${p.inspection}) — installation cannot start`,
      rootCause: p.notes || `Acceptance status ${p.acceptance}`,
      sources: [p.id, ...install],
      evidence: [`Delivered ${p.actualDelivery}`, `Inspection ${p.inspection}`, `${p.acceptanceDaysRemaining} wd to acceptance → available ${fmt(avail)}`],
      recommendedAction: `Close the NCR with supplier engineers on site and a witnessed re-test; release accepted units for ${install[0]} first.`,
    });
  }

  /* R06 — site access / permit restrictions */
  for (const c of data.constraints.filter((c) => (c.kind === 'Site Access' || c.kind === 'Permit') && c.status !== 'Resolved')) {
    const open = c.affectedActivities.filter((id) => !byId.get(id)!.actualFinish);
    if (!open.length) continue;
    const exposed = open.reduce((m, id) => ((tf(id) ?? 1e9) < (tf(m) ?? 1e9) ? id : m), open[0]);
    const idx = cal.indexOnOrAfter(c.forecastRelease);
    push({
      rule: 'R06-SITE-ACCESS', activityId: exposed, discipline: c.owner,
      description: `${c.description}`,
      rootCause: `${c.id} ${c.status}; release forecast ${c.forecastRelease}. ${c.notes}`,
      sources: [c.id, ...open],
      evidence: open.map((id) => `${id} ${byId.get(id)!.actualStart ? 'in progress' : `planned start ${fmt(reported.byId[id].es)}`}`),
      downstreamImpact: `Restricts ${open.join(', ')} until ${fmt(idx)}; ${impactText(exposed)}`,
      recommendedAction: `Agree an access plan with ${c.owner} (alternative work fronts / possession windows) and track release of ${c.id} weekly.`,
    });
  }

  /* R07 — testing dependent on incomplete installation */
  for (const a of acts.filter((x) => (x.phase === 'Testing and Commissioning' || x.phase === 'Systems Integration') && x.type === 'task' && !x.actualStart)) {
    const slip = sc.byId[a.id].es - reported.byId[a.id].es;
    if (slip < 5) continue;
    const drv = sc.byId[a.id].driver;
    const incompletePreds = a.predecessors.map((r) => r.pred).filter((p) => !byId.get(p)!.actualFinish);
    push({
      rule: 'R07-TESTING-DEPENDENCY', activityId: a.id, discipline: a.discipline,
      description: `${a.name} — forecast start ${fmt(sc.byId[a.id].es)} slips ${slip} wd vs reported programme`,
      rootCause: `Driven by ${drv.kind === 'logic' ? `${drv.ref} (${byId.get(drv.ref!)?.name})` : drv.ref ?? drv.kind}; chain: ${drivingChain(sc, a.id, byId).join(' ← ')}`,
      sources: [a.id, ...incompletePreds],
      evidence: incompletePreds.map((p) => `${p} forecast finish ${fmt(sc.byId[p].ef - 1)}`),
      recommendedAction: `Protect the test window: agree zone-based testing where test zones are independent, and prioritise installation completion on the driving chain.`,
    });
  }

  /* R08 — interface approvals blocking downstream */
  for (const i of data.interfaces.filter((i) => i.status !== 'Agreed' && i.status !== 'Closed')) {
    const idx = cal.indexOnOrAfter(i.forecastResolution) + (an.inputs.approvalDelay.targetId === i.id ? an.inputs.approvalDelay.days : 0);
    const req = cal.indexOnOrAfter(i.requiredBy);
    const open = i.affectedActivities.filter((id) => !byId.get(id)!.actualFinish);
    if (idx <= req || !open.length) continue;
    const exposed = open.reduce((m, id) => ((tf(id) ?? 1e9) < (tf(m) ?? 1e9) ? id : m), open[open.length - 1]);
    push({
      rule: 'R08-INTERFACE', activityId: exposed, discipline: i.disciplines[0],
      description: `${i.id} ${i.description} — forecast ${fmt(idx)} vs required ${i.requiredBy}`,
      rootCause: `${i.status}: ${i.requiredInformation} not yet agreed between ${i.providingParty} and ${i.receivingParty}. ${i.notes}`,
      sources: [i.id, ...open],
      evidence: [`Required ${i.requiredBy}`, `Forecast ${fmt(idx)}`, `${idx - req} wd late`],
      recommendedAction: `Convene an interface resolution meeting between ${i.providingParty} and ${i.receivingParty}; agree interim data to allow ${open.join(', ')} to progress.`,
    });
  }

  /* R09 — insufficient float (float erosion) */
  for (const a of acts.filter((x) => !x.actualFinish && x.type === 'task')) {
    const f = tf(a.id);
    const b = an.baseline.byId[a.id].totalFloat ?? 0;
    if (f === null || f > near || b - f < 10 || f <= tol) continue;
    push({
      rule: 'R09-FLOAT-EROSION', activityId: a.id, discipline: a.discipline,
      description: `${a.name}: total float eroded from ${b} wd (baseline) to ${f} wd`,
      rootCause: `Upstream slippage via ${driverText(sc, a.id, byId)}`,
      sources: [a.id],
      evidence: [`Baseline TF ${b}`, `Scenario TF ${f}`],
      recommendedAction: `Treat ${a.id} as near-critical: lock resources, add to the weekly critical look-ahead and monitor its driving predecessor.`,
    });
  }

  /* R10 — milestones exposed to upstream constraints */
  for (const id of keyMs) {
    const a = byId.get(id)!;
    if (a.actualFinish) continue;
    const hidden = sc.byId[id].es - reported.byId[id].es;
    const vsBase = sc.byId[id].es - an.baseline.byId[id].es;
    if (hidden <= 0) continue;
    const chain = drivingChain(sc, id, byId);
    push({
      rule: 'R10-MILESTONE-EXPOSURE', activityId: id, discipline: a.discipline,
      description: `${a.name}: forecast ${fmt(sc.byId[id].es)} — ${hidden} wd later than the reported programme shows (${vsBase} wd vs baseline)`,
      rootCause: `Driving chain: ${chain.join(' ← ')}`,
      sources: [id, ...chain.filter((c) => byId.has(c))],
      evidence: [`Baseline ${fmt(an.baseline.byId[id].es)}`, `Reported ${fmt(reported.byId[id].es)}`, `Constraint-aware forecast ${fmt(sc.byId[id].es)}`],
      downstreamImpact: id === acts[acts.length - 1].id
        ? `Project completion ${sc.projectFinish > an.contractIdx ? `${sc.projectFinish - an.contractIdx} wd beyond` : `${an.contractIdx - sc.projectFinish} wd inside`} contractual completion ${data.meta.contractCompletion}`
        : impactText(id),
      severity: sc.byId[id].totalFloat !== null && sc.byId[id].totalFloat! <= tol ? (late ? 'Critical' : 'High') : vsBase > 0 ? 'Medium' : 'Low',
      recommendedAction: `Report the constraint-aware forecast for ${id} to management and decide recovery on the driving chain (${chain.slice(-3).reverse().join(' → ')}).`,
    });
  }

  return risks
    .sort((x, y) => SEV_RANK[x.severity] - SEV_RANK[y.severity] || (x.totalFloat ?? 1e9) - (y.totalFloat ?? 1e9) || y.slipVsReported - x.slipVsReported)
    .map((r, i) => ({ ...r, id: `HR-${String(i + 1).padStart(2, '0')}` }));
}

/** Follow the driving predecessors back from an activity (explainability). */
export function drivingChain(s: ScheduleResult, id: string, byId: Map<string, Activity>, max = 12): string[] {
  const chain: string[] = [id];
  let cur = id;
  for (let k = 0; k < max; k++) {
    const d = s.byId[cur].driver;
    if (d.kind === 'logic' && d.ref) {
      chain.push(d.ref);
      cur = d.ref;
      if (byId.get(cur)?.actualFinish) break;
    } else {
      if (d.kind === 'constraint' && d.ref) chain.push(`[${d.ref}]`);
      else if (s.byId[cur].status === 'In Progress') chain.push('[remaining work]');
      break;
    }
  }
  return chain;
}

function driverText(s: ScheduleResult, id: string, byId: Map<string, Activity>) {
  return drivingChain(s, id, byId).slice(1).map((x) => (byId.has(x) ? `${x} ${byId.get(x)!.name}` : x)).join(' ← ') || 'data date';
}

export function severityColor(s: Severity) {
  return { Critical: 'text-rose-300 bg-rose-500/15 ring-rose-400/40', High: 'text-amber-200 bg-amber-500/15 ring-amber-400/40', Medium: 'text-sky-200 bg-sky-500/15 ring-sky-400/30', Low: 'text-slate-300 bg-slate-500/15 ring-slate-400/30' }[s];
}
