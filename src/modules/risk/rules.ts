import type { Activity, Discipline, ScheduleResult } from '@/types';
import { bi, dateBi, joinBi, type Bi } from '@/i18n/text';
import type { Analysis } from '../simulation/analysis';
import { downstream, edgesOf } from '../dependencies/graph';

/**
 * EARLY-WARNING RULES — deterministic and transparent.
 *
 * Every warning comes from an explicit rule evaluated against the registers and the
 * calculated schedules (scenario without intervention). Each one states:
 *   1. what happened, 2. the evidence (values read from the data), 3. the affected
 *   activities and milestones, 4. why management should care, 5. the action to
 *   consider, and 6. the responsible owner.
 * Severity is not a score: it is a fixed rule on total float and the contract position,
 * and the rule applied is shown with every warning.
 */

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
export type RuleId = 'R01' | 'R02' | 'R03' | 'R04' | 'R05' | 'R06' | 'R07' | 'R08' | 'R09' | 'R10';

export const RULES: Record<RuleId, { title: Bi; test: Bi }> = {
  R01: { title: bi('Progress without readiness', 'تقدم دون جاهزية'), test: bi('In-progress activity whose reported progress exceeds verified progress by ≥ 8 points, or whose remaining work is blocked.', 'نشاط قيد التنفيذ يزيد تقدمه المُبلغ عن المتحقق بـ 8 نقاط أو أكثر، أو أن عمله المتبقي معطّل.') },
  R02: { title: bi('Late civil handover', 'تأخر التسليم المدني'), test: bi('Handover activity forecast to finish after the planned start of the systems work that depends on it.', 'نشاط تسليم متوقع انتهاؤه بعد البدء المخطط لأعمال الأنظمة المعتمدة عليه.') },
  R03: { title: bi('Drawings / approvals not in place', 'المخططات أو الاعتمادات غير جاهزة'), test: bi('Open "Approved drawings" item due after the planned start, or a design activity forecast to finish later than reported.', 'بند "مخططات معتمدة" مفتوح موعده بعد البدء المخطط، أو نشاط تصميم يتوقع انتهاؤه بعد الموعد المُبلغ.') },
  R04: { title: bi('Material late for installation', 'تأخر المواد عن التركيب'), test: bi('Equipment usable on site (delivery + acceptance + staging) after the first planned installation start.', 'المعدات قابلة للاستخدام (تسليم + قبول + تجهيز) بعد أول بدء مخطط للتركيب.') },
  R05: { title: bi('Delivered but not accepted', 'مُسلّمة وغير مقبولة'), test: bi('Package delivered, acceptance outstanding, installation not started.', 'حزمة مُسلّمة، القبول معلّق، والتركيب لم يبدأ.') },
  R06: { title: bi('Access, permit or resource not ready', 'الوصول أو التصريح أو الموارد غير جاهزة'), test: bi('Open register item (site, permits/access, resources) due after the planned start of an activity it affects.', 'بند مفتوح في السجل (الموقع، التصاريح/الوصول، الموارد) موعده بعد البدء المخطط لنشاط يؤثر فيه.') },
  R07: { title: bi('Testing squeezed by installation', 'الاختبارات مضغوطة بالتركيب'), test: bi('Integration / testing activity forecast to start ≥ 5 working days later than the reported programme.', 'نشاط تكامل أو اختبار يُتوقع بدؤه بعد البرنامج المُبلغ بخمسة أيام عمل أو أكثر.') },
  R08: { title: bi('Interface not agreed in time', 'واجهة لم يُتفق عليها في الوقت'), test: bi('Open interface forecast to be agreed after its required date.', 'واجهة مفتوحة يُتوقع الاتفاق عليها بعد التاريخ المطلوب.') },
  R09: { title: bi('Float erosion', 'تآكل الفائض الزمني'), test: bi('Activity that has lost ≥ 10 working days of float since the baseline and is now near-critical.', 'نشاط فقد 10 أيام عمل أو أكثر من فائضه منذ خط الأساس وأصبح قريباً من الحرج.') },
  R10: { title: bi('Milestone later than reported', 'معلم متأخر عن المُبلغ'), test: bi('Key milestone forecast later than the contractor’s reported programme shows.', 'معلم رئيسي متوقع بعد التاريخ الذي يظهره البرنامج المُبلغ من المقاول.') },
};

export interface Warning {
  id: string;
  rule: RuleId;
  severity: Severity;
  severityBasis: Bi;
  activityId: string;
  discipline: Discipline;
  title: Bi;
  whatHappened: Bi;
  evidence: Bi[];
  affected: string[];
  milestones: string[];
  whyItMatters: Bi;
  action: Bi;
  owner: string;
  /** Activity / register / package / interface IDs this warning is built from. */
  sources: string[];
  /** Latest date to act without moving completion (late start of the affected activity); null = act now. */
  resolveBy: string | null;
  totalFloat: number | null;
  slipVsReported: number;
}

export const SEV_RANK: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
export const SEV_AR: Record<Severity, string> = { Critical: 'حرج', High: 'مرتفع', Medium: 'متوسط', Low: 'منخفض' };

type Draft = Omit<Warning, 'id' | 'severity' | 'severityBasis' | 'resolveBy' | 'totalFloat' | 'slipVsReported' | 'milestones' | 'whyItMatters'> & {
  whyItMatters?: Bi;
  severityFrom?: string; // activity used for severity (default: activityId)
};

export function detectRisks(an: Analysis): Warning[] {
  const { data, cal, reported, D } = an;
  const sc = an.unmitigated;
  const acts = data.activities;
  const byId = new Map(acts.map((a) => [a.id, a]));
  const edges = edgesOf(acts);
  const keyMs = new Set(acts.filter((a) => a.keyMilestone).map((a) => a.id));
  const late = sc.projectFinish > an.contractIdx;
  const tol = data.meta.criticalTolerance;
  const near = data.meta.nearCriticalThreshold;
  const out: Omit<Warning, 'id'>[] = [];

  const dt = (i: number) => dateBi(cal.dateOf(i));
  const fin = (s: ScheduleResult, id: string) => dateBi(cal.finishDateOf(s.byId[id].ef, s.byId[id].es));
  const nm = (id: string) => { const a = byId.get(id)!; return bi(a.name, a.nameAr); };
  const tf = (id: string) => sc.byId[id]?.totalFloat ?? null;
  const plannedStart = (id: string) => (byId.get(id)!.actualStart ? D : reported.byId[id].es);
  const milestonesOf = (id: string) => [...downstream(id, edges)].filter((x) => keyMs.has(x));
  const mostExposed = (ids: string[]) => ids.reduce((m, id) => ((tf(id) ?? 1e9) < (tf(m) ?? 1e9) ? id : m), ids[0]);

  const severity = (id: string): { s: Severity; basis: Bi } => {
    const f = tf(id);
    if (f === null) return { s: 'Low', basis: bi('Activity complete — no float to protect.', 'النشاط مكتمل — لا يوجد فائض لحمايته.') };
    if (f <= tol && late) return { s: 'Critical', basis: bi(`No float (${f} wd) and the forecast completion is after the contractual date.`, `لا يوجد فائض (${f} يوم عمل) والإنجاز المتوقع بعد التاريخ التعاقدي.`) };
    if (f <= tol) return { s: 'High', basis: bi(`On the critical path (${f} wd float); completion still inside the contractual date.`, `على المسار الحرج (${f} يوم عمل فائض)؛ الإنجاز ما زال ضمن التاريخ التعاقدي.`) };
    if (f <= near) return { s: 'High', basis: bi(`Near-critical: ${f} wd float (threshold ${near} wd).`, `قريب من الحرج: ${f} يوم عمل فائض (الحد ${near} يوم عمل).`) };
    if (f <= 40) return { s: 'Medium', basis: bi(`${f} wd float (between ${near} and 40 wd).`, `${f} يوم عمل فائض (بين ${near} و40 يوم عمل).`) };
    return { s: 'Low', basis: bi(`${f} wd float (more than 40 wd).`, `${f} يوم عمل فائض (أكثر من 40 يوم عمل).`) };
  };

  const why = (id: string): Bi => {
    const f = tf(id);
    const ms = milestonesOf(id);
    const msEn = ms.map((m) => byId.get(m)!.name).join(', ');
    const msAr = ms.map((m) => byId.get(m)!.nameAr).join('، ');
    const slip = sc.byId[id].es - reported.byId[id].es;
    const parts: Bi[] = [];
    if (f !== null && f <= tol) parts.push(bi(`It is on the critical path: each working day lost here moves ${ms.length ? msEn + ' and ' : ''}project completion by a day.`, `النشاط على المسار الحرج: كل يوم عمل يُفقد هنا يؤخر ${ms.length ? msAr + ' و' : ''}إنجاز المشروع يوماً.`));
    else if (f !== null) parts.push(bi(`It has ${f} working days of float${ms.length ? `; any further loss beyond that moves ${msEn}` : ''}.`, `لديه ${f} يوم عمل من الفائض${ms.length ? `؛ أي تأخير يتجاوز ذلك يؤخر ${msAr}` : ''}.`));
    if (slip > 0) parts.push(bi(`The reported programme does not show this yet: forecast start is ${slip} working days later than reported.`, `البرنامج المُبلغ لا يُظهر ذلك بعد: البدء المتوقع متأخر ${slip} يوم عمل عن المُبلغ.`));
    if (late && f !== null && f <= tol) parts.push(bi(`Forecast completion ${dt(sc.projectFinish).en} is ${sc.projectFinish - an.contractIdx} working days after the contractual date.`, `الإنجاز المتوقع ${dt(sc.projectFinish).ar} بعد التاريخ التعاقدي بـ ${sc.projectFinish - an.contractIdx} يوم عمل.`));
    return joinBi(parts, ' ', ' ');
  };

  const push = (d: Draft) => {
    const sevId = d.severityFrom ?? d.activityId;
    const sv = severity(sevId);
    const s = sc.byId[sevId];
    const resolveBy = s.status !== 'Not Started' || s.ls <= D ? null : cal.dateOf(s.ls);
    const ms = [...new Set([...d.affected, sevId].flatMap((x) => milestonesOf(x)))];
    const { severityFrom: _sf, ...rest } = d;
    void _sf;
    out.push({
      ...rest,
      severity: sv.s,
      severityBasis: sv.basis,
      whyItMatters: d.whyItMatters ?? why(sevId),
      milestones: ms,
      resolveBy,
      totalFloat: tf(sevId),
      slipVsReported: s.es - reported.byId[sevId].es,
    });
  };

  /* R01 — progress without readiness */
  for (const a of acts) {
    if (!a.actualStart || a.actualFinish || a.type === 'milestone') continue;
    const gap = a.reportedPct - a.physicalPct;
    const rd = an.readiness[a.id];
    const blockers = rd?.blockers ?? [];
    if (gap < 8 && !blockers.length) continue;
    const physRem = Math.ceil(a.originalDuration * (1 - a.physicalPct / 100));
    const finShift = sc.byId[a.id].ef - reported.byId[a.id].ef;
    push({
      rule: 'R01', activityId: a.id, discipline: a.discipline, owner: a.responsible,
      title: bi(`${a.name}: reported ahead of what is verified`, `${a.nameAr}: المُبلغ أعلى من المتحقق`),
      whatHappened: gap >= 8
        ? bi(`Reported at ${a.reportedPct}%, but measured quantities support ${a.physicalPct}%. The schedule assumes ${a.remainingDuration} working days remain; verified progress implies about ${physRem}.`,
             `أُبلغ عن إنجاز ${a.reportedPct}%، لكن الكميات المقاسة تدعم ${a.physicalPct}% فقط. يفترض البرنامج بقاء ${a.remainingDuration} يوم عمل، بينما يشير الإنجاز المتحقق إلى نحو ${physRem}.`)
        : bi('Work is under way, but part of the remaining work front is not available.', 'العمل جارٍ، لكن جزءاً من جبهة العمل المتبقية غير متاح.'),
      evidence: [
        bi(`Reported ${a.reportedPct}% · verified ${a.physicalPct}% · gap ${gap} pts`, `المُبلغ ${a.reportedPct}% · المتحقق ${a.physicalPct}% · الفرق ${gap} نقطة`),
        bi(`Forecast finish ${fin(sc, a.id).en} vs reported ${fin(reported, a.id).en}${finShift > 0 ? ` (+${finShift} wd)` : ''}`, `الانتهاء المتوقع ${fin(sc, a.id).ar} مقابل المُبلغ ${fin(reported, a.id).ar}${finShift > 0 ? ` (+${finShift} يوم عمل)` : ''}`),
        ...blockers.map((b) => bi(`${b.ref} blocked — ${b.label.en}`, `${b.ref} معطّل — ${b.label.ar}`)),
      ],
      affected: [a.id], sources: [a.id, ...blockers.map((b) => b.ref)],
      action: gap >= 8
        ? bi(`Re-status ${a.id} on measured quantities (about ${physRem} wd remaining), agree a quantity-based progress rule with the contractor, and issue a look-ahead for the outstanding scope.`,
             `إعادة تحديث حالة ${a.id} بناءً على الكميات المقاسة (نحو ${physRem} يوم عمل متبقٍ)، والاتفاق مع المقاول على قاعدة تقدم مبنية على الكميات، وإصدار خطة قصيرة للأعمال المتبقية.`)
        : bi(`Check work-front availability daily and move crews to unrestricted areas until ${blockers.map((b) => b.ref).join(', ')} is cleared.`, `التحقق يومياً من توفر جبهات العمل ونقل الفرق إلى المناطق غير المقيدة حتى معالجة ${blockers.map((b) => b.ref).join('، ')}.`),
    });
  }

  /* R02 — civil handover late for systems installation */
  const SYSTEMS: Discipline[] = ['Signalling', 'Telecommunications', 'SCADA', 'PSD', 'Power Supply'];
  for (const h of acts.filter((a) => a.isHandover && !a.actualFinish)) {
    const hEF = sc.byId[h.id].ef;
    const blocked = acts.filter((s) => SYSTEMS.includes(s.discipline) && !s.actualStart && s.predecessors.some((r) => r.pred === h.id && r.type === 'FS') && hEF > reported.byId[s.id].es);
    if (!blocked.length) continue;
    const worstId = mostExposed(blocked.map((b) => b.id));
    const conds = [...data.interfaces.filter((i) => i.affectedActivities.includes(h.id) && i.status !== 'Agreed' && i.status !== 'Closed').map((i) => i.id),
      ...data.items.filter((r) => r.activityIds.includes(h.id) && r.status !== 'Ready').map((r) => r.id)];
    const drv = sc.byId[h.id].driver;
    push({
      rule: 'R02', activityId: h.id, discipline: h.discipline, owner: h.responsible, severityFrom: worstId,
      title: bi(`${h.name} is later than the systems work needs it`, `${h.nameAr} متأخر عن حاجة أعمال الأنظمة`),
      whatHappened: bi(`The handover is now forecast for ${fin(sc, h.id).en}. ${blocked.length} systems activit${blocked.length > 1 ? 'ies are' : 'y is'} planned to start before then and cannot.`,
        `التسليم متوقع الآن في ${fin(sc, h.id).ar}. ${blocked.length} من أنشطة الأنظمة مخطط بدؤها قبل ذلك ولا يمكنها البدء.`),
      evidence: [
        bi(`Handover forecast ${fin(sc, h.id).en} (reported ${fin(reported, h.id).en})`, `التسليم المتوقع ${fin(sc, h.id).ar} (المُبلغ ${fin(reported, h.id).ar})`),
        bi(`Driven by ${drv.ref ?? drv.kind}`, `محكوم بـ ${drv.ref ?? drv.kind}`),
        ...blocked.map((b) => bi(`${b.id} planned start ${dt(reported.byId[b.id].es).en}`, `${b.id} البدء المخطط ${dt(reported.byId[b.id].es).ar}`)),
        ...(conds.length ? [bi(`Open conditions: ${conds.join(', ')}`, `شروط مفتوحة: ${conds.join('، ')}`)] : []),
      ],
      affected: blocked.map((b) => b.id), sources: [h.id, ...h.predecessors.map((r) => r.pred), ...conds, ...blocked.map((b) => b.id)],
      action: bi(`Agree a sectional handover of the priority equipment rooms, hold a weekly handover-readiness review for ${h.location ?? h.id}, and close ${conds.join(', ') || 'the snag list'}.`,
        `الاتفاق على تسليم جزئي لغرف المعدات ذات الأولوية، وعقد مراجعة أسبوعية لجاهزية التسليم في ${h.location ?? h.id}، وإغلاق ${conds.join('، ') || 'قائمة الملاحظات'}.`),
    });
  }

  /* R03 — drawings / approvals not in place */
  for (const r of data.items.filter((x) => x.category === 'Approved drawings' && x.status !== 'Ready')) {
    const open = r.activityIds.filter((id) => !byId.get(id)?.actualFinish && byId.has(id));
    const lateFor = open.filter((id) => Math.max(D, cal.indexOnOrAfter(r.dueDate)) > plannedStart(id));
    if (!lateFor.length) continue;
    const ex = mostExposed(lateFor);
    push({
      rule: 'R03', activityId: ex, discipline: byId.get(ex)!.discipline, owner: r.owner,
      title: bi(`${r.id}: drawings will not be approved before work is due to start`, `${r.id}: لن تُعتمد المخططات قبل موعد بدء العمل`),
      whatHappened: bi(`${r.description}. Expected ${dateBi(r.dueDate).en}; ${lateFor.map((id) => `${id} is planned to start ${dt(plannedStart(id)).en}`).join('; ')}.`,
        `${r.descriptionAr}. المتوقع ${dateBi(r.dueDate).ar}؛ ${lateFor.map((id) => `${id} مخطط بدؤه ${dt(plannedStart(id)).ar}`).join('؛ ')}.`),
      evidence: [bi(`Register status ${r.status}; due ${dateBi(r.dueDate).en}`, `الحالة في السجل ${r.status}؛ الموعد ${dateBi(r.dueDate).ar}`), ...(r.comments ? [bi(r.comments, r.comments)] : [])],
      affected: lateFor, sources: [r.id, ...lateFor],
      action: bi(`Escalate ${r.id} for a prioritised single review cycle and plan a conditional start on scope the change does not affect.`, `تصعيد ${r.id} لمراجعة واحدة ذات أولوية، والتخطيط لبدء مشروط في النطاق غير المتأثر بالتغيير.`),
    });
  }
  for (const a of acts.filter((x) => x.phase === 'Engineering and Design' && x.actualStart && !x.actualFinish)) {
    const extra = sc.byId[a.id].ef - reported.byId[a.id].ef;
    if (extra <= 0) continue;
    const ifs = data.interfaces.filter((i) => i.affectedActivities.includes(a.id) && i.status !== 'Agreed' && i.status !== 'Closed');
    push({
      rule: 'R03', activityId: a.id, discipline: a.discipline, owner: a.responsible,
      title: bi(`${a.name} cannot close on the reported date`, `${a.nameAr} لا يمكن إغلاقه في الموعد المُبلغ`),
      whatHappened: bi(`The activity cannot finish until ${ifs.map((i) => i.id).join(', ') || 'open approvals'} are agreed. Forecast finish ${fin(sc, a.id).en}, ${extra} working days after the reported ${fin(reported, a.id).en}.`,
        `لا يمكن إنهاء النشاط قبل الاتفاق على ${ifs.map((i) => i.id).join('، ') || 'الاعتمادات المفتوحة'}. الانتهاء المتوقع ${fin(sc, a.id).ar}، أي بعد ${extra} يوم عمل من الموعد المُبلغ ${fin(reported, a.id).ar}.`),
      evidence: [bi(`Reported ${a.reportedPct}% · verified ${a.physicalPct}%`, `المُبلغ ${a.reportedPct}% · المتحقق ${a.physicalPct}%`), ...ifs.map((i) => bi(`${i.id} ${i.status}, forecast ${dateBi(i.forecastResolution).en}`, `${i.id} الاتفاق المتوقع ${dateBi(i.forecastResolution).ar}`))],
      affected: [a.id], sources: [a.id, ...ifs.map((i) => i.id)],
      action: bi('Freeze the document with the agreed items and manage the remaining item as a controlled change, so integration work is not held by one open point.', 'تجميد الوثيقة بالبنود المتفق عليها وإدارة البند المتبقي كتغيير مضبوط، حتى لا يتوقف التكامل على نقطة واحدة مفتوحة.'),
    });
  }

  /* R04 — material late for installation */
  const { procurementDelay: pd } = an.inputs;
  for (const p of data.procurement.filter((x) => !x.actualDelivery)) {
    const shift = pd.packageId === p.id ? pd.days : 0;
    const delivery = cal.indexOnOrAfter(p.forecastDelivery) + shift;
    const avail = delivery + p.acceptanceDaysRemaining + p.stagingDays;
    const install = p.installActivities.filter((id) => !byId.get(id)!.actualStart);
    if (!install.length) continue;
    const first = install.reduce((m, id) => (reported.byId[id].es < reported.byId[m].es ? id : m), install[0]);
    const ros = reported.byId[first].es;
    if (avail <= ros) continue;
    push({
      rule: 'R04', activityId: mostExposed(install), discipline: p.discipline, owner: p.owner,
      title: bi(`${p.package}: equipment arrives after installation is due to start`, `${p.packageAr}: المعدات تصل بعد موعد بدء التركيب`),
      whatHappened: bi(`Equipment is usable on site from ${dt(avail).en}, but ${first} is planned to start ${dt(ros).en} — ${avail - ros} working days short.`, `المعدات قابلة للاستخدام في الموقع من ${dt(avail).ar}، بينما مخطط بدء ${first} في ${dt(ros).ar} — بفارق ${avail - ros} يوم عمل.`),
      evidence: [
        bi(`Planned delivery ${dateBi(p.plannedDelivery).en} · forecast ${dt(delivery).en}${shift ? ` (scenario +${shift} wd)` : ''}`, `التسليم المخطط ${dateBi(p.plannedDelivery).ar} · المتوقع ${dt(delivery).ar}${shift ? ` (السيناريو +${shift} يوم عمل)` : ''}`),
        bi(`+${p.acceptanceDaysRemaining} wd acceptance, +${p.stagingDays} wd staging · inspection: ${p.inspection}`, `+${p.acceptanceDaysRemaining} يوم عمل للقبول، +${p.stagingDays} للتجهيز`),
      ],
      affected: install, sources: [p.id, p.supplyActivity, ...install],
      action: bi(`Expedite ${p.id}: confirm the factory acceptance date, consider a split shipment of the items for ${first}, and align the installation sequence with the delivery order.`, `تسريع ${p.id}: تأكيد موعد اختبار المصنع، ودراسة شحن جزئي للبنود اللازمة لـ ${first}، ومواءمة تسلسل التركيب مع ترتيب التوريد.`),
    });
  }

  /* R05 — delivered but not accepted */
  for (const p of data.procurement.filter((x) => x.actualDelivery && x.acceptance !== 'Accepted')) {
    const install = p.installActivities.filter((id) => !byId.get(id)!.actualStart);
    if (!install.length) continue;
    const avail = D + p.acceptanceDaysRemaining + p.stagingDays;
    push({
      rule: 'R05', activityId: mostExposed(install), discipline: p.discipline, owner: p.owner,
      title: bi(`${p.package}: on site but not accepted`, `${p.packageAr}: في الموقع وغير مقبولة`),
      whatHappened: bi(`Delivered ${dateBi(p.actualDelivery).en} but not accepted (${p.inspection}). Installation of ${install.join(', ')} cannot start until ${dt(avail).en}.`, `سُلّمت في ${dateBi(p.actualDelivery).ar} ولم تُقبل بعد. لا يمكن بدء تركيب ${install.join('، ')} قبل ${dt(avail).ar}.`),
      evidence: [bi(`${p.acceptanceDaysRemaining} wd to acceptance + ${p.stagingDays} wd staging`, `${p.acceptanceDaysRemaining} يوم عمل للقبول + ${p.stagingDays} للتجهيز`), bi(p.notes, p.notesAr)],
      affected: install, sources: [p.id, ...install],
      action: bi('Close the non-conformance with supplier engineers on site and a witnessed re-test; release accepted units to the first installation front.', 'إغلاق عدم المطابقة بوجود مهندسي المورّد في الموقع وإعادة اختبار بحضور المهندس؛ وتسليم الوحدات المقبولة لأول جبهة تركيب.'),
    });
  }

  /* R06 — site / permits / resources register items late */
  for (const r of data.items.filter((x) => x.category !== 'Approved drawings' && x.status !== 'Ready')) {
    const open = r.activityIds.filter((id) => byId.has(id) && !byId.get(id)!.actualFinish);
    const lateFor = open.filter((id) => Math.max(D, cal.indexOnOrAfter(r.dueDate)) > plannedStart(id));
    if (!lateFor.length) continue;
    const ex = mostExposed(lateFor);
    const catAr: Record<string, string> = { 'Site handover': 'تسليم الموقع', 'Permits and access': 'التصاريح والوصول', 'Resource availability': 'توفر الموارد' };
    push({
      rule: 'R06', activityId: ex, discipline: byId.get(ex)!.discipline, owner: r.owner,
      title: bi(`${r.id} (${r.category.toLowerCase()}) will not be ready in time`, `${r.id} (${catAr[r.category] ?? r.category}) لن يكون جاهزاً في الوقت`),
      whatHappened: bi(`${r.description}. Expected to clear ${dateBi(r.dueDate).en}, after the planned start of ${lateFor.join(', ')}.`, `${r.descriptionAr}. يُتوقع معالجته في ${dateBi(r.dueDate).ar}، بعد البدء المخطط لـ ${lateFor.join('، ')}.`),
      evidence: [bi(`Register status ${r.status}; due ${dateBi(r.dueDate).en}`, `الحالة في السجل ${r.status}؛ الموعد ${dateBi(r.dueDate).ar}`),
        ...lateFor.map((id) => bi(`${id} ${byId.get(id)!.actualStart ? 'in progress' : `planned start ${dt(plannedStart(id)).en}`}`, `${id} ${byId.get(id)!.actualStart ? 'قيد التنفيذ' : `البدء المخطط ${dt(plannedStart(id)).ar}`}`)),
        ...(r.comments ? [bi(r.comments, r.comments)] : [])],
      affected: lateFor, sources: [r.id, ...lateFor],
      action: bi(`Agree a recovery date for ${r.id} with the owner, identify alternative work fronts for the affected crews, and review the item weekly.`, `الاتفاق مع المسؤول على تاريخ معالجة لـ ${r.id}، وتحديد جبهات عمل بديلة للفرق المتأثرة، ومراجعة البند أسبوعياً.`),
    });
  }

  /* R07 — testing squeezed by installation */
  for (const a of acts.filter((x) => (x.phase === 'Testing and Commissioning' || x.phase === 'Systems Integration') && x.type === 'task' && !x.actualStart)) {
    const slip = sc.byId[a.id].es - reported.byId[a.id].es;
    if (slip < 5) continue;
    const chain = drivingChain(sc, a.id, byId);
    const incomplete = a.predecessors.map((r) => r.pred).filter((p) => !byId.get(p)!.actualFinish);
    push({
      rule: 'R07', activityId: a.id, discipline: a.discipline, owner: a.responsible,
      title: bi(`${a.name} starts ${slip} wd later than reported`, `${a.nameAr} يبدأ بعد المُبلغ بـ ${slip} يوم عمل`),
      whatHappened: bi(`Forecast start ${dt(sc.byId[a.id].es).en} against ${dt(reported.byId[a.id].es).en} in the reported programme, because the installation it depends on finishes later.`, `البدء المتوقع ${dt(sc.byId[a.id].es).ar} مقابل ${dt(reported.byId[a.id].es).ar} في البرنامج المُبلغ، بسبب تأخر انتهاء أعمال التركيب التي يعتمد عليها.`),
      evidence: [bi(`Driving chain: ${chain.join(' ← ')}`, `السلسلة الحاكمة: ${chain.join(' ← ')}`), ...incomplete.map((p) => bi(`${p} forecast finish ${fin(sc, p).en}`, `${p} الانتهاء المتوقع ${fin(sc, p).ar}`))],
      affected: [a.id], sources: [a.id, ...incomplete],
      action: bi('Protect the test window: test independent zones first and give installation on the driving chain priority for crews and access.', 'حماية نافذة الاختبار: اختبار المناطق المستقلة أولاً، وإعطاء أعمال التركيب على السلسلة الحاكمة الأولوية في الفرق والوصول.'),
    });
  }

  /* R08 — interface not agreed in time */
  const { approvalDelay: ad } = an.inputs;
  for (const i of data.interfaces.filter((x) => x.status !== 'Agreed' && x.status !== 'Closed')) {
    const idx = cal.indexOnOrAfter(i.forecastResolution) + (ad.targetId === i.id ? ad.days : 0);
    const req = cal.indexOnOrAfter(i.requiredBy);
    const open = i.affectedActivities.filter((id) => !byId.get(id)!.actualFinish);
    if (idx <= req || !open.length) continue;
    push({
      rule: 'R08', activityId: mostExposed(open), discipline: i.disciplines[0], owner: i.owner,
      title: bi(`${i.id}: interface agreement ${idx - req} wd after it is needed`, `${i.id}: الاتفاق على الواجهة بعد الحاجة بـ ${idx - req} يوم عمل`),
      whatHappened: bi(`${i.description}. Needed by ${dateBi(i.requiredBy).en}, now expected ${dt(idx).en}.`, `${i.descriptionAr}. مطلوب بحلول ${dateBi(i.requiredBy).ar}، والمتوقع الآن ${dt(idx).ar}.`),
      evidence: [bi(`Status ${i.status}; information outstanding: ${i.requiredInformation}`, `المعلومات المعلّقة: ${i.requiredInformationAr}`), ...(i.notes ? [bi(i.notes, i.notesAr)] : [])],
      affected: open, sources: [i.id, ...open],
      action: bi(`Hold an interface resolution meeting between the providing and receiving parties and agree interim data so ${open.join(', ')} can progress.`, `عقد اجتماع لحل الواجهة بين الطرف المزوّد والطرف المستلم، والاتفاق على بيانات مؤقتة حتى يتقدم ${open.join('، ')}.`),
    });
  }

  /* R09 — float erosion */
  for (const a of acts.filter((x) => !x.actualFinish && x.type === 'task')) {
    const f = tf(a.id);
    const b = an.baseline.byId[a.id].totalFloat ?? 0;
    if (f === null || f > near || b - f < 10 || f <= tol) continue;
    push({
      rule: 'R09', activityId: a.id, discipline: a.discipline, owner: a.responsible,
      title: bi(`${a.name}: float down from ${b} to ${f} wd`, `${a.nameAr}: الفائض انخفض من ${b} إلى ${f} يوم عمل`),
      whatHappened: bi(`Upstream slippage has used ${b - f} working days of this activity’s float. It is now near-critical.`, `استهلك التأخر في الأنشطة السابقة ${b - f} يوم عمل من فائض هذا النشاط، وأصبح قريباً من الحرج.`),
      evidence: [bi(`Baseline float ${b} wd · current ${f} wd`, `فائض خط الأساس ${b} · الحالي ${f} يوم عمل`), bi(`Driving predecessor ${sc.byId[a.id].driver.ref ?? sc.byId[a.id].driver.kind}`, `السابق الحاكم ${sc.byId[a.id].driver.ref ?? sc.byId[a.id].driver.kind}`)],
      affected: [a.id], sources: [a.id],
      action: bi(`Treat ${a.id} as near-critical: secure its resources, add it to the weekly critical look-ahead and watch its driving predecessor.`, `معاملة ${a.id} كنشاط قريب من الحرج: تأمين موارده، وإضافته إلى المراجعة الأسبوعية للأنشطة الحرجة، ومتابعة النشاط السابق الحاكم.`),
    });
  }

  /* R10 — milestone later than reported */
  const last = acts[acts.length - 1].id;
  for (const id of keyMs) {
    const a = byId.get(id)!;
    if (a.actualFinish) continue;
    const hidden = sc.byId[id].es - reported.byId[id].es;
    const vsBase = sc.byId[id].es - an.baseline.byId[id].es;
    if (hidden <= 0) continue;
    const chain = drivingChain(sc, id, byId);
    push({
      rule: 'R10', activityId: id, discipline: a.discipline, owner: a.responsible,
      title: bi(`${a.name}: ${hidden} wd later than the reported programme`, `${a.nameAr}: متأخر ${hidden} يوم عمل عن البرنامج المُبلغ`),
      whatHappened: bi(`Forecast ${dt(sc.byId[id].es).en}. The reported programme shows ${dt(reported.byId[id].es).en}; the baseline was ${dt(an.baseline.byId[id].es).en} (${vsBase >= 0 ? '+' : ''}${vsBase} wd).`,
        `المتوقع ${dt(sc.byId[id].es).ar}. البرنامج المُبلغ يُظهر ${dt(reported.byId[id].es).ar}؛ وخط الأساس ${dt(an.baseline.byId[id].es).ar} (${vsBase >= 0 ? '+' : ''}${vsBase} يوم عمل).`),
      evidence: [bi(`Driving chain: ${chain.join(' ← ')}`, `السلسلة الحاكمة: ${chain.join(' ← ')}`)],
      affected: [id], sources: [id, ...chain.filter((c) => byId.has(c))],
      whyItMatters: id === last
        ? bi(late ? `Completion is ${sc.projectFinish - an.contractIdx} working days after the contractual date of ${dateBi(data.meta.contractCompletion).en}.` : `Completion is still ${an.contractIdx - sc.projectFinish} working days inside the contractual date, but the margin is smaller than reported.`,
             late ? `الإنجاز بعد التاريخ التعاقدي ${dateBi(data.meta.contractCompletion).ar} بـ ${sc.projectFinish - an.contractIdx} يوم عمل.` : `الإنجاز ما زال ضمن التاريخ التعاقدي بـ ${an.contractIdx - sc.projectFinish} يوم عمل، لكن الهامش أقل مما هو مُبلغ.`)
        : undefined,
      action: bi(`Report the constraint-aware date for ${id} to management and agree recovery on the driving chain (${chain.slice(-3).reverse().join(' → ')}).`, `رفع التاريخ المتوقع المبني على القيود لـ ${id} إلى الإدارة، والاتفاق على إجراءات التعافي على السلسلة الحاكمة (${chain.slice(-3).reverse().join(' ← ')}).`),
    });
  }

  return out
    .sort((x, y) => SEV_RANK[x.severity] - SEV_RANK[y.severity] || (x.totalFloat ?? 1e9) - (y.totalFloat ?? 1e9) || y.slipVsReported - x.slipVsReported)
    .map((r, i) => ({ ...r, id: `EW-${String(i + 1).padStart(2, '0')}` }));
}

/** Follow the driving predecessors back from an activity (explainability). */
export function drivingChain(s: ScheduleResult, id: string, byId: Map<string, Activity>, max = 12): string[] {
  const chain = [id];
  let cur = id;
  for (let i = 0; i < max; i++) {
    const d = s.byId[cur]?.driver;
    if (!d || d.kind !== 'logic' || !d.ref || !byId.has(d.ref)) {
      if (d && d.kind === 'constraint' && d.ref) chain.push(d.ref);
      break;
    }
    chain.push(d.ref);
    cur = d.ref;
  }
  return chain;
}
