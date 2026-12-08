import type { Activity, InterfaceItem, ProcurementPackage, ReadinessItem } from '@/types';
import { bi, dateBi, type Bi } from '@/i18n/text';
import type { ProjectData } from '../simulation/engine';

/**
 * PROGRESS EDITS
 * The baseline (original durations and logic) is immutable. Users update progress:
 * actual start / finish, reported and verified %, remaining duration. Every edit is
 * validated, then the whole network is recalculated.
 */
export interface ActivityPatch {
  reportedPct?: number;
  physicalPct?: number;
  remainingDuration?: number;
  actualStart?: string | null;
  actualFinish?: string | null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Merge a patch into an activity, applying the usual statusing conventions. */
export function mergeActivity(a: Activity, p: ActivityPatch): Activity {
  const n: Activity = { ...a };
  if (p.actualStart !== undefined) n.actualStart = p.actualStart || undefined;
  if (p.actualFinish !== undefined) n.actualFinish = p.actualFinish || undefined;
  if (p.reportedPct !== undefined) n.reportedPct = p.reportedPct;
  if (p.physicalPct !== undefined) n.physicalPct = p.physicalPct;
  if (p.remainingDuration !== undefined) n.remainingDuration = p.remainingDuration;
  if (!n.actualStart) {
    // Not started: no actuals, no progress, full duration remaining.
    n.actualFinish = undefined;
    n.reportedPct = 0; n.physicalPct = 0; n.remainingDuration = n.originalDuration;
  } else if (n.actualFinish) {
    n.reportedPct = 100; n.physicalPct = 100; n.remainingDuration = 0;
  } else if (a.type === 'milestone') {
    n.actualFinish = n.actualStart;
  } else if (!a.actualStart && p.remainingDuration === undefined) {
    // Newly started: estimate remaining work from verified progress.
    n.remainingDuration = Math.max(1, Math.ceil(n.originalDuration * (1 - n.physicalPct / 100)));
  }
  if (a.type === 'milestone') { n.remainingDuration = 0; n.reportedPct = n.actualStart ? 100 : 0; n.physicalPct = n.reportedPct; }
  return n;
}

export function validateActivity(before: Activity, after: Activity, dataDate: string): Bi[] {
  const e: Bi[] = [];
  const dd = dateBi(dataDate);
  for (const [k, v] of [['start', after.actualStart], ['finish', after.actualFinish]] as const) {
    if (v && !ISO.test(v)) e.push(bi(`Actual ${k} is not a valid date.`, `تاريخ ${k === 'start' ? 'البدء' : 'الانتهاء'} الفعلي غير صالح.`));
    else if (v && v > dataDate) e.push(bi(`Actual ${k} cannot be after the data date (${dd.en}).`, `لا يمكن أن يكون تاريخ ${k === 'start' ? 'البدء' : 'الانتهاء'} الفعلي بعد تاريخ البيانات (${dd.ar}).`));
  }
  if (after.actualFinish && after.actualStart && after.actualFinish < after.actualStart) e.push(bi('Actual finish cannot be before actual start.', 'لا يمكن أن يسبق الانتهاء الفعلي البدء الفعلي.'));
  for (const [k, v] of [['Reported', after.reportedPct], ['Verified', after.physicalPct]] as const)
    if (!Number.isFinite(v) || v < 0 || v > 100) e.push(bi(`${k} progress must be between 0 and 100%.`, `يجب أن يكون التقدم ${k === 'Reported' ? 'المُبلغ' : 'المتحقق'} بين 0 و100%.`));
  if (!Number.isInteger(after.remainingDuration) || after.remainingDuration < 0) e.push(bi('Remaining duration must be a whole number of working days ≥ 0.', 'يجب أن تكون المدة المتبقية عدداً صحيحاً من أيام العمل ≥ 0.'));
  if (after.type === 'task' && after.actualStart && !after.actualFinish && after.remainingDuration < 1)
    e.push(bi('An activity in progress needs at least 1 day remaining — or enter an actual finish.', 'النشاط قيد التنفيذ يحتاج يوماً متبقياً على الأقل — أو أدخل تاريخ انتهاء فعلي.'));
  void before;
  return e;
}

export function applyActivityPatch(data: ProjectData, id: string, patch: ActivityPatch): { data: ProjectData; errors: Bi[] } {
  const a = data.activities.find((x) => x.id === id);
  if (!a) return { data, errors: [bi(`Unknown activity ${id}`, `نشاط غير معروف ${id}`)] };
  const n = mergeActivity(a, patch);
  const errors = validateActivity(a, n, data.meta.dataDate);
  if (errors.length) return { data, errors };
  return { data: { ...data, activities: data.activities.map((x) => (x.id === id ? n : x)) }, errors };
}

export function applyItemPatch(data: ProjectData, id: string, patch: Partial<ReadinessItem>): { data: ProjectData; errors: Bi[] } {
  const errors: Bi[] = [];
  if (patch.dueDate !== undefined && !ISO.test(patch.dueDate)) errors.push(bi('Due date is not a valid date.', 'تاريخ الاستحقاق غير صالح.'));
  if (patch.activityIds && patch.activityIds.some((x) => !data.activities.some((a) => a.id === x))) errors.push(bi('Unknown activity in the list.', 'نشاط غير معروف في القائمة.'));
  if (errors.length) return { data, errors };
  const exists = data.items.some((x) => x.id === id);
  const items = exists ? data.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) : [...data.items, { ...(patch as ReadinessItem), id }];
  return { data: { ...data, items }, errors };
}

export function applyProcurementPatch(data: ProjectData, id: string, patch: Partial<ProcurementPackage>): { data: ProjectData; errors: Bi[] } {
  const errors: Bi[] = [];
  if (patch.forecastDelivery !== undefined && !ISO.test(patch.forecastDelivery)) errors.push(bi('Forecast delivery is not a valid date.', 'تاريخ التسليم المتوقع غير صالح.'));
  if (patch.acceptanceDaysRemaining !== undefined && (!Number.isInteger(patch.acceptanceDaysRemaining) || patch.acceptanceDaysRemaining < 0)) errors.push(bi('Acceptance days must be a whole number ≥ 0.', 'أيام القبول يجب أن تكون عدداً صحيحاً ≥ 0.'));
  if (errors.length) return { data, errors };
  return { data: { ...data, procurement: data.procurement.map((x) => (x.id === id ? { ...x, ...patch } : x)) }, errors };
}

export function applyInterfacePatch(data: ProjectData, id: string, patch: Partial<InterfaceItem>): { data: ProjectData; errors: Bi[] } {
  const errors: Bi[] = [];
  if (patch.forecastResolution !== undefined && !ISO.test(patch.forecastResolution)) errors.push(bi('Forecast date is not a valid date.', 'التاريخ المتوقع غير صالح.'));
  if (errors.length) return { data, errors };
  return { data: { ...data, interfaces: data.interfaces.map((x) => (x.id === id ? { ...x, ...patch } : x)) }, errors };
}

export function nextItemId(items: ReadinessItem[]): string {
  const n = items.reduce((m, a) => Math.max(m, Number(a.id.replace(/\D/g, '')) || 0), 0) + 1;
  return `RI-${String(n).padStart(2, '0')}`;
}
