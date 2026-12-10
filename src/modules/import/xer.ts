import type { Activity, CalendarDef, Discipline, Phase, RelType, Relationship } from '@/types';
import { bi, type Bi } from '@/i18n/text';
import { WorkCalendar } from '../scheduling/calendar';
import { runCPM, topologicalOrder } from '../scheduling/cpm';
import type { ProjectData } from '../simulation/engine';

/**
 * PRIMAVERA P6 IMPORT (.xer)
 *
 * Reads the XER text export of a P6 project: tab-separated tables, each introduced by
 * %T (table), %F (fields) and %R (rows). Tables used:
 *   PROJECT   — name, data date (last_recalc_date), start, must-finish-by / scheduled finish
 *   CALENDAR  — work week, holidays and hours per day of the project calendar
 *   PROJWBS   — WBS names (used for the WBS column and to infer discipline)
 *   TASK      — activities, durations (hours → working days), actual dates, progress
 *   TASKPRED  — relationships (FS / SS / FF / SF with lag)
 * What is NOT read: P6 baselines, resources and costs, activity codes, date constraints,
 * activity-specific calendars, level-of-effort and WBS-summary activities. The import
 * report lists everything that was skipped or assumed.
 */

export class ImportError extends Error {
  readonly text: Bi;
  constructor(text: Bi) {
    super(text.en);
    this.text = text;
  }
}

export interface XerTable { fields: string[]; rows: Record<string, string>[] }

export function parseXerTables(text: string): Record<string, XerTable> {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  if (!lines[0]?.startsWith('ERMHDR')) {
    throw new ImportError(bi('This is not a Primavera P6 .xer file (the ERMHDR header line is missing).', 'هذا ليس ملف Primavera P6 بصيغة ‎.xer (سطر الترويسة ERMHDR غير موجود).'));
  }
  const tables: Record<string, XerTable> = {};
  let cur: XerTable | null = null;
  for (const line of lines) {
    const p = line.split('\t');
    if (p[0] === '%T') { cur = tables[p[1]] ??= { fields: [], rows: [] }; }
    else if (p[0] === '%F' && cur) cur.fields = p.slice(1);
    else if (p[0] === '%R' && cur) {
      const row: Record<string, string> = {};
      cur.fields.forEach((f, i) => (row[f] = (p[i + 1] ?? '').trim()));
      cur.rows.push(row);
    }
  }
  return tables;
}

/* -------------------------------------------------------------------------- */
/* Calendar                                                                    */
/* -------------------------------------------------------------------------- */

const isoFromSerial = (n: number) => new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10);

/** P6 clndr_data: days 1–7 = Sunday–Saturday; a day with time intervals ("s|08:00") is a working day. Exceptions without intervals are holidays. */
export function parseCalendarData(data: string): { workDays: number[]; holidays: string[] } {
  const workDays: number[] = [];
  const dow = data.indexOf('DaysOfWeek');
  const exc = data.indexOf('Exceptions');
  if (dow >= 0) {
    const part = data.slice(dow, exc > dow ? exc : undefined);
    for (let d = 1; d <= 7; d++) {
      const at = part.indexOf(`(0||${d}()`);
      if (at < 0) continue;
      const next = d < 7 ? part.indexOf(`(0||${d + 1}()`, at + 1) : -1;
      if (part.slice(at, next > at ? next : undefined).includes('s|')) workDays.push(d - 1);
    }
  }
  const holidays: string[] = [];
  if (exc >= 0) {
    const tail = data.slice(exc);
    const re = /\(d\|(\d+)\)\(([^]*?)\)\)/g;
    for (let m = re.exec(tail); m; m = re.exec(tail)) {
      if (!m[2].includes('s|')) holidays.push(isoFromSerial(Number(m[1])));
    }
  }
  return { workDays, holidays };
}

/* -------------------------------------------------------------------------- */
/* Discipline / phase inference (P6 activity codes are not read)               */
/* -------------------------------------------------------------------------- */

const RULES: [RegExp, Discipline][] = [
  [/scada/i, 'SCADA'],
  [/\bpsd\b|platform screen|screen door/i, 'PSD'],
  [/signal|cbtc|interlock|axle.?count|\bats\b|\batp\b/i, 'Signalling'],
  [/telecom|cctv|radio|\bpis\b|\bpa\b|communicat|fib(re|er)|network/i, 'Telecommunications'],
  [/traction|substation|\btss\b|power|overhead line|\bohl\b|third rail|energi[sz]|\bhv\b|\bmv\b/i, 'Power Supply'],
  [/test|commission|\bist\b|trial/i, 'Testing and Commissioning'],
  [/procure|purchas|supply|deliver|fabricat|manufactur|\bfat\b|steel order/i, 'Procurement'],
  [/architect|fit.?out|finish|\bmep\b|hvac|plumb|ceiling|fa[cç]ade|services/i, 'Architectural'],
  [/civil|excavat|foundation|concrete|structur|viaduct|tunnel|earthwork|pil(e|ing)|track|erect|guideway|station/i, 'Civil'],
  [/system|integrat|interface/i, 'Systems'],
];
function inferDiscipline(text: string): Discipline | null {
  for (const [re, d] of RULES) if (re.test(text)) return d;
  return null;
}
function inferPhase(text: string, d: Discipline): Phase {
  if (/design|drawing|submittal|approv|\bifc\b|\bicd\b/i.test(text)) return 'Engineering and Design';
  if (/mobili[sz]/i.test(text)) return 'Project Mobilization';
  if (/trial/i.test(text)) return 'Trial Running';
  if (/operation|readiness|revenue/i.test(text)) return 'Operational Readiness';
  const byDisc: Record<Discipline, Phase> = {
    'Project Management': 'Project Mobilization',
    Civil: 'Civil and Structural Works',
    Architectural: 'Station Construction and Handover',
    Systems: 'Systems Integration',
    Signalling: 'Signalling Installation',
    Telecommunications: 'Telecommunications Installation',
    SCADA: 'SCADA Installation',
    PSD: 'PSD Installation',
    'Power Supply': 'Power Supply Integration',
    Procurement: 'Systems Procurement',
    'Testing and Commissioning': 'Testing and Commissioning',
  };
  return byDisc[d];
}

/* -------------------------------------------------------------------------- */
/* Import                                                                      */
/* -------------------------------------------------------------------------- */

export interface ImportReport {
  projectName: string;
  projectCode: string;
  otherProjects: string[];
  dataDate: string;
  startDate: string;
  contractDate: string;
  contractSource: 'must-finish-by' | 'scheduled-finish';
  calendarName: string;
  hoursPerDay: number;
  workDays: number[];
  holidays: number;
  activities: number;
  milestones: number;
  completed: number;
  inProgress: number;
  relationships: number;
  skippedSummary: number;
  droppedRelationships: number;
  inferredDiscipline: number;
  notes: Bi[];
}

export interface ImportResult { data: ProjectData; report: ImportReport }

const day = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '');
const num = (s?: string) => (s && s !== '' && Number.isFinite(Number(s)) ? Number(s) : 0);
const REL: Record<string, RelType> = { PR_FS: 'FS', PR_SS: 'SS', PR_FF: 'FF', PR_SF: 'SF' };

export function importXer(text: string, opts: { contractDate?: string } = {}): ImportResult {
  const t = parseXerTables(text);
  const notes: Bi[] = [];
  const projects = t.PROJECT?.rows ?? [];
  const tasks = t.TASK?.rows ?? [];
  if (!projects.length || !tasks.length) {
    throw new ImportError(bi('The file has no PROJECT or TASK table. Export the project from P6 with its activities (File → Export → XER).', 'الملف لا يحتوي على جدول PROJECT أو TASK. صدّر المشروع من P6 مع أنشطته (File ← Export ← XER).'));
  }

  /* Project: the one with the most activities */
  const count = (pid: string) => tasks.filter((r) => r.proj_id === pid).length;
  const proj = [...projects].sort((a, b) => count(b.proj_id) - count(a.proj_id))[0];
  const pid = proj.proj_id;
  const otherProjects = projects.filter((p) => p !== proj && count(p.proj_id) > 0).map((p) => p.proj_short_name);
  if (otherProjects.length) notes.push(bi(`The file holds ${projects.length} projects; the one with the most activities (${proj.proj_short_name}) was imported.`, `الملف يحتوي على ${projects.length} مشاريع؛ تم استيراد المشروع الأكبر (${proj.proj_short_name}).`));

  const wbsRows = (t.PROJWBS?.rows ?? []).filter((w) => w.proj_id === pid || !w.proj_id);
  const wbs = new Map(wbsRows.map((w) => [w.wbs_id, w]));
  const root = wbsRows.find((w) => w.proj_node_flag === 'Y');
  const wbsPath = (id: string) => {
    const names: string[] = [];
    let cur = wbs.get(id);
    for (let k = 0; cur && k < 20 && cur.proj_node_flag !== 'Y'; k++) { names.unshift(cur.wbs_name || cur.wbs_short_name); cur = wbs.get(cur.parent_wbs_id); }
    return names;
  };

  /* Calendar */
  const cals = t.CALENDAR?.rows ?? [];
  const cal = cals.find((c) => c.clndr_id === proj.clndr_id) ?? cals.find((c) => c.default_flag === 'Y') ?? cals[0];
  let hpd = num(cal?.day_hr_cnt) || 8;
  let parsed = cal?.clndr_data ? parseCalendarData(cal.clndr_data) : { workDays: [], holidays: [] };
  if (!parsed.workDays.length) {
    parsed = { workDays: [1, 2, 3, 4, 5], holidays: parsed.holidays };
    notes.push(bi('No readable work week in the project calendar: Monday–Friday assumed.', 'لا يوجد أسبوع عمل مقروء في تقويم المشروع: افتُرض من الإثنين إلى الجمعة.'));
  }
  if (!cal) { hpd = 8; notes.push(bi('No calendar in the file: 8 hours per day assumed.', 'لا يوجد تقويم في الملف: افتُرضت 8 ساعات في اليوم.')); }
  const calendar: CalendarDef = { name: cal?.clndr_name || 'Imported calendar', workDays: parsed.workDays, holidays: parsed.holidays };
  const otherCal = tasks.filter((r) => r.proj_id === pid && r.clndr_id && cal && r.clndr_id !== cal.clndr_id).length;
  if (otherCal) notes.push(bi(`${otherCal} activities use another calendar in P6; the project calendar is applied to all.`, `${otherCal} نشاطاً يستخدم تقويماً آخر في P6؛ طُبّق تقويم المشروع على الجميع.`));

  const dataDate = day(proj.last_recalc_date);
  if (!dataDate) throw new ImportError(bi('The project has no data date (last_recalc_date). Schedule the project in P6 (F9) and export again.', 'لا يوجد تاريخ بيانات للمشروع (last_recalc_date). احسب البرنامج في P6 ‏(F9) ثم صدّره مرة أخرى.'));
  const hrs = (s?: string) => Math.max(0, Math.round(num(s) / hpd));

  /* Activities */
  const mine = tasks.filter((r) => r.proj_id === pid);
  const keep = mine.filter((r) => r.task_type !== 'TT_LOE' && r.task_type !== 'TT_WBS');
  const skippedSummary = mine.length - keep.length;
  if (skippedSummary) notes.push(bi(`${skippedSummary} level-of-effort / WBS-summary activities were skipped (they do not drive logic).`, `تم تخطي ${skippedSummary} نشاطاً من نوع الجهد المستمر أو ملخص WBS (لا تقود المنطق).`));
  if (!keep.length) throw new ImportError(bi('The project has no task or milestone activities.', 'لا يحتوي المشروع على أنشطة أو معالم.'));

  const idOf = new Map(keep.map((r) => [r.task_id, r.task_code || r.task_id]));
  let unmatched = 0;
  let clamped = 0;
  let dupCodes = 0;
  const seen = new Set<string>();
  const acts: Activity[] = keep.map((r) => {
    let id = idOf.get(r.task_id)!;
    if (seen.has(id)) { dupCodes++; id = `${id}#${r.task_id}`; idOf.set(r.task_id, id); }
    seen.add(id);
    const milestone = r.task_type === 'TT_Mile' || r.task_type === 'TT_FinMile';
    const path = wbsPath(r.wbs_id);
    const text = `${r.task_name} ${path.join(' ')}`;
    const guess = inferDiscipline(text);
    if (!guess) unmatched++;
    const discipline: Discipline = guess ?? 'Project Management';
    const od = milestone ? 0 : hrs(r.target_drtn_hr_cnt);
    let as = day(r.act_start_date);
    let af = day(r.act_end_date);
    if (r.status_code === 'TK_Complete' && !af) af = as || dataDate;
    if (af && !as) as = af;
    if (as > dataDate) { as = dataDate; clamped++; }
    if (af > dataDate) { af = dataDate; clamped++; }
    const tH = num(r.target_drtn_hr_cnt);
    const durPct = tH > 0 ? Math.round((100 * (tH - num(r.remain_drtn_hr_cnt))) / tH) : 0;
    const pct = af ? 100 : !as ? 0 : Math.max(0, Math.min(99, r.complete_pct_type === 'CP_Phys' ? Math.round(num(r.phys_complete_pct)) : durPct));
    const w = wbs.get(r.wbs_id);
    return {
      id, name: r.task_name || id, nameAr: r.task_name || id,
      responsible: path[path.length - 1] || proj.proj_short_name,
      isHandover: !milestone && /hand.?over/i.test(r.task_name),
      wbs: w?.wbs_short_name || '—',
      phase: inferPhase(text, discipline), discipline,
      type: milestone ? 'milestone' : 'task',
      originalDuration: od,
      predecessors: [],
      weight: milestone ? 0 : Math.max(1, od),
      actualStart: as || undefined,
      actualFinish: af || undefined,
      reportedPct: pct,
      physicalPct: pct,
      remainingDuration: af ? 0 : as ? hrs(r.remain_drtn_hr_cnt) : od,
      keyMilestone: milestone,
    };
  });
  if (dupCodes) notes.push(bi(`${dupCodes} duplicate activity IDs were made unique with a suffix.`, `تم تمييز ${dupCodes} رمز نشاط مكرر بإضافة لاحقة.`));
  if (clamped) notes.push(bi(`${clamped} actual dates after the data date were set to the data date.`, `${clamped} تاريخاً فعلياً بعد تاريخ البيانات ضُبط على تاريخ البيانات.`));

  /* Relationships */
  const byTask = new Map(keep.map((r, i) => [r.task_id, acts[i]]));
  let relCount = 0;
  let dropped = 0;
  const dedupe = new Set<string>();
  for (const r of t.TASKPRED?.rows ?? []) {
    const succ = byTask.get(r.task_id);
    const pred = byTask.get(r.pred_task_id);
    if (!succ && !pred) continue;
    if (!succ || !pred || (r.pred_proj_id && r.pred_proj_id !== pid)) { dropped++; continue; }
    const type = REL[r.pred_type] ?? 'FS';
    const key = `${pred.id}>${succ.id}>${type}`;
    if (dedupe.has(key) || pred === succ) continue;
    dedupe.add(key);
    const rel: Relationship = { pred: pred.id, type, lag: Math.round(num(r.lag_hr_cnt) / hpd), nature: 'mandatory' };
    succ.predecessors.push(rel);
    relCount++;
  }
  if (dropped) notes.push(bi(`${dropped} relationships to activities outside this project (or to skipped activities) were dropped.`, `تم حذف ${dropped} علاقة مع أنشطة خارج هذا المشروع أو أنشطة متخطاة.`));

  /* Logic loop check */
  let order: string[];
  try {
    order = topologicalOrder(acts, (a) => a.predecessors);
  } catch {
    throw new ImportError(bi('The logic contains a loop (an activity depends on itself through its successors). Fix the loop in P6 and export again.', 'المنطق يحتوي على حلقة (نشاط يعتمد على نفسه عبر الأنشطة اللاحقة). أصلح الحلقة في P6 ثم صدّر مرة أخرى.'));
  }

  /* Dates */
  const starts = acts.map((a) => a.actualStart).filter(Boolean) as string[];
  const plannedStart = day(proj.plan_start_date);
  const startDate = [plannedStart, ...starts].filter(Boolean).sort()[0] ?? dataDate;
  const mustFinish = day(proj.plan_end_date);
  const scheduled = day(proj.scd_end_date);

  /* Order: project start first, latest-finishing activity last (the engine treats these as the network's start and finish). */
  const pos = new Map(order.map((id, i) => [id, i]));
  acts.sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  const wc = new WorkCalendar(calendar, startDate);
  const s = runCPM({ activities: acts, useProgress: true }, wc, dataDate, 0);
  const hasSucc = new Set(acts.flatMap((a) => a.predecessors.map((r) => r.pred)));
  const sinks = acts.filter((a) => !hasSucc.has(a.id));
  // Prefer the latest finish milestone (the project's completion milestone in P6), else the latest-finishing activity.
  const finMiles = sinks.filter((a) => keep.find((r) => idOf.get(r.task_id) === a.id)?.task_type === 'TT_FinMile');
  const last = (finMiles.length ? finMiles : sinks).sort((a, b) => s.byId[b.id].ef - s.byId[a.id].ef)[0];
  if (last) { acts.splice(acts.indexOf(last), 1); acts.push(last); last.keyMilestone = true; }
  const forecastFinish = wc.dateOf(Math.max(0, s.projectFinish - 1));
  const contractDate = opts.contractDate || mustFinish || scheduled || forecastFinish;
  if (!mustFinish && !opts.contractDate) notes.push(bi('P6 has no "must finish by" date for this project: the scheduled finish is used as the contract date. Enter the contractual date below.', 'لا يوجد في P6 تاريخ "يجب الانتهاء بحلول" لهذا المشروع: استُخدم تاريخ الانتهاء المجدول كتاريخ تعاقدي. أدخل التاريخ التعاقدي أدناه.'));

  notes.push(bi('Verified progress is set equal to the P6 progress. Enter measured quantities in an activity record to separate them.', 'التقدم المتحقق مساوٍ لتقدم P6. أدخل الكميات المقاسة في سجل النشاط للتمييز بينهما.'));
  notes.push(bi(`Discipline and phase are inferred from activity and WBS names (P6 activity codes are not read); ${unmatched} activities could not be matched and are filed under Project Management.`, `التخصص والمرحلة مستنتجان من أسماء الأنشطة وWBS (رموز الأنشطة في P6 لا تُقرأ)؛ ${unmatched} نشاطاً لم يُطابق وصُنّف تحت إدارة المشروع.`));
  notes.push(bi('Not imported: P6 baselines, resources, costs, date constraints and the procurement / interface / readiness registers. The baseline here is the imported original durations from the project start.', 'لم يُستورد: خطوط الأساس في P6، والموارد، والتكاليف، وقيود التواريخ، وسجلات المشتريات والواجهات والجاهزية. خط الأساس هنا هو المدد الأصلية المستوردة من بداية المشروع.'));

  const name = root?.wbs_name || proj.proj_short_name || 'Imported project';
  const data: ProjectData = {
    meta: {
      name, code: proj.proj_short_name || 'P6', type: 'Imported P6 schedule', scope: '', client: '—', contractor: '—',
      startDate, dataDate, contractCompletion: contractDate, currency: '',
      criticalTolerance: 0, nearCriticalThreshold: 15, lookAheadDays: 90,
    },
    activities: acts,
    procurement: [], interfaces: [], items: [], facts: {},
    calendar, source: 'p6',
  };
  return {
    data,
    report: {
      projectName: name, projectCode: proj.proj_short_name, otherProjects,
      dataDate, startDate, contractDate, contractSource: mustFinish || opts.contractDate ? 'must-finish-by' : 'scheduled-finish',
      calendarName: calendar.name, hoursPerDay: hpd, workDays: calendar.workDays, holidays: calendar.holidays.length,
      activities: acts.length, milestones: acts.filter((a) => a.type === 'milestone').length,
      completed: acts.filter((a) => a.actualFinish).length, inProgress: acts.filter((a) => a.actualStart && !a.actualFinish).length,
      relationships: relCount, skippedSummary, droppedRelationships: dropped, inferredDiscipline: acts.length - unmatched,
      notes,
    },
  };
}
