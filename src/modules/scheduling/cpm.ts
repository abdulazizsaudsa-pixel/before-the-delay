import type {
  Activity,
  NetworkInput,
  Relationship,
  ScheduleResult,
  ScheduledActivity,
  ActStatus,
} from '@/types';
import type { WorkCalendar } from './calendar';

/**
 * Critical Path Method engine.
 *
 * Implements a progress-aware CPM calculation equivalent in principle to a
 * Primavera P6 "Retained Logic" schedule run:
 *
 *  1. Topological sort of the activity network (cycle detection).
 *  2. FORWARD PASS  – earliest start (ES) / earliest finish (EF).
 *       • Completed activities are fixed at their actual dates.
 *       • In-progress activities keep their actual start; their REMAINING work
 *         cannot be scheduled before the data date, nor before unfinished
 *         predecessors allow (retained logic).
 *       • Not-started activities cannot start before the data date.
 *       • Start-no-earlier-than (SNET) constraints model external constraints
 *         (procurement delivery, interface closure, site access release).
 *  3. BACKWARD PASS – latest start (LS) / latest finish (LF), from the
 *       calculated project finish.
 *  4. TOTAL FLOAT = LF − EF;  FREE FLOAT = slack to the earliest successor.
 *  5. CRITICAL PATH = activities with TF ≤ tolerance, plus the explicit
 *       driving chain traced back from the project finish.
 *
 * All values are integer working-day indices on the project calendar
 * (see types/index.ts for the [ES, EF) convention).
 */
export function runCPM(
  input: NetworkInput,
  cal: WorkCalendar,
  dataDate: string,
  criticalTolerance = 0,
): ScheduleResult {
  const acts = input.activities;
  const byId = new Map<string, Activity>(acts.map((a) => [a.id, a]));
  const preds = (a: Activity): Relationship[] => input.logicOverride?.[a.id] ?? a.predecessors;

  // Validate references
  for (const a of acts) {
    for (const r of preds(a)) {
      if (!byId.has(r.pred)) throw new Error(`Activity ${a.id} references unknown predecessor ${r.pred}`);
    }
  }

  const order = topologicalOrder(acts, preds);
  const D = input.useProgress ? cal.indexOnOrAfter(dataDate) : 0;

  // successor adjacency for the backward pass
  const succs = new Map<string, { succ: string; rel: Relationship }[]>();
  for (const a of acts) succs.set(a.id, []);
  for (const a of acts) for (const r of preds(a)) succs.get(r.pred)!.push({ succ: a.id, rel: r });

  const snetBy = new Map<string, { index: number; source: string }>();
  for (const c of input.snet ?? []) {
    const cur = snetBy.get(c.activityId);
    if (!cur || c.index > cur.index) snetBy.set(c.activityId, { index: c.index, source: c.source });
  }

  const res: Record<string, ScheduledActivity> = {};
  // rs = start of the REMAINING work (equals es for not-started activities)
  const rs: Record<string, number> = {};

  /* ------------------------------ FORWARD PASS ------------------------------ */
  for (const id of order) {
    const a = byId.get(id)!;
    const status = statusOf(a, input.useProgress);
    const baseDur = a.type === 'milestone' ? 0 : a.originalDuration;

    if (status === 'Completed') {
      const es = cal.indexOnOrAfter(a.actualStart!);
      const ef = a.type === 'milestone' ? es : cal.finishIndex(a.actualFinish!);
      res[id] = blank(id, status, ef - es, es, ef, { kind: 'actual' });
      rs[id] = es;
      continue;
    }

    const dur =
      a.type === 'milestone'
        ? 0
        : (input.durationOverride?.[id] ?? (status === 'In Progress' ? a.remainingDuration : baseDur));

    // Earliest start permitted by each driver; keep the binding one for explainability.
    let start = input.useProgress ? D : 0;
    let driver: ScheduledActivity['driver'] = { kind: input.useProgress ? 'data-date' : 'project-start' };

    for (const r of preds(a)) {
      const p = res[r.pred];
      const pStatus = p.status;
      // For in-progress successors, start-to-start type links are already satisfied.
      if (status === 'In Progress' && (r.type === 'SS' || r.type === 'SF')) continue;
      // Completed predecessors cannot delay remaining work beyond what has happened.
      const t = requiredStart(r, p.es, p.ef, dur);
      if (pStatus === 'Completed' && status === 'In Progress') continue;
      if (t > start) {
        start = t;
        driver = { kind: 'logic', ref: r.pred };
      }
    }
    const c = snetBy.get(id);
    if (c && c.index > start) {
      start = c.index;
      driver = { kind: 'constraint', ref: c.source };
    }

    if (status === 'In Progress') {
      const es = cal.indexOnOrAfter(a.actualStart!);
      rs[id] = start;
      res[id] = blank(id, status, dur, es, start + dur, driver.kind === 'data-date' ? { kind: 'actual' } : driver);
    } else {
      rs[id] = start;
      res[id] = blank(id, status, dur, start, start + dur, driver);
    }
  }

  const projectFinish = Math.max(...order.map((id) => res[id].ef));

  /* ------------------------------ BACKWARD PASS ----------------------------- */
  for (let k = order.length - 1; k >= 0; k--) {
    const id = order[k];
    const s = res[id];
    if (s.status === 'Completed') continue;
    let lf = projectFinish;
    for (const { succ, rel } of succs.get(id)!) {
      const so = res[succ];
      if (so.status === 'Completed') continue;
      if (so.status === 'In Progress' && (rel.type === 'SS' || rel.type === 'SF')) continue;
      const sLS = so.ls; // late start of the successor's (remaining) work
      const sLF = so.lf;
      let limit: number;
      switch (rel.type) {
        case 'FS': limit = sLS - rel.lag; break; // pred.LF ≤ succ.LS − lag
        case 'SS': limit = sLS - rel.lag + s.duration; break; // pred.LS ≤ succ.LS − lag
        case 'FF': limit = sLF - rel.lag; break; // pred.LF ≤ succ.LF − lag
        case 'SF': limit = sLF - rel.lag + s.duration; break; // pred.LS ≤ succ.LF − lag
      }
      if (limit < lf) lf = limit;
    }
    s.lf = lf;
    s.ls = lf - s.duration;
    s.totalFloat = lf - s.ef;
    s.critical = s.totalFloat <= criticalTolerance;
  }

  /* ------------------------------- FREE FLOAT ------------------------------- */
  for (const id of order) {
    const s = res[id];
    if (s.status === 'Completed') continue;
    let ff = projectFinish - s.ef;
    for (const { succ, rel } of succs.get(id)!) {
      const so = res[succ];
      if (so.status === 'Completed') continue;
      const succStart = rs[succ];
      let slack: number;
      switch (rel.type) {
        case 'FS': slack = succStart - (s.ef + rel.lag); break;
        case 'SS': slack = succStart - (rs[id] + rel.lag); break;
        case 'FF': slack = so.ef - (s.ef + rel.lag); break;
        case 'SF': slack = so.ef - (rs[id] + rel.lag); break;
      }
      if (slack < ff) ff = slack;
    }
    s.freeFloat = Math.max(0, ff);
  }

  /* ---------------------- DRIVING CRITICAL PATH (trace) --------------------- */
  const criticalPath = traceDrivingPath(order, res, preds, byId, rs, projectFinish);

  return { byId: res, order, projectFinish, criticalPath, dataDateIndex: D };
}

/** Earliest start the successor may take given one relationship. */
export function requiredStart(r: Relationship, predES: number, predEF: number, succDur: number): number {
  switch (r.type) {
    case 'FS': return predEF + r.lag;
    case 'SS': return predES + r.lag;
    case 'FF': return predEF + r.lag - succDur;
    case 'SF': return predES + r.lag - succDur;
  }
}

export function statusOf(a: Activity, useProgress: boolean): ActStatus {
  if (!useProgress) return 'Not Started';
  if (a.actualFinish) return 'Completed';
  if (a.actualStart) return 'In Progress';
  return 'Not Started';
}

function blank(
  id: string,
  status: ActStatus,
  duration: number,
  es: number,
  ef: number,
  driver: ScheduledActivity['driver'],
): ScheduledActivity {
  return { id, status, duration, es, ef, ls: es, lf: ef, totalFloat: null, freeFloat: null, critical: false, driver };
}

/** Kahn's algorithm. Throws on a logic loop (a schedule-quality error in P6 terms). */
export function topologicalOrder(acts: Activity[], preds: (a: Activity) => Relationship[]): string[] {
  const indeg = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const a of acts) {
    indeg.set(a.id, 0);
    out.set(a.id, []);
  }
  for (const a of acts) {
    for (const r of preds(a)) {
      indeg.set(a.id, indeg.get(a.id)! + 1);
      out.get(r.pred)!.push(a.id);
    }
  }
  // Stable: keep dataset order among ready nodes
  const pos = new Map(acts.map((a, i) => [a.id, i]));
  const ready = acts.filter((a) => indeg.get(a.id) === 0).map((a) => a.id);
  const order: string[] = [];
  while (ready.length) {
    ready.sort((x, y) => pos.get(x)! - pos.get(y)!);
    const id = ready.shift()!;
    order.push(id);
    for (const s of out.get(id)!) {
      indeg.set(s, indeg.get(s)! - 1);
      if (indeg.get(s) === 0) ready.push(s);
    }
  }
  if (order.length !== acts.length) {
    const stuck = acts.filter((a) => !order.includes(a.id)).map((a) => a.id);
    throw new Error(`Logic loop detected involving: ${stuck.join(', ')}`);
  }
  return order;
}

/**
 * Walk back from the activity that sets the project finish, following at each
 * step the predecessor (or constraint) that actually drove the early start.
 * This is the "longest path" a planner would present as the critical path.
 */
function traceDrivingPath(
  order: string[],
  res: Record<string, ScheduledActivity>,
  preds: (a: Activity) => Relationship[],
  byId: Map<string, Activity>,
  rs: Record<string, number>,
  projectFinish: number,
): string[] {
  // Prefer the last activity in topological order that finishes at project finish
  let cur = [...order].reverse().find((id) => res[id].ef === projectFinish);
  const path: string[] = [];
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    path.unshift(cur);
    const s = res[cur];
    if (s.status === 'Completed') break;
    const a = byId.get(cur)!;
    let next: string | undefined;
    for (const r of preds(a)) {
      const p = res[r.pred];
      if (p.status === 'Completed') continue;
      const t = requiredStart(r, p.es, p.ef, s.duration);
      const st = rs[cur];
      if (t === st) {
        next = r.pred;
        break;
      }
    }
    cur = next;
  }
  return path;
}
