import type { RecoveryAction, ScheduleResult } from '@/types';
import { bi, dateBi } from '@/i18n/text';
import type { WorkCalendar } from '../scheduling/calendar';
import { statusOf } from '../scheduling/cpm';
import { MAX_CRASH, isResourceDriven, type ForecastMods } from '../simulation/engine';
import { RECOVERY_MEASURES, evaluatePrereqs, type PrereqResult, type RecoveryContext } from './catalog';

/**
 * RECOVERY ACTIONS (user-created)
 *
 * Three kinds of action change the forecast network:
 *  clear-constraint   — the related register item / procurement package / interface is
 *                       cleared by the action's target date (never earlier than the data date).
 *  add-resources      — extra crew on a resource-driven activity from the target date:
 *                       remaining work after that date × 100 / (100 + extra %), capped at
 *                       a 30 % reduction (diminishing returns, congestion).
 *  technical-measure  — applies an option from the recovery library (logic overlap,
 *                       expediting, parallel crews …) if its prerequisites are met.
 * Rejected actions are ignored. An action whose prerequisites fail is reported and NOT
 * applied — the plan never takes credit for something the data does not support.
 */

export interface ActionCheck {
  action: RecoveryAction;
  active: boolean; // not rejected
  feasible: boolean;
  checks: PrereqResult[];
}

/** Activities and float are read from the scenario WITHOUT recovery (one-pass approximation). */
export function checkAction(action: RecoveryAction, ctx: RecoveryContext, cal: WorkCalendar, um: ScheduleResult): ActionCheck {
  const { data, inputs } = ctx;
  const D = cal.indexOnOrAfter(data.meta.dataDate);
  const active = action.status !== 'Rejected';
  const checks: PrereqResult[] = [];
  const tIdx = cal.indexOnOrAfter(action.targetDate || data.meta.dataDate);

  if (action.kind === 'clear-constraint') {
    const ref = action.relatedRef ?? '';
    const it = data.items.find((x) => x.id === ref);
    const p = data.procurement.find((x) => x.id === ref);
    const i = data.interfaces.find((x) => x.id === ref);
    const open = it ? it.status !== 'Ready' : p ? p.acceptance !== 'Accepted' : i ? i.status !== 'Agreed' && i.status !== 'Closed' : false;
    const current = it?.dueDate ?? (p ? (p.actualDelivery ? data.meta.dataDate : p.forecastDelivery) : i?.forecastResolution);
    checks.push({ label: bi('Linked to an open constraint', 'مرتبط بقيد مفتوح'), met: open, evidence: bi(ref ? `${ref} ${open ? 'open' : 'already cleared or not found'}` : 'No constraint selected', ref ? `${ref} ${open ? 'مفتوح' : 'مُعالج أو غير موجود'}` : 'لم يُحدَّد قيد') });
    if (open && current) {
      checks.push({
        label: bi('Target date earlier than the current forecast clearance', 'التاريخ المستهدف أبكر من موعد المعالجة المتوقع حالياً'),
        met: action.targetDate < current,
        evidence: bi(`Target ${dateBi(action.targetDate).en} vs current ${dateBi(current).en}`, `المستهدف ${dateBi(action.targetDate).ar} مقابل الحالي ${dateBi(current).ar}`),
      });
    }
  } else if (action.kind === 'add-resources') {
    const a = data.activities.find((x) => x.id === action.activityId);
    const pct = action.extraCrewPct ?? 0;
    checks.push({ label: bi('Activity selected and not complete', 'نشاط محدد وغير مكتمل'), met: !!a && statusOf(a, true) !== 'Completed', evidence: bi(a ? `${a.id} ${statusOf(a, true)}` : '—', a ? `${a.id}` : '—') });
    if (a) {
      checks.push({ label: bi('Duration is driven by crew numbers (installation / fit-out)', 'المدة تعتمد على عدد الفرق (تركيب / تشطيب)'), met: isResourceDriven(a), evidence: bi(a.phase, a.phase) });
      const blocked = data.items.filter((r) => r.category === 'Resource availability' && r.status === 'Blocked' && r.activityIds.includes(a.id));
      checks.push({ label: bi('No blocked resource item in the register for this activity', 'لا يوجد بند موارد معطّل في السجل لهذا النشاط'), met: !blocked.length, evidence: bi(blocked.map((b) => b.id).join(', ') || 'None', blocked.map((b) => b.id).join('، ') || 'لا يوجد') });
      const s = um.byId[a.id];
      checks.push({ label: bi('Crew arrives before the activity finishes', 'يصل الفريق قبل انتهاء النشاط'), met: tIdx < s.ef, evidence: bi(`Target ${dateBi(action.targetDate).en}; forecast finish ${dateBi(cal.finishDateOf(s.ef, s.es)).en}`, `المستهدف ${dateBi(action.targetDate).ar}؛ الانتهاء المتوقع ${dateBi(cal.finishDateOf(s.ef, s.es)).ar}`) });
    }
    checks.push({ label: bi('Installation resource availability ≥ 90%', 'توفر موارد التركيب ≥ 90%'), met: inputs.resourceAvailability >= 90, evidence: bi(`${inputs.resourceAvailability}%`, `${inputs.resourceAvailability}%`) });
    checks.push({ label: bi('Extra crew between 1% and 100%', 'الفريق الإضافي بين 1% و100%'), met: pct > 0 && pct <= 100, evidence: bi(`+${pct}%`, `+${pct}%`) });
  } else {
    const m = data.source === 'p6' ? undefined : RECOVERY_MEASURES.find((x) => x.id === action.relatedRef);
    if (data.source === 'p6') checks.push({ label: bi('Library options apply to the demonstration network only', 'خيارات المكتبة خاصة بشبكة العرض فقط'), met: false, evidence: bi('Imported P6 schedule', 'برنامج مستورد من P6') });
    else if (!m) checks.push({ label: bi('Option selected from the recovery library', 'خيار محدد من مكتبة التعافي'), met: false, evidence: bi('None', 'لا يوجد') });
    else checks.push(...evaluatePrereqs(m, ctx).results);
  }
  if (action.targetDate && tIdx < D) {
    // A past target date is allowed only for completed actions.
    checks.push({ label: bi('Target date not in the past (unless completed)', 'التاريخ المستهدف ليس في الماضي (إلا إذا اكتمل)'), met: action.status === 'Completed', evidence: bi(dateBi(action.targetDate).en, dateBi(action.targetDate).ar) });
  }
  return { action, active, feasible: checks.every((c) => c.met), checks };
}

/** Apply one feasible action to the forecast levers. */
export function applyAction(action: RecoveryAction, mods: ForecastMods, ctx: RecoveryContext, cal: WorkCalendar, um: ScheduleResult): void {
  const D = cal.indexOnOrAfter(ctx.data.meta.dataDate);
  const tIdx = Math.max(D, cal.indexOnOrAfter(action.targetDate));
  if (action.kind === 'clear-constraint' && action.relatedRef) {
    const prev = mods.clearBy[action.relatedRef];
    mods.clearBy[action.relatedRef] = prev === undefined ? tIdx : Math.min(prev, tIdx);
  } else if (action.kind === 'add-resources' && action.activityId) {
    const s = um.byId[action.activityId];
    const startRef = s.status === 'In Progress' ? D : s.es;
    const factor = Math.max(1 - MAX_CRASH, 100 / (100 + (action.extraCrewPct ?? 0)));
    mods.crew[action.activityId] = { factor, before: Math.max(0, tIdx - startRef), ref: action.id };
  } else if (action.kind === 'technical-measure') {
    RECOVERY_MEASURES.find((x) => x.id === action.relatedRef)?.apply(mods, ctx);
  }
}

export function nextActionId(actions: RecoveryAction[]): string {
  const n = actions.reduce((m, a) => Math.max(m, Number(a.id.replace(/\D/g, '')) || 0), 0) + 1;
  return `ACT-${String(n).padStart(2, '0')}`;
}
