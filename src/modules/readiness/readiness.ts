import type { Activity, ScheduleResult } from '@/types';
import type { WorkCalendar } from '../scheduling/calendar';
import type { ProjectData } from '../simulation/engine';

/**
 * EXECUTION READINESS
 *
 * Readiness answers: "If the crew turned up on the planned start date, could
 * they actually work?" It is computed from PREREQUISITES, never from reported
 * progress. For each open activity we evaluate four condition families:
 *
 *   1. Logic      – each mandatory predecessor: complete (met), forecast to finish
 *                   by the planned start (partial), or late (unmet).
 *   2. Materials  – procurement packages feeding the activity: accepted (met),
 *                   available by the planned start (partial), late (unmet).
 *   3. Interfaces – blocking interfaces: Agreed/Closed (met), forecast by start
 *                   (partial), late (unmet).
 *   4. Site       – access / permit / approval constraints: resolved (met),
 *                   forecast release by start (partial), late (unmet).
 *
 * Scores: met = 1, partial = 0.5, unmet = 0. Activity readiness = mean score.
 * "Planned start" = start in the contractor's statused (reported) programme;
 * for in-progress work it is the data date (the work must be possible NOW).
 *
 * Execution Readiness Index (ERI) = average readiness of every open
 * activity planned to be in progress within the look-ahead window.
 */

export type CondState = 'met' | 'partial' | 'unmet';
export type CondFamily = 'Logic' | 'Materials' | 'Interface' | 'Site';

export interface ReadinessCondition {
  family: CondFamily;
  ref: string;
  label: string;
  state: CondState;
  evidence: string;
}

export interface ActivityReadiness {
  id: string;
  score: number; // 0..100
  conditions: ReadinessCondition[];
  plannedStart: string;
  inLookAhead: boolean;
}

const SCORE: Record<CondState, number> = { met: 1, partial: 0.5, unmet: 0 };

export function assessReadiness(
  data: ProjectData,
  cal: WorkCalendar,
  reported: ScheduleResult,
  forecast: ScheduleResult,
): Record<string, ActivityReadiness> {
  const D = cal.indexOnOrAfter(data.meta.dataDate);
  const out: Record<string, ActivityReadiness> = {};
  const byId = new Map(data.activities.map((a) => [a.id, a]));

  for (const a of data.activities) {
    if (a.actualFinish) continue;
    const rep = reported.byId[a.id];
    const startIdx = a.actualStart ? D : rep.es;
    const startISO = cal.dateOf(startIdx);
    const conds: ReadinessCondition[] = [];

    // 1 — Logic
    for (const r of a.predecessors) {
      if (r.nature !== 'mandatory') continue;
      const p = byId.get(r.pred)!;
      const fs = forecast.byId[r.pred];
      if (p.actualFinish) {
        conds.push({ family: 'Logic', ref: p.id, label: `${p.id} ${p.name}`, state: 'met', evidence: `Completed ${p.actualFinish}` });
      } else {
        // For FS logic the predecessor must finish; for SS it must have started.
        const needIdx = r.type === 'SS' ? fs.es + r.lag : fs.ef + r.lag;
        const satisfiedNow = r.type === 'SS' && !!p.actualStart && cal.indexOnOrAfter(p.actualStart) + r.lag <= D;
        const state: CondState = satisfiedNow ? 'met' : needIdx <= startIdx ? 'partial' : 'unmet';
        conds.push({
          family: 'Logic', ref: p.id, label: `${p.id} ${p.name}`, state,
          evidence: `${r.type}${r.lag ? ` ${r.lag > 0 ? '+' : ''}${r.lag}` : ''}: forecast ${r.type === 'SS' ? 'start' : 'finish'} ${cal.finishDateOf(fs.ef, fs.es)} vs planned start ${startISO}`,
        });
      }
    }

    // 2 — Materials
    for (const p of data.procurement) {
      if (!p.installActivities.includes(a.id)) continue;
      if (p.acceptance === 'Accepted') {
        conds.push({ family: 'Materials', ref: p.id, label: `${p.id} ${p.package}`, state: 'met', evidence: `Delivered ${p.actualDelivery}, accepted` });
        continue;
      }
      const base = p.actualDelivery ? Math.max(D, cal.indexOnOrAfter(p.actualDelivery)) : cal.indexOnOrAfter(p.forecastDelivery);
      const avail = base + p.acceptanceDaysRemaining + p.stagingDays;
      conds.push({
        family: 'Materials', ref: p.id, label: `${p.id} ${p.package}`, state: avail <= startIdx ? 'partial' : 'unmet',
        evidence: p.actualDelivery
          ? `Delivered ${p.actualDelivery} but ${p.acceptance.toLowerCase()} (${p.inspection}); available ${cal.dateOf(avail)}`
          : `Forecast delivery ${p.forecastDelivery}; available ${cal.dateOf(avail)}`,
      });
    }

    // 3 — Interfaces
    for (const i of data.interfaces) {
      if (!i.blocksStart || !i.affectedActivities.includes(a.id)) continue;
      const ok = i.status === 'Agreed' || i.status === 'Closed';
      const f = cal.indexOnOrAfter(i.forecastResolution);
      conds.push({
        family: 'Interface', ref: i.id, label: `${i.id} ${i.description}`,
        state: ok ? 'met' : f <= startIdx ? 'partial' : 'unmet',
        evidence: `${i.status}; forecast resolution ${i.forecastResolution} (required ${i.requiredBy})`,
      });
    }

    // 4 — Site
    for (const c of data.constraints) {
      if (!c.affectedActivities.includes(a.id)) continue;
      const f = cal.indexOnOrAfter(c.forecastRelease);
      conds.push({
        family: 'Site', ref: c.id, label: `${c.id} ${c.kind}`,
        state: c.status === 'Resolved' ? 'met' : f <= startIdx ? 'partial' : 'unmet',
        evidence: `${c.status}; forecast release ${c.forecastRelease}`,
      });
    }

    const score = conds.length ? (conds.reduce((s, c) => s + SCORE[c.state], 0) / conds.length) * 100 : 100;
    out[a.id] = {
      id: a.id,
      score: Math.round(score),
      conditions: conds,
      plannedStart: startISO,
      inLookAhead: a.type === 'task' && startIdx <= D + data.meta.lookAheadDays,
    };
  }
  return out;
}

/**
 * Execution Readiness Index over the look-ahead window.
 * Each open work front counts equally: a small activity with no access blocks a
 * crew just as completely as a large one, so readiness is not value-weighted.
 */
export function readinessIndex(acts: Activity[], r: Record<string, ActivityReadiness>, filter?: (a: Activity) => boolean): number | null {
  const set = acts.filter((a) => r[a.id]?.inLookAhead && (!filter || filter(a)));
  if (!set.length) return null;
  return set.reduce((s, a) => s + r[a.id].score, 0) / set.length;
}
