import type { Relationship } from '@/types';
import { bi, dateBi, type Bi } from '@/i18n/text';
import type { ForecastMods, ProjectData, ScenarioInputs } from '../simulation/engine';

/**
 * LIBRARY OF TECHNICAL RECOVERY OPTIONS
 * Each option declares prerequisites that are checked against the data. An option is
 * applied only when every prerequisite is met, and its benefit is always obtained by
 * re-running CPM, never asserted. Only preferential logic may be removed; mandatory
 * (physical / technical) logic can be overlapped where technically permissible but
 * never deleted.
 */

export type RecoveryCategory =
  | 'Resequencing' | 'Parallel Working' | 'Approval Prioritisation' | 'Procurement Expediting'
  | 'Resource Increase' | 'Interface Resolution' | 'Work Package Revision' | 'Testing Protection';

export const CATEGORY_AR: Record<RecoveryCategory, string> = {
  Resequencing: 'إعادة التسلسل', 'Parallel Working': 'العمل المتوازي', 'Approval Prioritisation': 'أولوية الاعتمادات',
  'Procurement Expediting': 'تسريع التوريد', 'Resource Increase': 'زيادة الموارد', 'Interface Resolution': 'حل الواجهات',
  'Work Package Revision': 'تعديل حزمة العمل', 'Testing Protection': 'حماية نافذة الاختبار',
};

export interface PrereqResult { label: Bi; met: boolean; evidence: Bi }
export interface RecoveryContext { data: ProjectData; inputs: ScenarioInputs }

export interface RecoveryMeasure {
  id: string;
  title: Bi;
  category: RecoveryCategory;
  intervention: Bi;
  affectedActivities: string[];
  assumptions: Bi[];
  introducedRisks: Bi[];
  /** Register item / interface the option clears (used to link an action to a constraint). */
  relatedRef?: string;
  owner: string;
  prerequisites: (ctx: RecoveryContext) => PrereqResult[];
  /** Mutates the forecast levers. Only called when ALL prerequisites are met. */
  apply: (mods: ForecastMods, ctx: RecoveryContext) => void;
}

const act = (ctx: RecoveryContext, id: string) => ctx.data.activities.find((a) => a.id === id)!;
const preds = (ctx: RecoveryContext, mods: ForecastMods, id: string): Relationship[] => mods.logic[id] ?? act(ctx, id).predecessors;
const yes = (v: unknown) => bi(v ? 'Yes' : 'No', v ? 'نعم' : 'لا');

/** Remove a relationship — permitted ONLY for preferential (resource / sequence) logic. */
export function removePreferential(ctx: RecoveryContext, mods: ForecastMods, succ: string, pred: string) {
  const list = preds(ctx, mods, succ);
  const rel = list.find((r) => r.pred === pred);
  if (!rel) return;
  if (rel.nature !== 'preferential') throw new Error(`Refused: ${pred} → ${succ} is mandatory logic and cannot be removed`);
  mods.logic[succ] = list.filter((r) => r !== rel);
}
/** Replace a relationship with an overlapping one (re-sequencing where technically permissible). */
export function replaceRel(ctx: RecoveryContext, mods: ForecastMods, succ: string, pred: string, next: Relationship) {
  mods.logic[succ] = preds(ctx, mods, succ).map((r) => (r.pred === pred ? next : r));
}
const item = (ctx: RecoveryContext, id: string) => ctx.data.items.find((x) => x.id === id);
const iface = (ctx: RecoveryContext, id: string) => ctx.data.interfaces.find((x) => x.id === id);
const pkg = (ctx: RecoveryContext, id: string) => ctx.data.procurement.find((x) => x.id === id);

export const RECOVERY_MEASURES: RecoveryMeasure[] = [
  {
    id: 'RM-01', category: 'Work Package Revision', owner: 'CIVIL',
    title: bi('Sectional handover of NE2 equipment rooms', 'تسليم جزئي لغرف معدات NE2'),
    intervention: bi(
      'Hand over the NE2 signalling and telecom equipment rooms before the whole station is complete — 15 working days before the end of the remaining NE2 fit-out.',
      'تسليم غرف معدات الإشارات والاتصالات في NE2 قبل اكتمال المحطة بالكامل — قبل 15 يوم عمل من نهاية التشطيبات المتبقية.'),
    affectedActivities: ['A4010', 'A4110', 'A6020', 'A7020'],
    assumptions: [
      bi('The last ~15 working days of NE2 fit-out are in public areas, not inside the equipment rooms.', 'آخر 15 يوم عمل تقريباً من التشطيبات في المناطق العامة وليست داخل غرف المعدات.'),
      bi('The rooms can be secured and protected from dust from adjacent works.', 'يمكن تأمين الغرف وحمايتها من غبار الأعمال المجاورة.'),
    ],
    introducedRisks: [bi('Dust or damage to installed equipment from adjacent finishing works', 'غبار أو أضرار للمعدات المركّبة من أعمال التشطيب المجاورة'), bi('More joint inspections and access control', 'زيادة الفحوص المشتركة وضبط الدخول')],
    prerequisites: (ctx) => {
      const a = act(ctx, 'A4010');
      const f = ctx.data.facts.ne2TemporaryProtectionAvailable;
      return [
        { label: bi('NE2 fit-out verified physical progress ≥ 70%', 'الإنجاز الفعلي المتحقق لتشطيبات NE2 ≥ 70%'), met: a.physicalPct >= 70, evidence: bi(`A4010 physical ${a.physicalPct}%`, `الإنجاز الفعلي لـ A4010 = ${a.physicalPct}%`) },
        { label: bi('Temporary protection available for the rooms', 'تتوفر حماية مؤقتة للغرف'), met: !!f, evidence: yes(f) },
      ];
    },
    apply: (mods, ctx) => {
      for (const succ of ['A6020', 'A7020']) replaceRel(ctx, mods, succ, 'A4110', { pred: 'A4010', type: 'FS', lag: -15, nature: 'mandatory', note: 'Sectional handover of equipment rooms (lead 15 wd)' });
    },
  },
  {
    id: 'RM-02', category: 'Parallel Working', owner: 'SIG', relatedRef: 'RI-08',
    title: bi('Second signalling crew — NE2 and NE3 in parallel', 'فريق إشارات ثانٍ — NE2 وNE3 بالتوازي'),
    intervention: bi(
      'Mobilise a second equipment-room crew so NE3 does not wait for NE2. Removes the preferential crew-sequence links NE1 → NE2 → NE3.',
      'تعبئة فريق ثانٍ لغرف المعدات حتى لا تنتظر NE3 انتهاء NE2. يزيل روابط تسلسل الفريق التفضيلية NE1 ← NE2 ← NE3.'),
    affectedActivities: ['A6010', 'A6020', 'A6030'],
    assumptions: [bi('A second qualified crew is available (register item RI-08).', 'يتوفر فريق ثانٍ مؤهل (بند السجل RI-08).'), bi('Supervision and test equipment are enough for two fronts.', 'الإشراف ومعدات الاختبار كافية لجبهتين.')],
    introducedRisks: [bi('Thinner supervision on two fronts', 'إشراف أقل كثافة على جبهتين'), bi('Higher demand on Lot 2 delivery sequencing', 'ضغط أكبر على تسلسل توريد الدفعة 2')],
    prerequisites: (ctx) => {
      const r = item(ctx, 'RI-08');
      return [
        { label: bi('Installation resource availability ≥ 90%', 'توفر موارد التركيب ≥ 90%'), met: ctx.inputs.resourceAvailability >= 90, evidence: bi(`${ctx.inputs.resourceAvailability}%`, `${ctx.inputs.resourceAvailability}%`) },
        { label: bi('Second crew not blocked in the register (RI-08)', 'الفريق الثاني غير معطّل في السجل (RI-08)'), met: !r || r.status !== 'Blocked', evidence: bi(`RI-08 ${r?.status ?? '—'}, due ${dateBi(r?.dueDate).en}`, `RI-08 ${r?.status ?? '—'}، الموعد ${dateBi(r?.dueDate).ar}`) },
        { label: bi('Links removed are preferential, not technical', 'الروابط المحذوفة تفضيلية وليست فنية'), met: true, evidence: bi('A6010→A6020 and A6020→A6030 are preferential', 'A6010←A6020 وA6020←A6030 روابط تفضيلية') },
      ];
    },
    apply: (mods, ctx) => {
      removePreferential(ctx, mods, 'A6020', 'A6010');
      removePreferential(ctx, mods, 'A6030', 'A6020');
      // NE3 still cannot start before the second crew is released: RI-08 stays an SNET on A6030.
    },
  },
  {
    id: 'RM-03', category: 'Procurement Expediting', owner: 'PROC', relatedRef: 'PRC-SIG-02',
    title: bi('Expedite Signalling Lot 2 — air-freight split shipment', 'تسريع الإشارات الدفعة 2 — شحن جوي مجزأ'),
    intervention: bi('Ship the NE2/NE3 interlocking cabinets by air straight after factory acceptance instead of consolidated sea freight (−10 working days on delivery).',
      'شحن خزائن التشابك لمحطتي NE2 وNE3 جواً بعد اختبار المصنع مباشرة بدلاً من الشحن البحري المجمّع (−10 أيام عمل على التسليم).'),
    affectedActivities: ['A5005', 'A6020', 'A6030'],
    assumptions: [bi('Air freight is 10 working days shorter than sea freight.', 'الشحن الجوي أقصر بعشرة أيام عمل من البحري.'), bi('The factory acceptance date holds.', 'موعد اختبار المصنع ثابت.')],
    introducedRisks: [bi('Freight cost premium', 'تكلفة شحن إضافية'), bi('No benefit if factory acceptance fails', 'لا فائدة إذا فشل اختبار المصنع')],
    prerequisites: (ctx) => {
      const p = pkg(ctx, 'PRC-SIG-02')!;
      return [
        { label: bi('Package not yet delivered', 'الحزمة لم تُسلّم بعد'), met: !p.actualDelivery, evidence: bi(p.acceptance, p.actualDelivery ? 'مُسلّمة' : 'غير مُسلّمة') },
        { label: bi('Factory acceptance test scheduled or passed', 'اختبار المصنع مجدول أو ناجح'), met: p.inspection === 'Inspection Scheduled' || p.inspection === 'Passed', evidence: bi(p.inspection, p.inspection === 'Inspection Scheduled' ? 'الفحص مجدول' : p.inspection === 'Passed' ? 'ناجح' : 'غير مجدول') },
      ];
    },
    apply: (mods) => { mods.procShift['PRC-SIG-02'] = (mods.procShift['PRC-SIG-02'] ?? 0) - 10; },
  },
  {
    id: 'RM-04', category: 'Procurement Expediting', owner: 'PSD', relatedRef: 'PRC-PSD-01',
    title: bi('Faster PSD NCR close-out with supplier engineers on site', 'إغلاق أسرع لعدم المطابقة في أبواب الأرصفة بوجود مهندسي المورّد'),
    intervention: bi('The supplier fits replacement door-control boards on site under NCR-PSD-031, halving the remaining acceptance period (30 → 15 working days).',
      'يركّب المورّد لوحات التحكم البديلة في الموقع ضمن NCR-PSD-031، فتنخفض مدة القبول المتبقية إلى النصف (30 ← 15 يوم عمل).'),
    affectedActivities: ['A9000', 'A9010', 'A9020'],
    assumptions: [bi('The root cause is confined to the filter board.', 'السبب الجذري محصور في لوحة الترشيح.')],
    introducedRisks: [bi('A failed re-test puts acceptance back on the original path', 'فشل إعادة الاختبار يعيد القبول إلى مساره الأصلي')],
    prerequisites: (ctx) => {
      const p = pkg(ctx, 'PRC-PSD-01')!;
      const f = ctx.data.facts.ncrRootCauseIdentified;
      return [
        { label: bi('NCR root cause identified', 'تم تحديد السبب الجذري لعدم المطابقة'), met: !!f, evidence: yes(f) },
        { label: bi('Equipment delivered and awaiting acceptance', 'المعدات مُسلّمة وبانتظار القبول'), met: !!p.actualDelivery && p.acceptance === 'Pending Acceptance', evidence: bi(`Delivered ${dateBi(p.actualDelivery).en}, ${p.acceptance}`, `سُلّمت ${dateBi(p.actualDelivery).ar}`) },
      ];
    },
    apply: (mods) => { mods.acceptanceDays['PRC-PSD-01'] = 15; },
  },
  {
    id: 'RM-05', category: 'Resequencing', owner: 'SIG',
    title: bi('Zone-based signalling static testing', 'اختبارات الإشارات الساكنة حسب المناطق'),
    intervention: bi('Start static tests on completed zones while NE3 room installation finishes: tests need NE3 installation only to finish 10 working days before tests complete (FS → FF+10).',
      'بدء الاختبارات الساكنة في المناطق المكتملة أثناء إنهاء تركيب غرفة NE3: يكفي أن ينتهي تركيب NE3 قبل نهاية الاختبارات بعشرة أيام عمل (FS ← FF+10).'),
    affectedActivities: ['A6030', 'A11000'],
    assumptions: [bi('Test zones are electrically and logically independent.', 'مناطق الاختبار مستقلة كهربائياً ومنطقياً.'), bi('NE3 is the last test block.', 'محطة NE3 هي آخر كتلة اختبار.')],
    introducedRisks: [bi('Possible re-testing at zone boundaries', 'احتمال إعادة الاختبار عند حدود المناطق'), bi('Test team works alongside installation crews', 'يعمل فريق الاختبار بجوار فرق التركيب')],
    prerequisites: (ctx) => {
      const f = ctx.data.facts.staticTestProceduresApproved;
      return [{ label: bi('Static test procedures approved', 'إجراءات الاختبار الساكن معتمدة'), met: !!f, evidence: yes(f) }];
    },
    apply: (mods, ctx) => {
      replaceRel(ctx, mods, 'A11000', 'A6030', { pred: 'A6030', type: 'FF', lag: 10, nature: 'mandatory', note: 'Zone-based testing: NE3 tests close 10 wd after NE3 installation' });
    },
  },
  {
    id: 'RM-06', category: 'Resource Increase', owner: 'ARCH',
    title: bi('Additional finishing resources on NE2 fit-out', 'موارد تشطيب إضافية في NE2'),
    intervention: bi('Add a second finishing gang and extended shifts to the remaining NE2 fit-out: remaining duration −25% (largest credible acceleration).',
      'إضافة فريق تشطيب ثانٍ وورديات ممتدة للتشطيبات المتبقية في NE2: خفض المدة المتبقية 25% (أقصى تسريع معقول).'),
    affectedActivities: ['A4010', 'A4110'],
    assumptions: [bi('Work fronts allow two gangs without congestion.', 'جبهات العمل تسمح بفريقين دون ازدحام.'), bi('Extended-shift productivity ≥ 85%.', 'إنتاجية الورديات الممتدة ≥ 85%.')],
    introducedRisks: [bi('Labour cost', 'تكلفة العمالة'), bi('Quality risk on finishes; congestion with the roof rework', 'مخاطر الجودة في التشطيبات؛ ازدحام مع إعادة أعمال السقف')],
    prerequisites: (ctx) => {
      const a = act(ctx, 'A4010');
      return [
        { label: bi('Activity in progress with open work fronts', 'النشاط قيد التنفيذ بجبهات عمل مفتوحة'), met: !!a.actualStart && !a.actualFinish, evidence: bi(a.actualFinish ? 'Completed' : a.actualStart ? 'In progress' : 'Not started', a.actualFinish ? 'مكتمل' : a.actualStart ? 'قيد التنفيذ' : 'لم يبدأ') },
        { label: bi('Resource availability ≥ 100%', 'توفر الموارد ≥ 100%'), met: ctx.inputs.resourceAvailability >= 100, evidence: bi(`${ctx.inputs.resourceAvailability}%`, `${ctx.inputs.resourceAvailability}%`) },
      ];
    },
    apply: (mods) => { mods.durationFactor['A4010'] = 0.75; },
  },
  {
    id: 'RM-07', category: 'Testing Protection', owner: 'TC', relatedRef: 'IF-002',
    title: bi('Early integrated testing on NE1–NE2', 'بدء مبكر لاختبار التكامل في NE1–NE2'),
    intervention: bi('Begin integrated systems testing on NE1–NE2 while PSD–signalling integration completes at NE3 (A12010: FS → SS+10 on A11020).',
      'بدء اختبار تكامل الأنظمة في NE1–NE2 أثناء استكمال تكامل الأبواب مع الإشارات في NE3 (A12010: FS ← SS+10 على A11020).'),
    affectedActivities: ['A11020', 'A12010', 'M12900'],
    assumptions: [bi('IST scripts can be split by station.', 'يمكن تقسيم سيناريوهات الاختبار حسب المحطة.')],
    introducedRisks: [bi('IST re-runs if the door-control interface changes', 'إعادة الاختبار إذا تغيّرت واجهة التحكم بالأبواب')],
    prerequisites: (ctx) => {
      const i = iface(ctx, 'IF-002')!;
      const ok = i.status === 'Agreed' || i.status === 'Closed';
      return [{ label: bi('IF-002 door-control interface agreed', 'الاتفاق على واجهة التحكم بالأبواب IF-002'), met: ok, evidence: bi(`${i.status}, forecast ${dateBi(i.forecastResolution).en}`, `الحالة ${i.status}، المتوقع ${dateBi(i.forecastResolution).ar}`) }];
    },
    apply: (mods, ctx) => {
      replaceRel(ctx, mods, 'A12010', 'A11020', { pred: 'A11020', type: 'SS', lag: 10, nature: 'mandatory', note: 'Partitioned IST' });
    },
  },
  {
    id: 'RM-08', category: 'Interface Resolution', owner: 'CIVIL', relatedRef: 'RI-01',
    title: bi('Temporary dust control and cooling to release NE2 rooms', 'حماية مؤقتة من الغبار وتبريد لتحرير غرف NE2'),
    intervention: bi('Temporary roof sheeting, dust screens and portable cooling over the equipment rooms release them 15 working days before the roof rework is complete (RI-01 and IF-001 clear earlier).',
      'أغطية سقف مؤقتة وحواجز غبار وتبريد متنقل فوق غرف المعدات تحرّرها قبل 15 يوم عمل من اكتمال إعادة أعمال السقف (يُغلق RI-01 وIF-001 مبكراً).'),
    affectedActivities: ['A4110', 'A6020', 'A7020', 'A9010'],
    assumptions: [bi('Temporary measures keep the rooms within equipment environmental limits until permanent HVAC is running.', 'تبقي الإجراءات المؤقتة الغرف ضمن الحدود البيئية للمعدات حتى تشغيل التكييف الدائم.')],
    introducedRisks: [bi('Equipment warranty conditions if limits are exceeded', 'شروط ضمان المعدات عند تجاوز الحدود'), bi('Rework of temporary measures', 'إعادة عمل الإجراءات المؤقتة')],
    prerequisites: (ctx) => {
      const r = item(ctx, 'RI-01');
      const f = ctx.data.facts.ne2TemporaryProtectionAvailable;
      return [
        { label: bi('Temporary protection kit available', 'معدات الحماية المؤقتة متوفرة'), met: !!f, evidence: yes(f) },
        { label: bi('RI-01 roof rework still open', 'إعادة أعمال السقف RI-01 ما زالت مفتوحة'), met: !!r && r.status !== 'Ready', evidence: bi(`RI-01 ${r?.status ?? '—'}`, `RI-01 ${r?.status ?? '—'}`) },
      ];
    },
    apply: (mods) => {
      mods.itemShift['RI-01'] = (mods.itemShift['RI-01'] ?? 0) - 15;
      mods.ifShift['IF-001'] = (mods.ifShift['IF-001'] ?? 0) - 15;
    },
  },
  {
    id: 'RM-09', category: 'Approval Prioritisation', owner: 'ENG', relatedRef: 'RI-03',
    title: bi('Joint approval workshop for DCN-014 (NE3 platform edge)', 'ورشة اعتماد مشتركة لـ DCN-014 (حافة رصيف NE3)'),
    intervention: bi('A joint design-review workshop with the Engineer approves DCN-014 in a single cycle (RI-03 clears 20 working days earlier).',
      'ورشة مراجعة تصميم مشتركة مع المهندس لاعتماد DCN-014 في دورة واحدة (يُغلق RI-03 قبل 20 يوم عمل).'),
    affectedActivities: ['A9020'],
    assumptions: [bi('The Engineer agrees to one combined review cycle.', 'يوافق المهندس على دورة مراجعة موحدة.')],
    introducedRisks: [bi('Approval with comments may need a follow-up submittal', 'قد يتطلب الاعتماد مع ملاحظات تقديماً لاحقاً')],
    prerequisites: (ctx) => {
      const r = item(ctx, 'RI-03');
      const i = iface(ctx, 'IF-005')!;
      return [
        { label: bi('Approval still open', 'الاعتماد ما زال مفتوحاً'), met: !!r && r.status !== 'Ready', evidence: bi(`RI-03 ${r?.status ?? '—'}`, `RI-03 ${r?.status ?? '—'}`) },
        { label: bi('As-built survey (IF-005) available before the workshop', 'المسح كما نُفّذ (IF-005) متاح قبل الورشة'), met: !!r && i.forecastResolution <= r.dueDate, evidence: bi(`IF-005 ${dateBi(i.forecastResolution).en} vs RI-03 ${dateBi(r?.dueDate).en}`, `IF-005 ${dateBi(i.forecastResolution).ar} مقابل RI-03 ${dateBi(r?.dueDate).ar}`) },
      ];
    },
    apply: (mods) => { mods.itemShift['RI-03'] = (mods.itemShift['RI-03'] ?? 0) - 20; },
  },
];

export function evaluatePrereqs(m: RecoveryMeasure, ctx: RecoveryContext) {
  const results = m.prerequisites(ctx);
  return { results, feasible: results.every((r) => r.met) };
}
