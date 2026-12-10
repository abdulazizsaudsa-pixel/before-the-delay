'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronRight, CircleAlert, CircleCheck, CircleX, Copy, FlaskConical } from 'lucide-react';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import type { Bi } from '@/i18n/text';
import { SevBadge, Segmented } from '@/components/ui';
import { DEFAULT_LEVERS } from '@/modules/simulation/engine';
import {
  buildBrief, buildWorkspace, briefText, CATEGORY_LABEL, impactOf, optionsFor, shortTitle, slipTest, wdS,
  type CategoryId, type Issue,
} from '@/modules/daily/workspace';
import { cx } from '@/utils/format';

/** Float colour: negative = red, within the near-critical threshold = amber. */
function floatCls(f: number | null, near: number) {
  if (f === null) return 'text-slate-400';
  return f < 0 ? 'text-red-700' : f <= near ? 'text-amber-700' : 'text-slate-700';
}

function Section({ title, sub, right, children, className, testId }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; testId?: string }) {
  return (
    <section className={cx('card', className)} data-testid={testId}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-semibold text-slate-900">{title}</h2>
          {sub && <p className="text-[11.5px] text-slate-500">{sub}</p>}
        </div>
        {right}
      </header>
      {children}
    </section>
  );
}

export default function DailyWorkspace() {
  const an = useAnalysis();
  const { warnings, data, setLevers, openActivity } = useApp();
  const T = useT();
  const { L, d, ar, party, disc } = T;
  const tx = (en: string, a: string) => (ar ? a : en);
  const near = data.meta.nearCriticalThreshold;
  const byId = useMemo(() => new Map(data.activities.map((a) => [a.id, a])), [data.activities]);

  const ws = useMemo(() => buildWorkspace(an, warnings), [an, warnings]);
  const brief = useMemo(() => buildBrief(an, ws), [an, ws]);
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [slip, setSlip] = useState<'5' | '10' | '20'>('10');
  const [copied, setCopied] = useState(false);

  const list = ws.issues.filter((i) => !cat || i.categories.includes(cat));
  const LIMIT = 8;
  const rows = showAll || cat ? list : list.slice(0, LIMIT);
  const selected = sel && byId.has(sel) ? sel : list[0]?.activityId ?? ws.issues[0]?.activityId ?? null;
  useEffect(() => { if (sel && !byId.has(sel)) setSel(null); }, [sel, byId]);

  const o = ws.overview;
  const HealthIcon = o.health === 'Red' ? CircleX : o.health === 'Amber' ? CircleAlert : CircleCheck;
  const healthCls = o.health === 'Red' ? 'text-red-700' : o.health === 'Amber' ? 'text-amber-700' : 'text-green-700';
  const nm = (id: string) => { const a = byId.get(id); return a ? (ar ? a.nameAr : a.name) : id; };

  const copyBrief = async () => {
    const text = briefText(an, brief, T.lang);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } finally { ta.remove(); }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-3" data-testid="workspace">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold text-slate-900">{tx('Daily planning workspace', 'مساحة التخطيط اليومية')}</h1>
          <p className="text-[12.5px] text-slate-600">{tx('What is at risk, why, and what to do before today’s coordination meeting. Every figure is calculated from the schedule logic and the constraint registers.', 'ما المعرّض للخطر، ولماذا، وما المطلوب قبل اجتماع التنسيق اليوم. كل رقم محسوب من منطق البرنامج الزمني وسجلات القيود.')}</p>
        </div>
        <p className="text-[11.5px] text-slate-500" data-testid="data-source">{T.imported
          ? tx(`Imported from Primavera P6 (.xer)${data.meta.scope ? `: ${data.meta.scope}` : ''}`, `مستورد من Primavera P6 ‏(.xer)${data.meta.scope ? `: ${data.meta.scope}` : ''}`)
          : tx('Illustrative case study — fictional data, not a real project.', 'دراسة حالة توضيحية — بيانات افتراضية وليست مشروعاً حقيقياً.')}</p>
      </div>

      {o.scenarioActive && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-[12.5px] text-amber-900" data-testid="scenario-notice">
          <FlaskConical size={14} />
          <span className="flex-1">{tx('A what-if scenario is active: the figures below include the simulated delays set in the What-if Simulator.', 'سيناريو افتراضي مفعّل: الأرقام أدناه تشمل التأخيرات المحاكاة من محاكي السيناريوهات.')}</span>
          <button className="btn py-0.5 text-[12px]" onClick={() => setLevers((p) => ({ ...p, ...structuredClone(DEFAULT_LEVERS) }), { en: 'Scenario cleared', ar: 'تم مسح السيناريو' })}>{tx('Clear scenario', 'مسح السيناريو')}</button>
        </div>
      )}

      {/* 1 · PROJECT OVERVIEW */}
      <section className="card grid grid-cols-2 divide-line md:grid-cols-3 xl:grid-cols-6 xl:divide-x rtl:xl:divide-x-reverse" data-testid="overview">
        <Cell label={tx('Schedule status', 'حالة البرنامج')}>
          <span className={cx('inline-flex items-center gap-1.5 font-semibold', healthCls)}><HealthIcon size={16} />{T.t(o.health)}</span>
          <Sub>{L(o.healthReason)}</Sub>
        </Cell>
        <Cell label={tx('Forecast completion', 'الإنجاز المتوقع')}>
          <span className="font-semibold text-slate-900">{d(o.finish)}</span>
          <Sub>{tx('Contract', 'التعاقدي')} {d(o.contract)} · <span className={o.vsContract > 0 ? 'font-medium text-red-700' : 'font-medium text-green-700'} dir="ltr">{wdS(o.vsContract)} {tx('wd', 'يوم عمل')}</span></Sub>
        </Cell>
        <Cell label={tx('Activities requiring attention', 'أنشطة تحتاج متابعة')}>
          <span className="font-semibold text-slate-900">{o.attention}</span>
          <Sub>{ar ? `${o.causes} سبب يحتاج إجراء · ${o.attention - o.causes} نتيجة لها` : `${o.causes} causes to act on · ${o.attention - o.causes} consequences`}</Sub>
        </Cell>
        <Cell label={tx('Critical / near-critical', 'حرجة / قريبة من الحرج')}>
          <span className="font-semibold text-slate-900">{o.critical} <span className="text-slate-400">/</span> {o.nearCritical}</span>
          <Sub>{ar ? `فائض المسار الحرج حتى العقد ${wdS(o.criticalFloatToContract)} يوم عمل` : `Critical path float to contract ${wdS(o.criticalFloatToContract)} wd`}</Sub>
        </Cell>
        <Cell label={tx('Next key milestone', 'المعلم الرئيسي القادم')}>
          {o.nextMilestone ? (
            <>
              <button className="truncate text-start font-semibold text-slate-900 hover:text-blue-700" onClick={() => setSel(o.nextMilestone!.id)} title={nm(o.nextMilestone.id)}>
                <span dir="ltr">{o.nextMilestone.id}</span> · {d(o.nextMilestone.date)}
              </button>
              <Sub>{nm(o.nextMilestone.id)} · <span dir="ltr">{wdS(o.nextMilestone.shift)}</span> {tx('wd vs reported', 'يوم عمل مقابل المُبلغ')}</Sub>
            </>
          ) : <span className="text-slate-400">—</span>}
        </Cell>
        <Cell label={tx('Reporting date', 'تاريخ البيانات')}>
          <span className="font-semibold text-slate-900">{d(data.meta.dataDate)}</span>
          <Sub>{tx('Status date of this schedule update', 'تاريخ حالة هذا التحديث')}</Sub>
        </Cell>
      </section>

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_430px]">
        <div className="min-w-0 space-y-3">
          {/* 2 · SCHEDULE RISK ANALYSIS */}
          <Section title={tx('Schedule risk analysis', 'تحليل مخاطر البرنامج')} sub={tx('Six checks run on every update. The number is how many action-list items each check raises; select a check to filter the list.', 'ستة فحوص تُجرى على كل تحديث. الرقم هو عدد بنود قائمة الإجراءات التي يثيرها كل فحص؛ اختر فحصاً لتصفية القائمة.')} testId="risk-analysis"
            right={cat && <button className="text-[12px] font-medium text-blue-700 hover:underline" onClick={() => setCat(null)}>{tx('Show all checks', 'عرض كل الفحوص')}</button>}>
            <div className="grid grid-cols-2 gap-px bg-line md:grid-cols-3 2xl:grid-cols-6">
              {ws.categories.map((c) => {
                const active = cat === c.id;
                const sevBar = c.worst === 'Critical' ? 'bg-red-600' : c.worst === 'High' ? 'bg-amber-500' : c.worst === 'Medium' ? 'bg-yellow-400' : c.worst === 'Low' ? 'bg-slate-300' : 'bg-green-600';
                return (
                  <button key={c.id} onClick={() => setCat(active ? null : c.id)} aria-pressed={active} data-testid={`cat-${c.id}`}
                    className={cx('relative bg-white px-3 py-2 text-start transition hover:bg-blue-50/50', active && 'bg-blue-50 ring-2 ring-inset ring-blue-500')}>
                    <span className={cx('absolute inset-y-2 start-0 w-[3px] rounded-e', sevBar)} />
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[12px] font-medium text-slate-700">{L(CATEGORY_LABEL[c.id])}</span>
                      <span className={cx('text-[16px] font-semibold num', c.count ? 'text-slate-900' : 'text-green-700')}>{c.count || <Check size={15} className="inline" />}</span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-slate-500">{L(c.measure)}</div>
                  </button>
                );
              })}
            </div>
          </Section>

          {/* 3 · PRIORITY ACTION LIST */}
          <Section testId="action-list"
            title={<>{tx('Priority action list', 'قائمة الإجراءات حسب الأولوية')}{cat && <span className="ms-2 font-normal text-slate-500">· {L(CATEGORY_LABEL[cat])}</span>}</>}
            sub={tx('One line per activity, causes before consequences. Select a line to see its impact.', 'سطر لكل نشاط، الأسباب قبل النتائج. اختر سطراً لعرض أثره.')}
            right={!cat && list.length > LIMIT && (
              <button className="text-[12px] font-medium text-blue-700 hover:underline" onClick={() => setShowAll(!showAll)} data-testid="show-all">
                {showAll ? tx(`Show top ${LIMIT}`, `عرض أهم ${LIMIT}`) : tx(`Show all ${list.length}`, `عرض الكل (${list.length})`)}
              </button>
            )}>
            {rows.length ? (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{tx('Priority', 'الأولوية')}</th>
                      <th>{tx('Activity', 'النشاط')}</th>
                      <th>{tx('Risk', 'الخطر')}</th>
                      <th>{tx('Schedule impact', 'الأثر على البرنامج')}</th>
                      <th className="w-[34%]">{tx('Recommended planner action', 'الإجراء المقترح للمخطط')}</th>
                      <th>{tx('Discipline', 'التخصص')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((i) => (
                      renderRow(i, i.activityId === selected, () => setSel(i.activityId))
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-3 py-4 text-[12.5px] text-green-700" data-testid="no-issues">
                <CircleCheck size={14} className="me-1 inline" />
                {cat === 'logic'
                  ? tx(`Logic check passed: every open activity has a predecessor and a successor (${ws.logic.checked} checked).`, `فحص المنطق سليم: لكل نشاط مفتوح نشاط سابق ولاحق (${ws.logic.checked} نشاطاً).`)
                  : tx('No issue in this check.', 'لا توجد مشكلة في هذا الفحص.')}
              </p>
            )}
          </Section>
        </div>

        {/* 4 · IMPACT ANALYSIS */}
        <div className="xl:sticky xl:top-[88px]">
          {selected
            ? <ImpactPanel id={selected} issue={ws.issues.find((x) => x.activityId === selected)} onSelect={setSel} slip={slip} setSlip={setSlip} openRecord={() => openActivity(selected)} />
            : <Section title={tx('Impact analysis', 'تحليل الأثر')}><p className="p-3 text-[12.5px] text-slate-500">{tx('Select an item.', 'اختر بنداً.')}</p></Section>}
        </div>
      </div>

      {/* 5 · PLANNER'S DAILY BRIEF */}
      <Section testId="daily-brief"
        title={tx('Planner’s daily brief', 'ملخص المخطط اليومي')}
        sub={L(brief.headline)}
        right={<button className="btn py-1 text-[12px]" onClick={copyBrief} data-testid="copy-brief">{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? tx('Copied', 'تم النسخ') : tx('Copy as text', 'نسخ كنص')}</button>}>
        <div className="grid gap-px bg-line md:grid-cols-2 2xl:grid-cols-4">
          <BriefCol n={1} title={tx('Top three schedule threats', 'أهم ثلاثة مخاطر على البرنامج')} items={brief.threats} L={L} />
          <BriefCol n={2} title={tx('Coordination required', 'أنشطة تحتاج تنسيقاً')} items={brief.coordination} L={L} />
          <BriefCol n={3} title={tx('Decisions needed from the project team', 'قرارات مطلوبة من فريق المشروع')} items={brief.decisions} L={L} />
          <BriefCol n={4} title={tx('Recommended actions for today', 'الإجراءات المقترحة لليوم')} items={brief.actions} L={L} />
        </div>
      </Section>
      <p className="text-[11.5px] text-slate-500">
        {tx(`Float is in working days (${T.workWeek} calendar). “Float to contract” measures float against the contractual completion date, so negative values mean the activity is already late against the contract. Findings show what the data indicates; each needs confirmation with the responsible party.`,
          `الفائض بأيام العمل (تقويم ${T.workWeek}). "الفائض حتى العقد" يقيس الفائض مقابل تاريخ الإنجاز التعاقدي، فالقيمة السالبة تعني أن النشاط متأخر فعلاً مقابل العقد. النتائج تعرض ما تشير إليه البيانات، وكل منها يحتاج تأكيداً من الطرف المسؤول.`)}
      </p>
    </div>
  );

  function renderRow(i: Issue, active: boolean, onSelect: () => void) {
    const a = byId.get(i.activityId)!;
    const f = i.findings[0];
    return (
      <tr key={i.activityId} onClick={onSelect} className={cx('cursor-pointer', active && '!bg-blue-50')} aria-selected={active} data-testid={`issue-${i.activityId}`}>
        <td className={cx(active && 'shadow-[inset_3px_0_0_#2563eb] rtl:shadow-[inset_-3px_0_0_#2563eb]')}><SevBadge s={i.priority} /></td>
        <td className="min-w-[180px]">
          <button className="text-start" onClick={(e) => { e.stopPropagation(); onSelect(); }}>
            <span className="link-id" dir="ltr">{a.id}</span> <span className="text-slate-900">{ar ? a.nameAr : a.name}</span>
          </button>
        </td>
        <td className="min-w-[180px]">
          <div className="text-slate-900">{L(shortTitle(f, a))}</div>
          {i.findings.length > 1 && <div className="text-[11.5px] text-slate-500">{ar ? `+${i.findings.length - 1} سبب مرتبط` : `+${i.findings.length - 1} related finding${i.findings.length > 2 ? 's' : ''}`}</div>}
          {i.kind === 'consequence' && i.drivenBy && <div className="text-[11.5px] text-slate-500">{tx('Consequence of', 'نتيجة لـ')} <span className="font-mono" dir="ltr">{i.drivenBy}</span></div>}
        </td>
        <td className="whitespace-nowrap">
          <div className={cx('num font-medium', floatCls(i.floatToContract, near))}>{i.floatToContract === null ? '—' : <><span dir="ltr">{wdS(i.floatToContract)}</span> {tx('wd to contract', 'يوم حتى العقد')}</>}</div>
          <div className="text-[11.5px] text-slate-500">{tx('Finish', 'الانتهاء')} <span dir="ltr">{wdS(i.finishShift)}</span> {tx('wd vs reported', 'يوم مقابل المُبلغ')}</div>
        </td>
        <td><p className="line-clamp-2 text-slate-700" title={L(f.action)}>{L(f.action)}</p></td>
        <td className="whitespace-nowrap text-slate-700">{disc(i.discipline)}<div className="text-[11.5px] text-slate-500">{party(i.owner)}</div></td>
      </tr>
    );
  }
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border-b border-line px-3 py-2 text-[14px] xl:border-b-0">
      <div className="text-[11.5px] font-medium text-slate-500">{label}</div>
      <div className="mt-0.5 leading-tight">{children}</div>
    </div>
  );
}
function Sub({ children }: { children: ReactNode }) {
  return <div className="mt-0.5 text-[11.5px] leading-snug text-slate-500">{children}</div>;
}

function BriefCol({ n, title, items, L }: { n: number; title: string; items: Bi[]; L: (b: Bi) => string }) {
  return (
    <div className="bg-white px-3 py-2.5">
      <h3 className="mb-1.5 text-[12px] font-semibold text-slate-700"><span className="me-1 text-slate-400">{n}.</span>{title}</h3>
      {items.length ? (
        <ol className="list-decimal space-y-1.5 ps-4 text-[12.5px] leading-snug text-slate-800 marker:text-slate-400">
          {items.map((x, i) => <li key={i}>{L(x)}</li>)}
        </ol>
      ) : <p className="text-[12.5px] text-slate-500">—</p>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function ImpactPanel({ id, issue, onSelect, slip, setSlip, openRecord }: {
  id: string; issue: Issue | undefined; onSelect: (id: string) => void;
  slip: '5' | '10' | '20'; setSlip: (s: '5' | '10' | '20') => void; openRecord: () => void;
}) {
  const an = useAnalysis();
  const { data } = useApp();
  const T = useT();
  const { L, d, ar, party, disc } = T;
  const tx = (en: string, a: string) => (ar ? a : en);
  const near = data.meta.nearCriticalThreshold;
  const byId = new Map(data.activities.map((a) => [a.id, a]));
  const a = byId.get(id)!;
  const s = an.unmitigated.byId[id];
  const rep = an.reported.byId[id];
  const imp = useMemo(() => impactOf(an, id), [an, id]);
  const canTest = a.type === 'task' && !a.actualFinish;
  const test = useMemo(() => (canTest ? slipTest(an, id, Number(slip)) : null), [an, id, slip, canTest]);
  const sources = issue ? [...new Set(issue.findings.flatMap((f) => f.sources))] : [];
  const options = useMemo(() => optionsFor(an, id, sources), [an, id, sources.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const ftc = s.totalFloat === null ? null : s.totalFloat + an.contractIdx - an.unmitigated.projectFinish;
  const nm = (x: string) => { const b = byId.get(x); return b ? (ar ? b.nameAr : b.name) : x; };
  const finish = (k: typeof s) => an.cal.finishDateOf(k.ef, k.es);
  const startShift = s.es - rep.es;
  const finishShift = s.ef - rep.ef;

  const chip = (x: string, current?: boolean) => {
    const f = an.unmitigated.byId[x]?.totalFloat;
    const late = f !== null && f !== undefined && f + an.contractIdx - an.unmitigated.projectFinish < 0;
    return (
      <button key={x} onClick={() => onSelect(x)} title={nm(x)} disabled={current}
        className={cx('rounded border px-1.5 py-0.5 font-mono text-[11.5px]', current ? 'border-blue-600 bg-blue-600 text-white' : late ? 'border-red-200 bg-red-50 text-red-800 hover:border-red-400' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400')}
        dir="ltr">{x}</button>
    );
  };

  return (
    <Section testId="impact" title={tx('Impact analysis', 'تحليل الأثر')} right={<button className="text-[12px] font-medium text-blue-700 hover:underline" onClick={openRecord} data-testid="open-record">{tx('Activity record & progress', 'سجل النشاط والتقدم')}</button>}>
      <div className="space-y-3 p-3 text-[12.5px]">
        <div>
          <div className="flex items-start gap-2">
            {issue && <SevBadge s={issue.priority} />}
            <div className="min-w-0">
              <div className="font-semibold text-slate-900"><span dir="ltr">{a.id}</span> · {nm(a.id)}</div>
              <div className="text-[11.5px] text-slate-500">{disc(a.discipline)} · {party(a.responsible)} · {T.t(s.status)}</div>
            </div>
          </div>
          {issue?.kind === 'consequence' && issue.drivenBy && (
            <p className="mt-2 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[12px] text-slate-700">
              {tx('This is a consequence. The action sits on', 'هذه نتيجة، والإجراء يكون على')} <button className="link-id" onClick={() => onSelect(issue.drivenBy!)} dir="ltr">{issue.drivenBy}</button> {nm(issue.drivenBy)}.
            </p>
          )}
        </div>

        <dl className="grid grid-cols-4 gap-px overflow-hidden rounded border border-line bg-line text-[11.5px]">
          {a.actualStart
            ? <Num label={tx('Actual start', 'البدء الفعلي')} value={d(a.actualStart)} sub={<>{a.physicalPct}% {tx('verified', 'متحقق')} · {a.reportedPct}% {tx('rep.', 'مُبلغ')}</>} />
            : <Num label={tx('Forecast start', 'البدء المتوقع')} value={d(an.cal.dateOf(s.es))} sub={<><span dir="ltr">{wdS(startShift)}</span> {tx('vs rep.', 'عن المُبلغ')}</>} />}
          <Num label={tx('Forecast finish', 'الانتهاء المتوقع')} value={d(finish(s))} sub={<><span dir="ltr">{wdS(finishShift)}</span> {tx('vs rep.', 'عن المُبلغ')}</>} />
          <Num label={tx('Total float', 'الفائض الكلي')} value={s.totalFloat === null ? '—' : <span dir="ltr">{s.totalFloat} {tx('wd', 'يوم')}</span>} sub={s.critical ? tx('critical path', 'مسار حرج') : tx('to forecast finish', 'حتى الإنجاز المتوقع')} />
          <Num label={tx('Float to contract', 'الفائض حتى العقد')} value={ftc === null ? '—' : <span className={floatCls(ftc, near)} dir="ltr">{wdS(ftc)} {tx('wd', 'يوم')}</span>} sub={tx('vs contract date', 'مقابل التاريخ التعاقدي')} />
        </dl>

        {issue && (
          <Block title={tx('Why it is at risk', 'لماذا هو معرّض للخطر')}>
            <ul className="space-y-2">
              {issue.findings.map((f) => (
                <li key={f.ref}>
                  <div className="text-[11px] font-medium text-slate-500"><span className="font-mono" dir="ltr">{f.ref}</span> · {L(f.rule)}</div>
                  <div className="text-slate-800">{L(f.detail)}</div>
                </li>
              ))}
            </ul>
          </Block>
        )}

        <Block title={tx('Dependency chain', 'سلسلة الاعتماديات')} sub={tx('Driving predecessors → this activity → the work it drives. Red = late against the contract.', 'الأنشطة السابقة الحاكمة ← هذا النشاط ← الأعمال التي يقودها. الأحمر = متأخر مقابل العقد.')}>
          <div className="flex flex-wrap items-center gap-1" data-testid="chain">
            {imp.chainUp.map((x) => <span key={x} className="contents">{chip(x)}<ChevronRight size={12} className="text-slate-400 rtl:rotate-180" /></span>)}
            {chip(id, true)}
            {imp.chainDown.map((x) => <span key={x} className="contents"><ChevronRight size={12} className="text-slate-400 rtl:rotate-180" />{chip(x)}</span>)}
          </div>
          {!imp.chainDown.length && !a.actualFinish && (
            <p className="mt-1 text-[11.5px] text-slate-500">{imp.freeFloat ? (ar ? `لا يقود أي نشاط لاحق حالياً: لديه فائض حر ${imp.freeFloat} يوم عمل قبل أن يؤثر في ما بعده.` : `It does not drive any successor today: ${imp.freeFloat} wd of free float before it affects the next activity.`) : tx('No successor in the network.', 'لا يوجد نشاط لاحق في الشبكة.')}</p>
          )}
        </Block>

        {imp.successors.length > 0 && (
          <Block title={tx('Affected successor activities', 'الأنشطة اللاحقة المتأثرة')} sub={ar ? `${imp.downstreamCount} نشاطاً بعده في الشبكة إجمالاً` : `${imp.downstreamCount} activities downstream in total`}>
            <table className="rtbl">
              <thead><tr><th>{tx('Activity', 'النشاط')}</th><th>{tx('Forecast start', 'البدء المتوقع')}</th><th>{tx('Float to contract', 'الفائض حتى العقد')}</th></tr></thead>
              <tbody>
                {imp.successors.slice(0, 6).map((r) => (
                  <tr key={r.id}>
                    <td><button className="text-start" onClick={() => onSelect(r.id)}><span className="link-id" dir="ltr">{r.id}</span> <span className="text-slate-700">{nm(r.id)}</span></button>{r.driven && <span className="ms-1 text-[10.5px] text-slate-500">({tx('driven', 'محكوم به')})</span>}</td>
                    <td className="whitespace-nowrap num">{d(r.start)}</td>
                    <td className={cx('whitespace-nowrap num', floatCls(r.floatToContract, near))} dir="ltr">{r.floatToContract === null ? '—' : `${wdS(r.floatToContract)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {imp.successors.length > 6 && <p className="mt-1 text-[11.5px] text-slate-500">+{imp.successors.length - 6}</p>}
          </Block>
        )}

        {imp.milestones.length > 0 && (
          <Block title={tx('Potential milestone impact', 'الأثر المحتمل على المعالم')}
            right={canTest && (
              <div className="flex items-center gap-1.5 text-[11.5px] text-slate-500">
                <span>{tx('Test a slip of', 'اختبر تأخيراً بـ')}</span>
                <Segmented value={slip} onChange={setSlip} options={[{ value: '5', label: '5' }, { value: '10', label: '10' }, { value: '20', label: '20' }]} />
                <span>{tx('wd', 'يوم')}</span>
              </div>
            )}>
            <table className="rtbl" data-testid="milestone-impact">
              <thead><tr><th>{tx('Milestone', 'المعلم')}</th><th>{tx('Forecast', 'المتوقع')}</th><th>{tx('Float to contract', 'الفائض حتى العقد')}</th>{test && <th>{ar ? `إذا تأخر ${slip}` : `If +${slip} wd`}</th>}</tr></thead>
              <tbody>
                {imp.milestones.map((m) => {
                  const dl = test?.milestones[m.id] ?? 0;
                  return (
                    <tr key={m.id}>
                      <td><button className="text-start" onClick={() => onSelect(m.id)}><span className="link-id" dir="ltr">{m.id}</span> <span className="text-slate-700">{nm(m.id)}</span></button></td>
                      <td className="whitespace-nowrap num">{d(m.start)}</td>
                      <td className={cx('whitespace-nowrap num', floatCls(m.floatToContract, near))} dir="ltr">{m.floatToContract === null ? '—' : wdS(m.floatToContract)}</td>
                      {test && <td className={cx('whitespace-nowrap num font-medium', dl > 0 ? 'text-red-700' : 'text-slate-500')} dir="ltr">{dl > 0 ? `+${dl} wd` : tx('no change', 'دون تغيير')}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {test && (
              <p className="mt-1 text-[11.5px] text-slate-600" data-testid="slip-result">
                {test.finish > 0
                  ? (ar ? `تأخير ${a.id} ${slip} يوم عمل يؤخر الإنجاز ${test.finish} يوم عمل (إعادة حساب كاملة للشبكة).` : `A ${slip} wd slip on ${a.id} moves completion by ${test.finish} wd (full network re-run).`)
                  : (ar ? `تأخير ${a.id} ${slip} يوم عمل يُمتص بالفائض ولا يؤخر الإنجاز.` : `A ${slip} wd slip on ${a.id} is absorbed by float; completion does not move.`)}
              </p>
            )}
          </Block>
        )}

        {(issue || options.length > 0) && (
          <Block title={tx('Suggested mitigation', 'المعالجة المقترحة')}>
            {issue && (
              <ul className="list-disc space-y-1 ps-4 text-slate-800 marker:text-slate-400">
                {[...new Map(issue.findings.map((f) => [f.action.en, f])).values()].map((f) => <li key={f.ref}>{L(f.action)} <span className="text-[11.5px] text-slate-500">— {party(f.owner)}</span></li>)}
              </ul>
            )}
            {options.length > 0 && (
              <div className="mt-2 space-y-1" data-testid="linked-options">
                <div className="text-[11px] font-medium text-slate-500">{tx('Recovery options linked to this activity (calculated gain at completion)', 'خيارات تعافٍ مرتبطة بهذا النشاط (الفائدة المحسوبة على الإنجاز)')}</div>
                {options.map((x) => (
                  <div key={x.ref} className="flex items-start gap-2 rounded border border-line px-2 py-1">
                    <span className="font-mono text-[11.5px] text-slate-600" dir="ltr">{x.ref}</span>
                    <span className="min-w-0 flex-1 text-slate-800">{L(x.text)}</span>
                    <span className="shrink-0 text-end text-[11.5px]">
                      <span className={cx('block font-medium num', !x.feasible ? 'text-slate-400' : (x.gain ?? 0) > 0 ? 'text-green-700' : 'text-slate-500')} dir="ltr">
                        {!x.feasible ? tx('not feasible', 'غير ممكن') : (x.gain ?? 0) > 0 ? tx(`gains ${x.gain} wd`, `يكسب ${x.gain} يوم`) : tx('no gain', 'دون فائدة')}
                      </span>
                      <span className="text-slate-500">{x.inPlan ? T.t(x.status ?? '') : tx('library', 'من المكتبة')}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Block>
        )}
      </div>
    </Section>
  );
}

function Num({ label, value, sub }: { label: string; value: ReactNode; sub: ReactNode }) {
  return (
    <div className="bg-white px-2 py-1.5">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-[12.5px] font-semibold text-slate-900 num">{value}</dd>
      <dd className="text-[10.5px] text-slate-500">{sub}</dd>
    </div>
  );
}

function Block({ title, sub, right, children }: { title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="border-t border-line pt-2.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[12px] font-semibold text-slate-700">{title}</h3>
          {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}
