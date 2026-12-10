import type { Activity, Discipline } from '@/types';
import { bi, dateBi, joinBi, type Bi } from '@/i18n/text';
import { partyLabel } from '@/data/parties';
import type { Analysis } from '../simulation/analysis';
import { leverMods } from '../simulation/analysis';
import { runForecast } from '../simulation/engine';
import { edgesOf, downstream, successorsMap } from '../dependencies/graph';
import { drivingChain, RULES, SEV_RANK, type RuleId, type Severity, type Warning } from '../risk/rules';
import { scheduleHealth, type Health } from '../reporting/report';

/**
 * DAILY PLANNING WORKSPACE
 *
 * Everything the planner needs before the daily coordination meeting, built only from
 * the calculated schedule and the early-warning rules:
 *   overview → risk categories → priority issues → impact of one issue → daily brief.
 *
 * Schedule used: the current forecast (plus any what-if delays set in the simulator,
 * which the workspace states on screen). Float is shown two ways:
 *   total float      — against the forecast completion (0 = on the critical path);
 *   float to contract — against the contractual completion date, as a schedule with a
 *                      "finish on or before" constraint reports it. Negative = late.
 */

export type CategoryId = 'float' | 'predecessors' | 'logic' | 'milestones' | 'progress' | 'constraints';
export const CATEGORY_ORDER: CategoryId[] = ['float', 'predecessors', 'logic', 'milestones', 'progress', 'constraints'];
export const CATEGORY_LABEL: Record<CategoryId, Bi> = {
  float: bi('Negative or low float', 'فائض سالب أو منخفض'),
  predecessors: bi('Delayed predecessors', 'أنشطة سابقة متأخرة'),
  logic: bi('Missing dependencies', 'اعتماديات ناقصة'),
  milestones: bi('Upcoming milestones', 'المعالم القادمة'),
  progress: bi('Deteriorating progress', 'تراجع التقدم'),
  constraints: bi('Interface & readiness constraints', 'قيود الواجهات والجاهزية'),
};

/** Rules whose finding is an EFFECT of a delay elsewhere (the action sits on the cause). */
const CONSEQUENCE_RULES: RuleId[] = ['R07', 'R09', 'R10'];

/** One finding on an activity: an early warning, or a logic-check result. */
export interface Finding {
  ref: string;
  rule: Bi;
  category: CategoryId;
  severity: Severity;
  title: Bi;
  detail: Bi;
  evidence: Bi[];
  action: Bi;
  owner: string;
  sources: string[];
}

/** All findings on one activity, ranked as one priority item. */
export interface Issue {
  activityId: string;
  priority: Severity;
  kind: 'cause' | 'consequence';
  /** For a consequence: the cause item that drives it (via the driving chain). */
  drivenBy: string | null;
  findings: Finding[];
  categories: CategoryId[];
  discipline: Discipline;
  owner: string;
  totalFloat: number | null;
  floatToContract: number | null;
  /** Forecast finish − reported finish, working days (+ = later than the contractor shows). */
  finishShift: number;
}

export interface CategorySummary {
  id: CategoryId;
  count: number;
  worst: Severity | null;
  measure: Bi;
}

export interface LogicCheck {
  checked: number;
  noPredecessor: string[];
  noSuccessor: string[];
}

export interface Overview {
  health: Health;
  healthReason: Bi;
  finish: string;
  contract: string;
  vsContract: number;
  attention: number;
  causes: number;
  critical: number;
  nearCritical: number;
  criticalFloatToContract: number;
  nextMilestone: { id: string; date: string; shift: number } | null;
  scenarioActive: boolean;
}

export interface Workspace {
  overview: Overview;
  issues: Issue[];
  categories: CategorySummary[];
  logic: LogicCheck;
}

/** Signed working days with a true minus sign: +5, −15, 0. */
export function wdS(n: number): string {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
}

/* -------------------------------------------------------------------------- */

const categoryOf = (w: Warning): CategoryId => {
  switch (w.rule) {
    case 'R01': return 'progress';
    case 'R02': case 'R07': return 'predecessors';
    case 'R03': return w.sources[0] === w.activityId ? 'progress' : 'constraints';
    case 'R09': return 'float';
    case 'R10': return 'milestones';
    default: return 'constraints'; // R04 R05 R06 R08
  }
};

export function floatToContract(an: Analysis, id: string): number | null {
  const tf = an.unmitigated.byId[id]?.totalFloat;
  return tf === null || tf === undefined ? null : tf + an.contractIdx - an.unmitigated.projectFinish;
}

/** Open ends: activities (not complete) without a predecessor or a successor, other than the project start and finish. */
export function logicCheck(acts: Activity[]): LogicCheck {
  const sm = successorsMap(edgesOf(acts));
  const first = acts[0]?.id;
  const last = acts[acts.length - 1]?.id;
  const open = acts.filter((a) => !a.actualFinish);
  return {
    checked: open.length,
    noPredecessor: open.filter((a) => a.id !== first && !a.predecessors.length).map((a) => a.id),
    noSuccessor: open.filter((a) => a.id !== last && !sm.get(a.id)?.length).map((a) => a.id),
  };
}

export function buildWorkspace(an: Analysis, warnings: Warning[]): Workspace {
  const sc = an.unmitigated;
  const acts = an.data.activities;
  const byId = new Map(acts.map((a) => [a.id, a]));
  const near = an.data.meta.nearCriticalThreshold;
  const tol = an.data.meta.criticalTolerance;
  const lateBy = sc.projectFinish - an.contractIdx;

  /* Findings: early warnings + logic check */
  const findings = new Map<string, Finding[]>();
  const add = (id: string, f: Finding) => (findings.get(id) ?? findings.set(id, []).get(id)!).push(f);
  for (const w of warnings) {
    add(w.activityId, {
      ref: w.id, rule: RULES[w.rule].title, category: categoryOf(w), severity: w.severity,
      title: w.title, detail: w.whatHappened, evidence: w.evidence, action: w.action, owner: w.owner, sources: w.sources,
    });
  }
  const logic = logicCheck(acts);
  const logicSev = (id: string): Severity => {
    const f = floatToContract(an, id);
    return f === null ? 'Low' : f <= 0 ? 'High' : f <= near ? 'Medium' : 'Low';
  };
  logic.noPredecessor.forEach((id, i) => add(id, {
    ref: `LC-${String(i + 1).padStart(2, '0')}`, rule: bi('Logic check', 'فحص المنطق'), category: 'logic', severity: logicSev(id),
    title: bi(`${id} has no predecessor`, `${id} بلا نشاط سابق`),
    detail: bi('Its start is not driven by any other work, so a delay upstream would not move it and its float is overstated.', 'بدايته غير مرتبطة بأي عمل آخر، فلا يتأثر بأي تأخير قبله ويظهر فائضه أكبر من الحقيقة.'),
    evidence: [bi('Open start in the network', 'بداية مفتوحة في الشبكة')],
    action: bi(`Add the missing predecessor to ${id} with the discipline lead and re-run the schedule.`, `إضافة النشاط السابق الناقص لـ ${id} مع مسؤول التخصص وإعادة حساب البرنامج.`),
    owner: byId.get(id)!.responsible, sources: [id],
  }));
  logic.noSuccessor.forEach((id, i) => add(id, {
    ref: `LC-${String(logic.noPredecessor.length + i + 1).padStart(2, '0')}`, rule: bi('Logic check', 'فحص المنطق'), category: 'logic', severity: logicSev(id),
    title: bi(`${id} has no successor`, `${id} بلا نشاط لاحق`),
    detail: bi('Nothing depends on its finish, so a delay to it would not show on any milestone and its float is overstated.', 'لا يعتمد أي عمل على انتهائه، فلا يظهر تأخيره على أي معلم ويظهر فائضه أكبر من الحقيقة.'),
    evidence: [bi('Open end in the network', 'نهاية مفتوحة في الشبكة')],
    action: bi(`Link ${id} to the work or milestone that needs it and re-run the schedule.`, `ربط ${id} بالعمل أو المعلم الذي يحتاجه وإعادة حساب البرنامج.`),
    owner: byId.get(id)!.responsible, sources: [id],
  }));

  /* Negative float in the look-ahead window, on work no other check has flagged */
  const horizon = an.D + an.data.meta.lookAheadDays;
  let nf = 0;
  for (const a of acts) {
    if (a.actualFinish || findings.has(a.id)) continue;
    const ftc = floatToContract(an, a.id);
    const st = sc.byId[a.id];
    if (ftc === null || ftc >= 0 || (!a.actualStart && st.es > horizon)) continue;
    const drv = st.driver.kind === 'logic' && st.driver.ref ? st.driver.ref : null;
    add(a.id, {
      ref: `NF-${String(++nf).padStart(2, '0')}`, rule: bi('Negative float (look-ahead)', 'فائض سالب (المدى القريب)'), category: 'float', severity: 'Critical',
      title: bi(`Negative float: ${wdS(ftc)} wd against the contract date`, `فائض سالب: ${wdS(ftc)} يوم عمل مقابل التاريخ التعاقدي`),
      detail: bi(`${a.actualStart ? 'In progress' : `Due to start ${dateBi(an.cal.dateOf(st.es)).en}`}, within the next ${an.data.meta.lookAheadDays} working days. The path through it finishes ${-ftc} wd after the contract date.`,
        `${a.actualStart ? 'قيد التنفيذ' : `موعد بدئه ${dateBi(an.cal.dateOf(st.es)).ar}`}، خلال ${an.data.meta.lookAheadDays} يوم عمل القادمة. المسار المار به ينتهي بعد التاريخ التعاقدي بـ ${-ftc} يوم عمل.`),
      evidence: [bi(`Total float ${st.totalFloat} wd · float to contract ${wdS(ftc)} wd`, `الفائض الكلي ${st.totalFloat} يوم عمل · الفائض حتى العقد ${wdS(ftc)} يوم عمل`)],
      action: bi(`Recover ${-ftc} wd on this path: confirm the remaining duration with ${a.responsible}, look for overlap with ${drv ?? 'its driving predecessor'} or added resources, and agree the recovery at the meeting.`,
        `استعادة ${-ftc} يوم عمل على هذا المسار: تأكيد المدة المتبقية مع ${a.responsible}، ودراسة التداخل مع ${drv ?? 'النشاط السابق الحاكم'} أو زيادة الموارد، والاتفاق على المعالجة في الاجتماع.`),
      owner: a.responsible, sources: [a.id],
    });
  }

  /* Issues: one per activity */
  const draft: Issue[] = [...findings.entries()].map(([id, fs]) => {
    fs.sort((x, y) => SEV_RANK[x.severity] - SEV_RANK[y.severity]);
    const a = byId.get(id)!;
    const s = sc.byId[id];
    const ftc = floatToContract(an, id);
    const cats = new Set(fs.map((f) => f.category));
    if (ftc !== null && ftc <= near) cats.add('float');
    const consequence = fs.every((f) => {
      if (f.ref.startsWith('NF')) return true;
      const w = warnings.find((x) => x.id === f.ref);
      return !!w && CONSEQUENCE_RULES.includes(w.rule);
    });
    return {
      activityId: id,
      priority: fs[0].severity,
      kind: consequence ? 'consequence' : 'cause',
      drivenBy: null,
      findings: fs,
      categories: CATEGORY_ORDER.filter((c) => cats.has(c)),
      discipline: a.discipline,
      owner: fs[0].owner,
      totalFloat: s.totalFloat,
      floatToContract: ftc,
      finishShift: s.ef - an.reported.byId[id].ef,
    };
  });
  const causeIds = new Set(draft.filter((i) => i.kind === 'cause').map((i) => i.activityId));
  for (const i of draft) {
    if (i.kind === 'consequence') i.drivenBy = drivingChain(sc, i.activityId, byId).slice(1).find((x) => causeIds.has(x)) ?? null;
    // No flagged cause upstream: the activity itself is where to act.
    if (i.kind === 'consequence' && !i.drivenBy) i.kind = 'cause';
  }
  const issues = draft.sort((x, y) =>
    SEV_RANK[x.priority] - SEV_RANK[y.priority]
    || (x.kind === y.kind ? 0 : x.kind === 'cause' ? -1 : 1)
    || (x.floatToContract ?? 1e9) - (y.floatToContract ?? 1e9)
    || y.finishShift - x.finishShift
    || x.activityId.localeCompare(y.activityId));

  /* Category measures (what was checked, in numbers) */
  const open = acts.filter((a) => !a.actualFinish);
  const crit = open.filter((a) => (sc.byId[a.id].totalFloat ?? 1e9) <= tol);
  const nearCrit = open.filter((a) => { const f = sc.byId[a.id].totalFloat ?? 1e9; return f > tol && f <= near; });
  const pushed = open.filter((a) => {
    if (a.actualStart) return false;
    const drv = sc.byId[a.id].driver;
    return sc.byId[a.id].es > an.reported.byId[a.id].es && drv.kind === 'logic' && !!drv.ref && sc.byId[drv.ref].ef > an.reported.byId[drv.ref].ef;
  });
  const ms = an.milestones.filter((m) => !byId.get(m.id)!.actualFinish);
  const msLate = ms.filter((m) => m.dates.unmitigated > m.dates.reported);
  const inProg = open.filter((a) => a.actualStart);
  const gap = inProg.filter((a) => a.reportedPct - a.physicalPct >= 8);
  const ifLate = an.data.interfaces.filter((i) => i.status !== 'Agreed' && i.status !== 'Closed' && i.forecastResolution > i.requiredBy);
  const blockedItems = an.data.items.filter((r) => r.status === 'Blocked');
  const critFtc = lateBy * -1;
  const measures: Record<CategoryId, Bi> = {
    float: bi(`${crit.length} critical (${wdS(critFtc)} wd to contract) · ${nearCrit.length} near-critical`, `${crit.length} حرج (${wdS(critFtc)} يوم عمل حتى العقد) · ${nearCrit.length} قريب من الحرج`),
    predecessors: bi(`${pushed.length} not-started activities pushed by a late predecessor`, `${pushed.length} نشاطاً لم يبدأ تؤخره أنشطة سابقة`),
    logic: logic.noPredecessor.length + logic.noSuccessor.length
      ? bi(`${logic.noPredecessor.length + logic.noSuccessor.length} open ends in ${logic.checked} open activities`, `${logic.noPredecessor.length + logic.noSuccessor.length} نهاية مفتوحة في ${logic.checked} نشاطاً مفتوحاً`)
      : bi(`No open ends in ${logic.checked} open activities`, `لا نهايات مفتوحة في ${logic.checked} نشاطاً مفتوحاً`),
    milestones: bi(`${msLate.length} of ${ms.length} key milestones later than reported`, `${msLate.length} من ${ms.length} معالم رئيسية بعد المُبلغ`),
    progress: bi(`${gap.length} of ${inProg.length} in-progress activities: verified ≥ 8 pts below reported`, `${gap.length} من ${inProg.length} أنشطة جارية: المتحقق أقل من المُبلغ بـ 8 نقاط أو أكثر`),
    constraints: bi(`${ifLate.length} interfaces late · ${blockedItems.length} blocked register items`, `${ifLate.length} واجهات متأخرة · ${blockedItems.length} بنود معطّلة في السجل`),
  };
  const categories: CategorySummary[] = CATEGORY_ORDER.map((id) => {
    const inCat = issues.filter((i) => i.categories.includes(id));
    return { id, count: inCat.length, worst: inCat[0]?.priority ?? null, measure: measures[id] };
  });

  const health = scheduleHealth(an, 'unmitigated');
  const nextMs = [...ms].sort((x, y) => (x.dates.unmitigated < y.dates.unmitigated ? -1 : 1))[0];
  return {
    overview: {
      health: health.health, healthReason: health.reason,
      finish: an.finish.unmitigated, contract: an.data.meta.contractCompletion, vsContract: lateBy,
      attention: issues.length, causes: issues.filter((i) => i.kind === 'cause').length,
      critical: crit.length, nearCritical: nearCrit.length, criticalFloatToContract: critFtc,
      nextMilestone: nextMs ? { id: nextMs.id, date: nextMs.dates.unmitigated, shift: nextMs.variance.unmitigated - nextMs.variance.reported } : null,
      scenarioActive: an.hasScenario,
    },
    issues, categories, logic,
  };
}

/* -------------------------------------------------------------------------- */
/* Impact of one activity                                                      */
/* -------------------------------------------------------------------------- */

export interface ImpactRow { id: string; start: string; finish: string; totalFloat: number | null; floatToContract: number | null; driven: boolean }
export interface Impact {
  /** Driving predecessors, earliest first (ends just before the activity). */
  chainUp: string[];
  /** Successors this activity drives, up to the next key milestone or the finish. */
  chainDown: string[];
  successors: ImpactRow[];
  downstreamCount: number;
  milestones: ImpactRow[];
  freeFloat: number | null;
}

export function impactOf(an: Analysis, id: string): Impact {
  const sc = an.unmitigated;
  const acts = an.data.activities;
  const byId = new Map(acts.map((a) => [a.id, a]));
  const edges = edgesOf(acts);
  const sm = successorsMap(edges);
  const row = (x: string): ImpactRow => ({
    id: x, start: an.cal.dateOf(sc.byId[x].es), finish: an.cal.finishDateOf(sc.byId[x].ef, sc.byId[x].es),
    totalFloat: sc.byId[x].totalFloat, floatToContract: floatToContract(an, x), driven: sc.byId[x].driver.ref === id,
  });
  const up = drivingChain(sc, id, byId).slice(1).filter((x) => byId.has(x)).reverse();
  const down: string[] = [];
  let cur = id;
  for (let k = 0; k < 15; k++) {
    const next = (sm.get(cur) ?? []).map((e) => e.to).filter((x) => sc.byId[x].driver.kind === 'logic' && sc.byId[x].driver.ref === cur)
      .sort((p, q) => (sc.byId[p].totalFloat ?? 1e9) - (sc.byId[q].totalFloat ?? 1e9))[0];
    if (!next) break;
    down.push(next);
    if (byId.get(next)!.keyMilestone) break;
    cur = next;
  }
  const ds = downstream(id, edges);
  return {
    chainUp: up,
    chainDown: down,
    successors: (sm.get(id) ?? []).map((e) => row(e.to)).sort((p, q) => Number(q.driven) - Number(p.driven) || (p.floatToContract ?? 1e9) - (q.floatToContract ?? 1e9)),
    downstreamCount: ds.size,
    milestones: [...ds].filter((x) => byId.get(x)!.keyMilestone).map(row).sort((p, q) => (p.start < q.start ? -1 : 1)),
    freeFloat: sc.byId[id].freeFloat,
  };
}

/** Re-runs the network with the activity N working days longer: how far each downstream milestone moves. */
export function slipTest(an: Analysis, id: string, days: number): { milestones: Record<string, number>; finish: number } {
  const mods = leverMods(an.data, an.inputs);
  mods.extraDuration[id] = (mods.extraDuration[id] ?? 0) + days;
  const s = runForecast(an.data, an.cal, mods).schedule;
  const ms: Record<string, number> = {};
  for (const a of an.data.activities) if (a.keyMilestone && !a.actualFinish) ms[a.id] = s.byId[a.id].es - an.unmitigated.byId[a.id].es;
  return { milestones: ms, finish: s.projectFinish - an.unmitigated.projectFinish };
}

/* -------------------------------------------------------------------------- */
/* Planner's daily brief                                                       */
/* -------------------------------------------------------------------------- */

export interface Brief {
  headline: Bi;
  threats: Bi[];
  coordination: Bi[];
  decisions: Bi[];
  actions: Bi[];
}

/** Finding title without the activity name in front (the name is already shown beside it). */
export function shortTitle(f: Finding, a: Activity): Bi {
  const cut = (t: string, n: string) => {
    if (!t.startsWith(n)) return t;
    const r = t.slice(n.length).replace(/^[:\s]+/, '');
    return r ? r[0].toUpperCase() + r.slice(1) : t;
  };
  return bi(cut(f.title.en, a.name), cut(f.title.ar, a.nameAr));
}
const partyBi = (k: string): Bi => bi(partyLabel(k, 'en'), partyLabel(k, 'ar'));

export function buildBrief(an: Analysis, ws: Workspace): Brief {
  const byId = new Map(an.data.activities.map((a) => [a.id, a]));
  const o = ws.overview;
  const causes = ws.issues.filter((i) => i.kind === 'cause');
  const top = [...causes, ...ws.issues.filter((i) => i.kind === 'consequence')].slice(0, 3);

  const fin = dateBi(o.finish);
  const ct = dateBi(o.contract);
  const headline = o.vsContract > 0
    ? bi(`Forecast completion ${fin.en}, ${o.vsContract} wd after the contract date (${ct.en}). ${o.critical} open activities are critical; ${causes.length} items need action at source.`,
         `الإنجاز المتوقع ${fin.ar}، بعد التاريخ التعاقدي (${ct.ar}) بـ ${o.vsContract} يوم عمل. ${o.critical} نشاطاً مفتوحاً على المسار الحرج؛ و${causes.length} بنداً يحتاج معالجة من المصدر.`)
    : bi(`Forecast completion ${fin.en}, ${-o.vsContract} wd inside the contract date (${ct.en}). ${o.critical} open activities are critical; ${causes.length} items need action at source.`,
         `الإنجاز المتوقع ${fin.ar}، قبل التاريخ التعاقدي (${ct.ar}) بـ ${-o.vsContract} يوم عمل. ${o.critical} نشاطاً مفتوحاً على المسار الحرج؛ و${causes.length} بنداً يحتاج معالجة من المصدر.`);

  const threats = top.map((i) => {
    const a = byId.get(i.activityId)!;
    const f = i.findings[0];
    const st = shortTitle(f, a);
    const ftc = i.floatToContract === null ? '—' : `${wdS(i.floatToContract)} wd`;
    const fsEn = i.finishShift ? `; finish ${wdS(i.finishShift)} wd vs reported` : '';
    const fsAr = i.finishShift ? `؛ الانتهاء ${wdS(i.finishShift)} يوم عمل مقابل المُبلغ` : '';
    return bi(`${a.id} ${a.name} — ${st.en}. Float to contract ${ftc}${fsEn}.`,
      `${a.id} ${a.nameAr} — ${st.ar}. الفائض حتى العقد ${i.floatToContract === null ? '—' : `${wdS(i.floatToContract)} يوم عمل`}${fsAr}.`);
  });

  /* Coordination: parties around each Critical / High cause */
  const coordination = causes.filter((i) => i.priority === 'Critical' || i.priority === 'High').slice(0, 4).map((i) => {
    const a = byId.get(i.activityId)!;
    const refs = [...new Set(i.findings.flatMap((f) => f.sources).filter((s) => s !== a.id && !byId.has(s)))];
    const parties = new Set<string>([a.responsible, ...i.findings.map((f) => f.owner)]);
    for (const r of refs) {
      const itf = an.data.interfaces.find((x) => x.id === r);
      if (itf) { parties.add(itf.providingParty); parties.add(itf.receivingParty); }
    }
    const pb = joinBi([...parties].map(partyBi), ' · ', ' · ');
    return bi(`${pb.en} — ${a.id} ${a.name}${refs.length ? ` (${refs.join(', ')})` : ''}`, `${pb.ar} — ${a.id} ${a.nameAr}${refs.length ? ` (${refs.join('، ')})` : ''}`);
  });

  /* Decisions: proposed recovery actions, re-statusing, recovery sufficiency */
  const decisions: Bi[] = [];
  for (const e of an.actions.filter((x) => x.action.status === 'Proposed')) {
    const x = e.action;
    const dot = (t: string) => (/[.!؟?]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
    const desc = bi(dot(x.description), dot(x.descriptionAr ?? x.description));
    if (e.feasible && (e.standaloneGain ?? 0) > 0) {
      decisions.push(bi(`Approve ${x.id} (${partyLabel(x.responsible, 'en')}): ${desc.en} Calculated gain ${e.standaloneGain} wd at completion.`,
        `اعتماد ${x.id} (${partyLabel(x.responsible, 'ar')}): ${desc.ar} الفائدة المحسوبة ${e.standaloneGain} يوم عمل على الإنجاز.`));
    } else if (!e.feasible) {
      const unmet = e.checks.filter((c) => !c.met);
      decisions.push(bi(`${x.id} cannot be counted yet — ${unmet.map((c) => c.label.en).join('; ')}. Decide whether to pursue the prerequisite.`,
        `${x.id} لا يمكن احتسابه بعد — ${unmet.map((c) => c.label.ar).join('؛ ')}. يلزم قرار بمتابعة الشرط المسبق أو لا.`));
    }
  }
  for (const i of causes.filter((c) => c.priority === 'Critical' || c.priority === 'High')) {
    const a = byId.get(i.activityId)!;
    if (i.findings.some((f) => f.ref.startsWith('EW') && f.category === 'progress' && a.reportedPct - a.physicalPct >= 8)) {
      decisions.push(bi(`Agree to re-status ${a.id} on verified quantities (${a.physicalPct}% verified vs ${a.reportedPct}% reported).`,
        `الموافقة على إعادة تحديث ${a.id} بناءً على الكميات المتحققة (${a.physicalPct}% متحقق مقابل ${a.reportedPct}% مُبلغ).`));
    }
  }
  const rc = an.finishIdx.recovery - an.contractIdx;
  if (o.vsContract > 0) {
    const applied = an.actions.filter((x) => x.applied).length;
    decisions.push(!applied
      ? bi(`No recovery action is in the plan yet: completion stays ${o.vsContract} wd after the contract date. Decide the recovery measures to develop.`, `لا يوجد إجراء تعافٍ في الخطة بعد: الإنجاز يبقى بعد التاريخ التعاقدي بـ ${o.vsContract} يوم عمل. يلزم قرار بإجراءات التعافي المطلوب إعدادها.`)
      : rc > 0
      ? bi(`The recovery plan as it stands still finishes ${rc} wd after the contract date: further measures are needed.`, `خطة التعافي الحالية ما زالت تنتهي بعد التاريخ التعاقدي بـ ${rc} يوم عمل: يلزم إجراءات إضافية.`)
      : bi(`With the feasible recovery actions the forecast returns to ${dateBi(an.finish.recovery).en}, ${-rc} wd inside the contract date.`, `مع إجراءات التعافي الممكنة يعود التوقع إلى ${dateBi(an.finish.recovery).ar}، قبل التاريخ التعاقدي بـ ${-rc} يوم عمل.`));
  }

  /* Actions for today: the first action on each top cause */
  const actions = causes.slice(0, 3).map((i) => {
    const f = i.findings[0];
    return bi(`${i.activityId} — ${partyLabel(f.owner, 'en')}: ${f.action.en}`, `${i.activityId} — ${partyLabel(f.owner, 'ar')}: ${f.action.ar}`);
  });

  return { headline, threats, coordination, decisions, actions };
}

/** Plain-text brief for pasting into an email or the meeting minutes. */
export function briefText(an: Analysis, b: Brief, lang: 'en' | 'ar'): string {
  const L = (x: Bi) => x[lang];
  const h = lang === 'ar'
    ? ['ملخص التخطيط اليومي', 'أهم ثلاثة مخاطر على البرنامج', 'أنشطة تحتاج تنسيقاً', 'قرارات مطلوبة من فريق المشروع', 'إجراءات اليوم', an.data.source === 'p6' ? `مستورد من Primavera P6 ‏(.xer): ${an.data.meta.name}` : 'بيانات افتراضية لدراسة حالة توضيحية']
    : ['Daily planning brief', 'Top three schedule threats', 'Coordination required', 'Decisions needed from the project team', 'Actions for today', an.data.source === 'p6' ? `Imported from Primavera P6 (.xer): ${an.data.meta.name}` : 'Fictional data — illustrative case study'];
  const list = (xs: Bi[]) => xs.map((x, i) => `${i + 1}. ${L(x)}`).join('\n');
  return [
    `${h[0]} — ${an.data.meta.code} — ${dateBi(an.data.meta.dataDate)[lang]}`,
    L(b.headline), '',
    h[1], list(b.threats), '',
    h[2], list(b.coordination), '',
    h[3], list(b.decisions), '',
    h[4], list(b.actions), '',
    `(${h[5]})`,
  ].join('\n');
}

/* -------------------------------------------------------------------------- */
/* Recovery options linked to an activity                                      */
/* -------------------------------------------------------------------------- */

export interface LinkedOption {
  ref: string;
  inPlan: boolean;
  status: string | null;
  text: Bi;
  feasible: boolean;
  /** Working days gained at completion when applied alone (null = not feasible). */
  gain: number | null;
}

/** Plan actions and library options that act on this activity or on a constraint behind it. */
export function optionsFor(an: Analysis, id: string, sources: string[]): LinkedOption[] {
  const refs = new Set([id, ...sources]);
  const touches = (m: { affectedActivities: string[]; relatedRef?: string }) => m.affectedActivities.includes(id) || (!!m.relatedRef && refs.has(m.relatedRef));
  const out: LinkedOption[] = [];
  for (const e of an.actions) {
    const x = e.action;
    const m = x.kind === 'technical-measure' ? an.measures.find((k) => k.measure.id === x.relatedRef)?.measure : undefined;
    const linked = x.activityId === id || (!!x.relatedRef && refs.has(x.relatedRef)) || (!!m && touches(m));
    if (!linked || x.status === 'Rejected') continue;
    out.push({ ref: x.id, inPlan: true, status: x.status, text: bi(x.description, x.descriptionAr ?? x.description), feasible: e.feasible, gain: e.standaloneGain });
  }
  for (const k of an.measures) {
    if (k.inPlan || !touches(k.measure)) continue;
    out.push({ ref: k.measure.id, inPlan: false, status: null, text: k.measure.title, feasible: k.feasible, gain: k.standaloneGain });
  }
  return out;
}
