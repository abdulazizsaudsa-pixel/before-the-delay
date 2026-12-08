import type { Activity, ScheduleResult } from '@/types';
import type { WorkCalendar } from './calendar';
import { parseISO, toISO } from './calendar';

/**
 * Weighted progress rules (documented, deterministic):
 *
 *  • Each activity carries a budget weight (fictional SAR M). Milestones weigh 0.
 *  • PLANNED %   at a date = Σ wᵢ × fraction of the BASELINE duration elapsed / Σ w
 *                 (linear distribution of each activity's weight over its baseline dates).
 *  • REPORTED %  = Σ wᵢ × contractor-reported %ᵢ / Σ w
 *  • PHYSICAL %  = Σ wᵢ × verified physical %ᵢ / Σ w
 *  • Historical actual curve is reconstructed by spreading each activity's progress
 *    linearly between its actual start and actual finish (or the data date).
 *  • Forecast curve spreads the remaining physical work linearly over the forecast
 *    remaining dates of the selected scenario.
 */

export function totalWeight(acts: Activity[]) {
  return acts.reduce((s, a) => s + a.weight, 0);
}

export function weightedPct(acts: Activity[], f: (a: Activity) => number): number {
  const W = totalWeight(acts);
  return W ? acts.reduce((s, a) => s + a.weight * f(a), 0) / W : 0;
}

/** Fraction of an interval [s, e) elapsed at index t (0..1). */
function frac(s: number, e: number, t: number) {
  if (e <= s) return t >= s ? 1 : 0;
  return Math.max(0, Math.min(1, (t - s) / (e - s)));
}

export function plannedPctAt(acts: Activity[], baseline: ScheduleResult, t: number): number {
  return weightedPct(acts, (a) => {
    const b = baseline.byId[a.id];
    return frac(b.es, b.ef, t) * 100;
  });
}

export interface CurvePoint {
  date: string;
  planned: number;
  reported?: number;
  physical?: number;
  forecast?: number;
}

/** Monthly S-curve: planned (baseline), reported & physical (history), forecast (scenario). */
export function sCurve(
  acts: Activity[],
  baseline: ScheduleResult,
  forecast: ScheduleResult,
  cal: WorkCalendar,
  dataDate: string,
): CurvePoint[] {
  const D = cal.indexOnOrAfter(dataDate);
  const endIdx = Math.max(baseline.projectFinish, forecast.projectFinish);
  const points: CurvePoint[] = [];
  // Month-end sampling dates
  let d = parseISO(cal.dateOf(0));
  const endDate = cal.dateOf(endIdx);
  const sampleDates: string[] = [];
  while (toISO(d) <= endDate) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    sampleDates.push(toISO(m));
    d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  }
  sampleDates.push(endDate);
  const dataDateInserted = [...new Set([...sampleDates, dataDate])].sort();

  for (const iso of dataDateInserted) {
    const t = Math.min(cal.indexOnOrAfter(iso), endIdx);
    const p: CurvePoint = { date: iso, planned: round1(plannedPctAt(acts, baseline, t)) };
    if (t <= D) {
      p.reported = round1(actualAt(acts, cal, D, t, 'reportedPct'));
      p.physical = round1(actualAt(acts, cal, D, t, 'physicalPct'));
    }
    if (t >= D) {
      p.forecast = round1(
        weightedPct(acts, (a) => {
          const done = a.physicalPct;
          const s = forecast.byId[a.id];
          if (a.actualFinish || done >= 100) return 100;
          const remStart = a.actualStart ? D : s.es;
          return done + (100 - done) * frac(remStart, s.ef, t);
        }),
      );
    }
    points.push(p);
  }
  return points;
}

function actualAt(acts: Activity[], cal: WorkCalendar, D: number, t: number, key: 'reportedPct' | 'physicalPct') {
  return weightedPct(acts, (a) => {
    if (!a.actualStart) return 0;
    const s = cal.indexOnOrAfter(a.actualStart);
    const e = a.actualFinish ? cal.finishIndex(a.actualFinish) : D;
    const pct = a.actualFinish ? 100 : a[key];
    return pct * frac(s, e, t);
  });
}

const round1 = (x: number) => Math.round(x * 10) / 10;
