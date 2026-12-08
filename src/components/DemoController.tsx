'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useApp } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import type { Analysis } from '@/modules/simulation/analysis';
import type { Warning } from '@/modules/risk/rules';
import { DEFAULT_LEVERS, type ScenarioInputs } from '@/modules/simulation/engine';
import { upcomingStarts } from '@/modules/readiness/readiness';
import { bi, dateBi, type Bi } from '@/i18n/text';
import { CATEGORY_AR } from '@/i18n/dict';

/**
 * Guided demonstration (9 steps). Every sentence is built from the live analysis,
 * so the story stays correct after the user edits data.
 */
interface Ctx { an: Analysis; ws: Warning[]; focusId: string | null }
interface Step {
  route: string;
  title: Bi;
  focus?: string;
  levers?: (p: ScenarioInputs) => ScenarioInputs;
  open?: (c: Ctx) => string | null;
  node?: (c: Ctx) => string | null;
  text: (c: Ctx) => Bi;
}

const zero = (p: ScenarioInputs): ScenarioInputs => ({ ...p, ...structuredClone(DEFAULT_LEVERS) });
const dd = (an: Analysis, i: number) => dateBi(an.cal.dateOf(i));

const STEPS: Step[] = [
  {
    route: '/', focus: 'status-banner', levers: zero,
    title: bi('The project looks reasonable', 'المشروع يبدو في وضع معقول'),
    text: ({ an }) => bi(
      `Reported progress is ${an.metrics.reported.toFixed(1)}% against ${an.metrics.planned.toFixed(1)}% planned — a small gap. The contractor’s programme shows completion on ${dd(an, an.reported.projectFinish).en}, inside the contractual date of ${dateBi(an.data.meta.contractCompletion).en}.`,
      `التقدم المُبلغ ${an.metrics.reported.toFixed(1)}% مقابل ${an.metrics.planned.toFixed(1)}% مخطط — فرق بسيط. ويُظهر برنامج المقاول الإنجاز في ${dd(an, an.reported.projectFinish).ar}، ضمن التاريخ التعاقدي ${dateBi(an.data.meta.contractCompletion).ar}.`),
  },
  {
    route: '/', focus: 'readiness-warning',
    title: bi('A readiness warning', 'تنبيه جاهزية'),
    text: ({ an, focusId }) => {
      const a = an.data.activities.find((x) => x.id === focusId);
      const r = focusId ? an.readiness[focusId] : null;
      return bi(
        `Readiness is checked separately from progress. ${a ? `${a.name} is planned to start ${dateBi(r!.plannedStart).en} but has ${r!.blockers.length} blocked prerequisites.` : ''} Execution readiness for the next 90 working days is ${an.metrics.eri.toFixed(0)}%.`,
        `تُقاس الجاهزية بمعزل عن التقدم. ${a ? `${a.nameAr} مخطط بدؤه ${dateBi(r!.plannedStart).ar} لكن لديه ${r!.blockers.length} متطلبات معطّلة.` : ''} جاهزية التنفيذ خلال 90 يوم عمل القادمة ${an.metrics.eri.toFixed(0)}%.`);
    },
  },
  {
    route: '/', open: ({ focusId }) => focusId,
    title: bi('Open the affected activity', 'فتح النشاط المتأثر'),
    text: ({ an, focusId }) => {
      const s = focusId ? an.forecast.byId[focusId] : null;
      return bi(
        `The activity panel shows its dates in every programme, its float and what drives it. ${s ? `Its forecast start is ${dd(an, s.es).en}, ${s.es - an.reported.byId[focusId!].es} working days later than the reported programme, with ${s.totalFloat ?? 0} working days of float.` : ''}`,
        `تعرض لوحة النشاط تواريخه في كل برنامج وفائضه وما يحكمه. ${s ? `البدء المتوقع ${dd(an, s.es).ar}، أي بعد البرنامج المُبلغ بـ ${s.es - an.reported.byId[focusId!].es} يوم عمل، وفائضه ${s.totalFloat ?? 0} يوم عمل.` : ''}`);
    },
  },
  {
    route: '/readiness/', focus: 'readiness-matrix',
    title: bi('Inspect the missing prerequisites', 'فحص المتطلبات الناقصة'),
    text: ({ an, focusId }) => {
      const bl = focusId ? an.readiness[focusId].blockers : [];
      return bi(
        `Seven categories per activity. What stops this start: ${bl.map((b) => `${b.category.toLowerCase()} (${b.ref})`).join(', ')}. The civil handover is the hidden problem: the NE2 fit-out is reported at ${an.data.activities.find((a) => a.id === 'A4010')!.reportedPct}% but verified at ${an.data.activities.find((a) => a.id === 'A4010')!.physicalPct}%, and the roof rework keeps the rooms out of use.`,
        `سبع فئات لكل نشاط. ما يمنع هذا البدء: ${bl.map((b) => `${CATEGORY_AR[b.category]} (${b.ref})`).join('، ')}. التسليم المدني هو المشكلة الخفية: تشطيبات NE2 مُبلغ عنها ${an.data.activities.find((a) => a.id === 'A4010')!.reportedPct}% بينما المتحقق ${an.data.activities.find((a) => a.id === 'A4010')!.physicalPct}%، وإعادة أعمال السقف تبقي الغرف غير صالحة للاستخدام.`);
    },
  },
  {
    route: '/dependencies/', focus: 'network', node: () => 'A4110',
    title: bi('Trace downstream', 'تتبع الأثر اللاحق'),
    text: ({ an }) => {
      const ms = an.milestones.filter((m) => !an.data.activities.find((a) => a.id === m.id)!.actualFinish).length;
      return bi(
        `From the NE2 handover (A4110) the network reaches signalling, telecom, PSD and SCADA installation, then testing, trial running and ${ms} key milestones.`,
        `من تسليم NE2 (A4110) تصل الشبكة إلى تركيب الإشارات والاتصالات وأبواب الأرصفة وسكادا، ثم الاختبارات والتشغيل التجريبي و${ms} معالم رئيسية.`);
    },
  },
  {
    route: '/', focus: 'cp-card',
    title: bi('Critical path and milestone effect', 'المسار الحرج وأثره على المعالم'),
    text: ({ an }) => bi(
      `The critical path now runs through the NE2 handover. Completion moves to ${dd(an, an.forecast.projectFinish).en}, ${an.forecast.projectFinish - an.contractIdx} working days after the contractual date — ${an.forecast.projectFinish - an.reported.projectFinish} working days later than the reported programme shows.`,
      `يمر المسار الحرج الآن عبر تسليم NE2. ينتقل الإنجاز إلى ${dd(an, an.forecast.projectFinish).ar}، بعد التاريخ التعاقدي بـ ${an.forecast.projectFinish - an.contractIdx} يوم عمل — أي بعد ما يُظهره البرنامج المُبلغ بـ ${an.forecast.projectFinish - an.reported.projectFinish} يوم عمل.`),
  },
  {
    route: '/simulator/', focus: 'levers',
    levers: (p) => ({ ...zero(p), handoverDelay: { activityId: 'A4110', days: 14 } }),
    title: bi('Simulate a delay', 'محاكاة تأخير'),
    text: ({ an }) => bi(
      `A further 14 working days on the civil handover goes through the forward and backward pass. Without intervention, completion moves to ${dd(an, an.unmitigated.projectFinish).en} (${an.unmitigated.projectFinish - an.forecast.projectFinish} working days later than the current forecast).`,
      `14 يوم عمل إضافية على التسليم المدني تمر عبر التمريرين الأمامي والخلفي. دون تدخل، ينتقل الإنجاز إلى ${dd(an, an.unmitigated.projectFinish).ar} (بعد التوقع الحالي بـ ${an.unmitigated.projectFinish - an.forecast.projectFinish} يوم عمل).`),
  },
  {
    route: '/recovery/',
    title: bi('Test recovery options', 'اختبار خيارات التعافي'),
    text: ({ an }) => {
      const app = an.actions.filter((a) => a.applied);
      const no = an.actions.filter((a) => a.active && !a.feasible);
      return bi(
        `${app.length} actions in the plan are feasible and bring completion to ${dd(an, an.recovery.projectFinish).en} (${an.unmitigated.projectFinish - an.recovery.projectFinish} working days recovered). ${no.length ? `${no.map((x) => x.action.id).join(', ')} is not credited: its prerequisites are not met.` : ''} Options from the library can be added and are recalculated immediately.`,
        `${app.length} من إجراءات الخطة ممكنة وتعيد الإنجاز إلى ${dd(an, an.recovery.projectFinish).ar} (استرداد ${an.unmitigated.projectFinish - an.recovery.projectFinish} يوم عمل). ${no.length ? `${no.map((x) => x.action.id).join('، ')} لا يُحتسب لأن متطلباته غير متوفرة.` : ''} يمكن إضافة خيارات من المكتبة وتُعاد الحسابات فوراً.`);
    },
  },
  {
    route: '/report/',
    title: bi('Generate the report', 'إصدار التقرير'),
    text: () => bi(
      'The weekly report is built from the same calculation: status, progress, completion, critical path, risks, constraints, milestones and recommended actions. Export PDF opens the print dialog.',
      'يُبنى التقرير الأسبوعي من الحساب نفسه: الحالة، التقدم، الإنجاز، المسار الحرج، المخاطر، القيود، المعالم، والإجراءات الموصى بها. زر تصدير PDF يفتح نافذة الطباعة.'),
  },
];

export function DemoController() {
  const { demo, setDemo, analysis, warnings, setLevers, openActivity, setFocusNode, data } = useApp();
  const { t, L, ar } = useT();
  const router = useRouter();
  const step = STEPS[demo.step];

  const focusId = useMemo(() => {
    if (!analysis) return null;
    const s = upcomingStarts(data, analysis.readiness).filter((r) => r.blockers.length);
    return s.sort((a, b) => (analysis.forecast.byId[a.id].totalFloat ?? 1e9) - (analysis.forecast.byId[b.id].totalFloat ?? 1e9))[0]?.id ?? null;
  }, [analysis, data]);

  useEffect(() => {
    if (!demo.active || !analysis) return;
    const c: Ctx = { an: analysis, ws: warnings, focusId };
    if (step.levers) setLevers(step.levers, { en: `Demo step ${demo.step + 1}`, ar: `خطوة العرض ${demo.step + 1}` });
    openActivity(step.open ? step.open(c) : null);
    if (step.node) setFocusNode(step.node(c));
    router.push(step.route);
    if (step.focus) {
      const h = setTimeout(() => {
        document.querySelectorAll('.demo-focus').forEach((el) => el.classList.remove('demo-focus'));
        const el = document.getElementById(step.focus!);
        if (el) { el.classList.add('demo-focus'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      }, 400);
      return () => clearTimeout(h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo.active, demo.step]);

  useEffect(() => {
    if (!demo.active) document.querySelectorAll('.demo-focus').forEach((el) => el.classList.remove('demo-focus'));
  }, [demo.active]);

  if (!demo.active || !analysis) return null;
  const c: Ctx = { an: analysis, ws: warnings, focusId };
  const go = (n: number) => setDemo({ active: true, step: Math.max(0, Math.min(STEPS.length - 1, n)) });
  const Prev = ar ? ChevronRight : ChevronLeft;
  const Next = ar ? ChevronLeft : ChevronRight;

  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-[55] border-t border-navy-700 bg-navy-900 text-white shadow-2xl" data-testid="demo-bar">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 py-3 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-navy-300">{t('Guided demonstration')} · {t('Step')} {demo.step + 1} {t('of')} {STEPS.length}</div>
          <div className="text-[15px] font-semibold">{L(step.title)}</div>
          <p className="mt-0.5 text-[13px] leading-relaxed text-navy-300" data-testid="demo-text">{L(step.text(c))}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="me-2 hidden gap-1 md:flex">{STEPS.map((_, i) => <button key={i} onClick={() => go(i)} className={i === demo.step ? 'h-2 w-5 rounded-full bg-blue-400' : 'h-2 w-2 rounded-full bg-navy-600'} aria-label={`${t('Step')} ${i + 1}`} />)}</div>
          <button className="rounded border border-navy-600 px-2.5 py-1.5 text-[13px] hover:bg-white/10 disabled:opacity-40" disabled={demo.step === 0} onClick={() => go(demo.step - 1)}><Prev size={15} className="inline" /> {t('Back')}</button>
          {demo.step < STEPS.length - 1
            ? <button className="rounded bg-blue-600 px-3 py-1.5 text-[13px] font-medium hover:bg-blue-500" onClick={() => go(demo.step + 1)} data-testid="demo-next">{t('Next')} <Next size={15} className="inline" /></button>
            : <button className="rounded bg-blue-600 px-3 py-1.5 text-[13px] font-medium hover:bg-blue-500" onClick={() => setDemo({ active: false, step: 0 })}>{t('Finish')}</button>}
          <button className="rounded p-1.5 text-navy-300 hover:bg-white/10" onClick={() => setDemo({ active: false, step: 0 })} aria-label={t('Exit demo')}><X size={16} /></button>
        </div>
      </div>
    </div>
  );
}
