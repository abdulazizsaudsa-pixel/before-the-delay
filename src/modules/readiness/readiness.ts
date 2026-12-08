import type { Activity, ReadinessCategory, ReadyStatus, ScheduleResult } from '@/types';
import { READINESS_CATEGORIES } from '@/types';
import { bi, dateBi, type Bi } from '@/i18n/text';
import type { WorkCalendar } from '../scheduling/calendar';
import type { ProjectData } from '../simulation/engine';

/**
 * EXECUTION READINESS
 *
 * Readiness answers one question: "If the crew turned up on the planned start
 * date, could they actually work?" It is assessed from PREREQUISITES and is never
 * derived from reported progress — an activity can be 90 % "complete" and still
 * have no access to its remaining work front.
 *
 * Seven categories are checked for every open activity. Each check is Ready,
 * Pending or Blocked:
 *
 *   Site handover          handover activities it depends on + register items.
 *   Approved drawings      register items.
 *   Material availability  procurement packages feeding the activity.
 *   Permits and access     register items.
 *   Interface clearance    interface register.
 *   Resource availability  register items.
 *   Predecessor completion all other mandatory predecessors in the logic.
 *
 * Derived checks:   Ready = done · Pending = forecast to clear by the planned start
 *                   · Blocked = forecast to clear AFTER the planned start (or rejected).
 * Register items:   the planner's own status is shown, but an item still open on its
 *                   due date that falls after the planned start is treated as Blocked
 *                   for that activity — the start date cannot be met.
 * A category with no conditions is "not applicable" and does not count.
 *
 * Planned start = start in the contractor's statused programme (what the site
 * team is working to). For work already in progress it is the data date.
 * Score: Ready 1, Pending 0.5, Blocked 0; activity readiness = mean of applicable
 * categories. Execution Readiness Index (ERI) = unweighted mean over work fronts
 * planned to be active within the look-ahead window.
 */

export interface ReadinessCondition {
  category: ReadinessCategory;
  ref: string; // activity / item / package / interface ID
  label: Bi;
  status: ReadyStatus;
  /** Date the condition is expected to be cleared (ISO), if known. */
  clearDate?: string;
  evidence: Bi;
  /** True if the condition will not clear before the planned start. */
  late: boolean;
  owner?: string;
}

export interface CategoryResult {
  category: ReadinessCategory;
  status: ReadyStatus | 'n/a';
  conditions: ReadinessCondition[];
}

export interface ActivityReadiness {
  id: string;
  score: number; // 0..100
  categories: CategoryResult[];
  conditions: ReadinessCondition[];
  plannedStart: string;
  plannedStartIdx: number;
  inLookAhead: boolean;
  /** All applicable categories Ready. */
  readyToStart: boolean;
  blockers: ReadinessCondition[];
}

export const STATUS_SCORE: Record<ReadyStatus, number> = { Ready: 1, Pending: 0.5, Blocked: 0 };
const RANK: Record<ReadyStatus, number> = { Ready: 0, Pending: 1, Blocked: 2 };
export const worst = (a: ReadyStatus, b: ReadyStatus): ReadyStatus => (RANK[a] >= RANK[b] ? a : b);

export function assessReadiness(
  data: ProjectData,
  cal: WorkCalendar,
  reported: ScheduleResult,
  forecast: ScheduleResult,
): Record<string, ActivityReadiness> {
  const D = cal.indexOnOrAfter(data.meta.dataDate);
  const out: Record<string, ActivityReadiness> = {};
  const byId = new Map(data.activities.map((a) => [a.id, a]));
  const finishISO = (id: string) => cal.finishDateOf(forecast.byId[id].ef, forecast.byId[id].es);

  for (const a of data.activities) {
    if (a.actualFinish || a.type === 'milestone') continue;
    const startIdx = a.actualStart ? D : reported.byId[a.id].es;
    const startISO = cal.dateOf(startIdx);
    const startBi = dateBi(startISO);
    const conds: ReadinessCondition[] = [];
    const derived = (doneNow: boolean, clearIdx: number) => {
      const late = !doneNow && clearIdx > startIdx;
      return { status: (doneNow ? 'Ready' : late ? 'Blocked' : 'Pending') as ReadyStatus, late };
    };

    /* Logic: handover predecessors → Site handover; others → Predecessor completion */
    for (const r of a.predecessors) {
      if (r.nature !== 'mandatory') continue;
      const p = byId.get(r.pred);
      if (!p) continue;
      const cat: ReadinessCategory = p.isHandover ? 'Site handover' : 'Predecessor completion';
      const fs = forecast.byId[p.id];
      const ssMet = r.type === 'SS' && !!p.actualStart && cal.indexOnOrAfter(p.actualStart) + r.lag <= D;
      const done = !!p.actualFinish || ssMet;
      const needIdx = r.type === 'SS' ? fs.es + r.lag : fs.ef + r.lag;
      const { status, late } = derived(done, needIdx);
      const when = r.type === 'SS' ? cal.dateOf(fs.es) : finishISO(p.id);
      conds.push({
        category: cat, ref: p.id, label: bi(p.name, p.nameAr), status, late, owner: p.responsible,
        clearDate: done ? p.actualFinish ?? p.actualStart : when,
        evidence: done
          ? bi(p.actualFinish ? `Completed ${dateBi(p.actualFinish).en}` : `Started ${dateBi(p.actualStart).en}`, p.actualFinish ? `اكتمل في ${dateBi(p.actualFinish).ar}` : `بدأ في ${dateBi(p.actualStart).ar}`)
          : bi(
              `Forecast ${r.type === 'SS' ? 'start' : 'finish'} ${dateBi(when).en} vs planned start ${startBi.en}`,
              `${r.type === 'SS' ? 'البدء' : 'الانتهاء'} المتوقع ${dateBi(when).ar} مقابل البدء المخطط ${startBi.ar}`,
            ),
      });
    }

    /* Material availability */
    for (const p of data.procurement) {
      if (!p.installActivities.includes(a.id)) continue;
      if (p.acceptance === 'Accepted') {
        conds.push({ category: 'Material availability', ref: p.id, label: bi(p.package, p.packageAr), status: 'Ready', late: false, owner: p.owner, clearDate: p.actualDelivery,
          evidence: bi(`Delivered ${dateBi(p.actualDelivery).en} and accepted`, `سُلّمت في ${dateBi(p.actualDelivery).ar} وتم قبولها`) });
        continue;
      }
      const base = p.actualDelivery ? Math.max(D, cal.indexOnOrAfter(p.actualDelivery)) : cal.indexOnOrAfter(p.forecastDelivery);
      const avail = base + p.acceptanceDaysRemaining + p.stagingDays;
      const d = derived(false, avail);
      const status: ReadyStatus = p.acceptance === 'Rejected' ? 'Blocked' : d.status;
      conds.push({
        category: 'Material availability', ref: p.id, label: bi(p.package, p.packageAr), status, late: d.late || status === 'Blocked', owner: p.owner, clearDate: cal.dateOf(avail),
        evidence: p.actualDelivery
          ? bi(`Delivered ${dateBi(p.actualDelivery).en}, not yet accepted (${p.inspection}); usable from ${dateBi(cal.dateOf(avail)).en}`,
               `سُلّمت في ${dateBi(p.actualDelivery).ar} ولم تُقبل بعد؛ قابلة للاستخدام من ${dateBi(cal.dateOf(avail)).ar}`)
          : bi(`Forecast delivery ${dateBi(p.forecastDelivery).en}; usable on site from ${dateBi(cal.dateOf(avail)).en} (after acceptance and staging)`,
               `التسليم المتوقع ${dateBi(p.forecastDelivery).ar}؛ قابلة للاستخدام في الموقع من ${dateBi(cal.dateOf(avail)).ar} (بعد القبول والتجهيز)`),
      });
    }

    /* Interface clearance */
    for (const i of data.interfaces) {
      if (!i.affectedActivities.includes(a.id)) continue;
      const ok = i.status === 'Agreed' || i.status === 'Closed';
      const d = derived(ok, cal.indexOnOrAfter(i.forecastResolution));
      // A non-blocking interface can only make the activity Pending.
      const status: ReadyStatus = !i.blocksStart && d.status === 'Blocked' ? 'Pending' : d.status;
      conds.push({
        category: 'Interface clearance', ref: i.id, label: bi(i.description, i.descriptionAr), status, late: d.late && i.blocksStart, owner: i.owner, clearDate: i.forecastResolution,
        evidence: ok
          ? bi(`Interface ${i.status.toLowerCase()}`, i.status === 'Agreed' ? 'الواجهة متفق عليها' : 'الواجهة مغلقة')
          : bi(`${i.status}; forecast agreement ${dateBi(i.forecastResolution).en} (required ${dateBi(i.requiredBy).en})`,
               `${i.status === 'Open' ? 'مفتوحة' : 'قيد المراجعة'}؛ الاتفاق المتوقع ${dateBi(i.forecastResolution).ar} (المطلوب ${dateBi(i.requiredBy).ar})`),
      });
    }

    /* Register items (site handover, drawings, permits/access, resources) */
    for (const r of data.items) {
      if (!r.activityIds.includes(a.id)) continue;
      const due = cal.indexOnOrAfter(r.dueDate);
      const late = r.status !== 'Ready' && Math.max(due, D) > startIdx;
      const status: ReadyStatus = r.status === 'Ready' ? 'Ready' : late ? 'Blocked' : r.status;
      conds.push({
        category: r.category, ref: r.id, label: bi(r.description, r.descriptionAr), status, late, owner: r.owner, clearDate: r.dueDate,
        evidence: r.status === 'Ready'
          ? bi('Cleared', 'تمت المعالجة')
          : bi(`Register status ${r.status}; due ${dateBi(r.dueDate).en} vs planned start ${startBi.en}`,
               `الحالة في السجل: ${r.status === 'Blocked' ? 'معطّل' : 'قيد المتابعة'}؛ موعد الإغلاق ${dateBi(r.dueDate).ar} مقابل البدء المخطط ${startBi.ar}`),
      });
    }

    const categories: CategoryResult[] = READINESS_CATEGORIES.map((c) => {
      const list = conds.filter((x) => x.category === c);
      return { category: c, conditions: list, status: list.length ? list.map((x) => x.status).reduce(worst, 'Ready' as ReadyStatus) : 'n/a' };
    });
    const applicable = categories.filter((c) => c.status !== 'n/a');
    const score = applicable.length ? (applicable.reduce((s, c) => s + STATUS_SCORE[c.status as ReadyStatus], 0) / applicable.length) * 100 : 100;
    out[a.id] = {
      id: a.id,
      score: Math.round(score),
      categories,
      conditions: conds,
      plannedStart: startISO,
      plannedStartIdx: startIdx,
      inLookAhead: startIdx <= D + data.meta.lookAheadDays,
      readyToStart: applicable.every((c) => c.status === 'Ready'),
      blockers: conds.filter((c) => c.status === 'Blocked'),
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

/** Not-started activities due to start within the look-ahead window, with what stops them. */
export function upcomingStarts(data: ProjectData, r: Record<string, ActivityReadiness>) {
  return data.activities
    .filter((a) => !a.actualStart && r[a.id]?.inLookAhead)
    .map((a) => r[a.id])
    .sort((x, y) => x.plannedStartIdx - y.plannedStartIdx);
}
