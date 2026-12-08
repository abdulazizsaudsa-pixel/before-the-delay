import type { Discipline } from '@/types';
import { bi, dateBi, type Bi } from '@/i18n/text';
import type { Analysis, ScheduleKey } from '../simulation/analysis';
import type { Warning } from '../risk/rules';
import { plannedPctAt, weightedPct } from '../scheduling/progress';
import { readinessIndex } from '../readiness/readiness';

export interface DisciplineRow {
  discipline: Discipline;
  planned: number;
  reported: number;
  physical: number;
  readiness: number | null;
  openActivities: number;
  criticalActivities: number;
}

export function disciplineBreakdown(an: Analysis): DisciplineRow[] {
  const groups = new Map<Discipline, typeof an.data.activities>();
  for (const a of an.data.activities) if (a.weight > 0) (groups.get(a.discipline) ?? groups.set(a.discipline, []).get(a.discipline)!).push(a);
  return [...groups.entries()].map(([discipline, acts]) => ({
    discipline,
    planned: plannedPctAt(acts, an.baseline, an.D),
    reported: weightedPct(acts, (a) => a.reportedPct),
    physical: weightedPct(acts, (a) => a.physicalPct),
    readiness: readinessIndex(an.data.activities, an.readiness, (a) => a.discipline === discipline),
    openActivities: acts.filter((a) => !a.actualFinish).length,
    criticalActivities: acts.filter((a) => an.forecast.byId[a.id].critical && !a.actualFinish).length,
  }));
}

export type Health = 'Green' | 'Amber' | 'Red';

/**
 * Status rule (stated on screen and in the report):
 *  Red   — completion after the contractual date.
 *  Amber — inside the contract but > 10 wd behind baseline, or readiness index < 70 %.
 *  Green — otherwise.
 */
export function scheduleHealth(an: Analysis, which: ScheduleKey): { health: Health; reason: Bi } {
  const fin = an.finishIdx[which];
  const vsContract = fin - an.contractIdx;
  const vsBase = fin - an.baseline.projectFinish;
  if (vsContract > 0) return { health: 'Red', reason: bi(`Completion ${vsContract} wd after the contractual date`, `الإنجاز بعد التاريخ التعاقدي بـ ${vsContract} يوم عمل`) };
  if (vsBase > 10 || (which !== 'reported' && an.metrics.eri < 70))
    return { health: 'Amber', reason: bi(`${vsBase} wd behind baseline; ${-vsContract} wd margin to the contract; readiness ${an.metrics.eri.toFixed(0)}%`, `متأخر ${vsBase} يوم عمل عن خط الأساس؛ هامش ${-vsContract} يوم عمل حتى التاريخ التعاقدي؛ الجاهزية ${an.metrics.eri.toFixed(0)}%`) };
  return { health: 'Green', reason: bi(`Within ${Math.max(0, vsBase)} wd of baseline`, `ضمن ${Math.max(0, vsBase)} يوم عمل من خط الأساس`) };
}

/** Plain-language summary for management, built only from calculated values. */
export function managementSummary(an: Analysis, warnings: Warning[]): Bi[] {
  const m = an.metrics;
  const { cal } = an;
  const d = (i: number) => dateBi(cal.dateOf(i));
  const fc = an.forecast.projectFinish;
  const rep = an.reported.projectFinish;
  const ct = an.contractIdx;
  const crit = warnings.filter((w) => w.severity === 'Critical');
  const blockedSoon = Object.values(an.readiness).filter((r) => r.inLookAhead && !an.data.activities.find((a) => a.id === r.id)!.actualStart && r.blockers.length);
  const cp = an.forecast.criticalPath.filter((id) => !an.data.activities.find((a) => a.id === id)?.actualFinish);
  const cpNames = cp.slice(0, 3).map((id) => an.data.activities.find((a) => a.id === id)!);
  const out: Bi[] = [];

  out.push(bi(
    `Reported progress is ${m.reported.toFixed(1)}% against ${m.planned.toFixed(1)}% planned (${m.progressVariance >= 0 ? '+' : ''}${m.progressVariance.toFixed(1)} points). Verified physical progress is ${m.physical.toFixed(1)}%.`,
    `التقدم المُبلغ ${m.reported.toFixed(1)}% مقابل ${m.planned.toFixed(1)}% مخطط (${m.progressVariance >= 0 ? '+' : ''}${m.progressVariance.toFixed(1)} نقطة). التقدم الفعلي المتحقق ${m.physical.toFixed(1)}%.`));
  out.push(bi(
    `The contractor’s programme shows completion on ${d(rep).en}, inside the contractual date. Once verified progress and the open constraints are linked to the activities they affect, completion moves to ${d(fc).en} — ${fc > ct ? `${fc - ct} working days after` : `${ct - fc} working days inside`} the contractual date.`,
    `يُظهر برنامج المقاول الإنجاز في ${d(rep).ar}. وعند ربط التقدم المتحقق والقيود المفتوحة بالأنشطة التي تؤثر فيها، ينتقل الإنجاز إلى ${d(fc).ar} — ${fc > ct ? `بعد التاريخ التعاقدي بـ ${fc - ct} يوم عمل` : `قبل التاريخ التعاقدي بـ ${ct - fc} يوم عمل`}.`));
  if (cpNames.length) out.push(bi(
    `The critical path now runs through ${cpNames.map((a) => a.name).join(' → ')}.`,
    `يمر المسار الحرج الآن عبر ${cpNames.map((a) => a.nameAr).join(' ← ')}.`));
  out.push(bi(
    `${blockedSoon.length} activit${blockedSoon.length === 1 ? 'y' : 'ies'} due to start in the next ${an.data.meta.lookAheadDays} working days ${blockedSoon.length === 1 ? 'has' : 'have'} a blocked prerequisite; execution readiness is ${m.eri.toFixed(0)}%. ${crit.length} early warning${crit.length === 1 ? ' is' : 's are'} critical.`,
    `${blockedSoon.length} من الأنشطة المقرر بدؤها خلال ${an.data.meta.lookAheadDays} يوم عمل لديها متطلب معطّل؛ جاهزية التنفيذ ${m.eri.toFixed(0)}%. ${crit.length} من الإنذارات المبكرة حرجة.`));
  const applied = an.actions.filter((a) => a.applied);
  if (an.hasScenario || applied.length) {
    const um = an.unmitigated.projectFinish, rc = an.recovery.projectFinish;
    out.push(bi(
      `${an.hasScenario ? `In the selected scenario, completion without intervention is ${d(um).en}. ` : ''}With the ${applied.length} feasible recovery action${applied.length === 1 ? '' : 's'} in the plan it is ${d(rc).en}${rc <= ct ? ', inside the contractual date' : `, still ${rc - ct} working days late`}.`,
      `${an.hasScenario ? `في السيناريو المحدد، الإنجاز دون تدخل ${d(um).ar}. ` : ''}ومع ${applied.length} من إجراءات التعافي الممكنة في الخطة يصبح ${d(rc).ar}${rc <= ct ? '، ضمن التاريخ التعاقدي' : `، وما زال متأخراً ${rc - ct} يوم عمل`}.`));
  }
  return out;
}

export interface ConstraintRow { ref: string; kind: 'register' | 'procurement' | 'interface'; text: Bi; status: string; date: string; owner: string; activities: string[] }

export function openConstraints(an: Analysis): ConstraintRow[] {
  const { data } = an;
  return [
    ...data.items.filter((r) => r.status !== 'Ready').map((r) => ({ ref: r.id, kind: 'register' as const, text: bi(r.description, r.descriptionAr), status: r.status, date: r.dueDate, owner: r.owner, activities: r.activityIds })),
    ...data.procurement.filter((p) => p.acceptance !== 'Accepted').map((p) => ({ ref: p.id, kind: 'procurement' as const, text: bi(`${p.package}: ${p.description}`, `${p.packageAr}: ${p.descriptionAr}`), status: p.acceptance, date: p.actualDelivery ?? p.forecastDelivery, owner: p.owner, activities: p.installActivities })),
    ...data.interfaces.filter((i) => i.status !== 'Agreed' && i.status !== 'Closed').map((i) => ({ ref: i.id, kind: 'interface' as const, text: bi(i.description, i.descriptionAr), status: i.status, date: i.forecastResolution, owner: i.owner, activities: i.affectedActivities })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** Critical path comparison between the reported programme and the current forecast. */
export function criticalPathChange(an: Analysis) {
  const rep = an.reported.criticalPath, fc = an.forecast.criticalPath;
  return { reported: rep, forecast: fc, entered: fc.filter((x) => !rep.includes(x)), left: rep.filter((x) => !fc.includes(x)) };
}
