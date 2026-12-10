'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, RotateCcw, XCircle } from 'lucide-react';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { ActLink, Card, DeltaWd, Errors, PageHeader } from '@/components/ui';
import { CompletionStrip, MilestoneChart } from '@/components/charts';
import { DEFAULT_LEVERS, isResourceDriven, type ScenarioInputs } from '@/modules/simulation/engine';
import type { ScheduleKey } from '@/modules/simulation/analysis';
import { statusOf } from '@/modules/scheduling/cpm';
import { actionText, type Bi } from '@/i18n/text';
import { cx } from '@/utils/format';

const KEYS: ScheduleKey[] = ['baseline', 'forecast', 'unmitigated', 'recovery'];

export default function SimulatorPage() {
  const an = useAnalysis();
  const { data, inputs, setLevers, saveAction, newActionId } = useApp();
  const T = useT();
  const { t, L, d, name, wd, party } = T;
  const set = (f: (p: ScenarioInputs) => ScenarioInputs, label: Bi) => setLevers(f, label);

  const handovers = data.activities.filter((a) => a.isHandover && !a.actualFinish);
  const packages = data.procurement.filter((p) => p.acceptance !== 'Accepted');
  const approvals = [
    ...data.items.filter((i) => i.category === 'Approved drawings' && i.status !== 'Ready').map((i) => ({ id: i.id, label: T.ar ? i.descriptionAr : i.description })),
    ...data.interfaces.filter((i) => i.status !== 'Agreed' && i.status !== 'Closed').map((i) => ({ id: i.id, label: T.ar ? i.descriptionAr : i.description })),
  ];
  const label: Record<ScheduleKey, string> = { baseline: t('Baseline'), reported: t('Reported programme'), forecast: t('Current forecast'), unmitigated: t('Scenario without intervention'), recovery: t('Scenario with recovery') };

  const floatRows = useMemo(() => data.activities
    .filter((a) => !a.actualFinish && a.type === 'task')
    .map((a) => ({ a, f: an.forecast.byId[a.id].totalFloat ?? 0, u: an.unmitigated.byId[a.id].totalFloat ?? 0, r: an.recovery.byId[a.id].totalFloat ?? 0 }))
    .filter((x) => x.f !== x.u || x.u !== x.r)
    .sort((x, y) => Math.min(x.u, x.r) - Math.min(y.u, y.r) || (y.f - y.u) - (x.f - x.u))
    .slice(0, 16), [an, data.activities]);

  const demoPreset = () => set((p) => ({ ...p, handoverDelay: { activityId: 'A4110', days: 14 }, procurementDelay: { packageId: 'PRC-SIG-02', days: 10 }, approvalDelay: { targetId: 'RI-03', days: 7 } }), { en: 'Scenario preset applied', ar: 'تم تطبيق السيناريو الجاهز' });
  const reset = () => set((p) => ({ ...p, ...structuredClone(DEFAULT_LEVERS) }), { en: 'Scenario levers reset', ar: 'تمت إعادة روافع السيناريو' });

  return (
    <div className="space-y-4">
      <PageHeader title={t('What-if Simulator')}
        subtitle={T.ar ? 'غيّر الروافع لترى كيف ينتقل التأخير عبر الشبكة، ثم قارن خط الأساس والتوقع الحالي والسيناريو دون تدخل والسيناريو مع التعافي.' : 'Move the levers to see how a delay travels through the network, then compare the baseline, the current forecast, the scenario without intervention and the scenario with recovery.'}
        actions={<>{data.source !== 'p6' && <button className="btn" onClick={demoPreset} data-testid="preset">{t('Preset')}: +14 / +10 / +7</button>}<button className="btn" onClick={reset}><RotateCcw size={14} />{t('Reset levers')}</button></>} />

      <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
        <Card title={t('Scenario levers')} id="levers">
          <div className="space-y-5 text-[13px]">
            <Lever title={t('Civil handover delayed')} days={inputs.handoverDelay.days} max={60} testid="lever-handover"
              onDays={(v) => set((p) => ({ ...p, handoverDelay: { ...p.handoverDelay, days: v } }), { en: `Handover delay ${v} wd`, ar: `تأخير التسليم ${v} يوم عمل` })}>
              <select className="input w-full" value={inputs.handoverDelay.activityId} onChange={(e) => set((p) => ({ ...p, handoverDelay: { ...p.handoverDelay, activityId: e.target.value } }), { en: 'Handover changed', ar: 'تغيير التسليم' })}>
                {handovers.map((a) => <option key={a.id} value={a.id}>{a.id} — {name(a)}</option>)}
              </select>
            </Lever>
            <Lever title={t('Signalling material delayed')} days={inputs.procurementDelay.days} max={60} testid="lever-proc"
              onDays={(v) => set((p) => ({ ...p, procurementDelay: { ...p.procurementDelay, days: v } }), { en: `Delivery delay ${v} wd`, ar: `تأخير التوريد ${v} يوم عمل` })}>
              <select className="input w-full" value={inputs.procurementDelay.packageId} onChange={(e) => set((p) => ({ ...p, procurementDelay: { ...p.procurementDelay, packageId: e.target.value } }), { en: 'Package changed', ar: 'تغيير الحزمة' })}>
                {packages.map((p) => <option key={p.id} value={p.id}>{p.id} — {T.ar ? p.packageAr : p.package}</option>)}
              </select>
            </Lever>
            <Lever title={t('Design approval delayed')} days={inputs.approvalDelay.days} max={60} testid="lever-approval"
              onDays={(v) => set((p) => ({ ...p, approvalDelay: { ...p.approvalDelay, days: v } }), { en: `Approval delay ${v} wd`, ar: `تأخير الاعتماد ${v} يوم عمل` })}>
              <select className="input w-full" value={inputs.approvalDelay.targetId} onChange={(e) => set((p) => ({ ...p, approvalDelay: { ...p.approvalDelay, targetId: e.target.value } }), { en: 'Approval item changed', ar: 'تغيير بند الاعتماد' })}>
                {approvals.map((x) => <option key={x.id} value={x.id}>{x.id} — {x.label.slice(0, 60)}</option>)}
              </select>
            </Lever>
            <div>
              <div className="flex items-center justify-between"><span className="font-medium text-slate-800">{t('Installation resource availability')}</span><span className="num font-semibold">{inputs.resourceAvailability}%</span></div>
              <input type="range" className="mt-1 w-full" min={50} max={120} step={5} value={inputs.resourceAvailability}
                onChange={(e) => set((p) => ({ ...p, resourceAvailability: +e.target.value }), { en: `Resources ${e.target.value}%`, ar: `الموارد ${e.target.value}%` })} data-testid="lever-res" />
              <p className="mt-0.5 text-[11.5px] text-slate-500">{T.ar ? 'يغيّر مدد أنشطة التركيب المعتمدة على الفرق فقط: المدة × 100 ÷ التوفر.' : 'Scales crew-driven installation durations only: duration × 100 ÷ availability.'}</p>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card title={t('Project completion')} sub={T.ar ? 'المقارنة بين البرامج الأربعة' : 'Four-way comparison'}>
            <CompletionStrip an={an} keys={KEYS} />
            <div className="mt-4 overflow-x-auto">
              <table className="tbl" data-testid="comparison">
                <thead><tr><th>{t('Scenario')}</th><th>{t('Forecast completion')}</th><th>{T.ar ? 'مقابل خط الأساس' : 'vs baseline'}</th><th>{t('vs contract')}</th><th>{T.ar ? 'أنشطة حرجة مفتوحة' : 'Open critical activities'}</th></tr></thead>
                <tbody>
                  {KEYS.map((k) => (
                    <tr key={k}>
                      <td className="font-medium">{label[k]}</td>
                      <td className="num font-semibold" data-testid={`finish-${k}`}>{d(an.finish[k])}</td>
                      <td><DeltaWd n={an.finishIdx[k] - an.baseline.projectFinish} /></td>
                      <td><DeltaWd n={an.finishIdx[k] - an.contractIdx} /></td>
                      <td className="num">{data.activities.filter((a) => !a.actualFinish && an[k].byId[a.id].critical).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>

      <Card title={t('Key milestones')}>
        <MilestoneChart an={an} keys={KEYS} />
        <div className="mt-3 overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>{t('Milestone')}</th>{KEYS.map((k) => <th key={k}>{label[k]}</th>)}<th>{T.ar ? 'الفائض (دون تدخل ← مع التعافي)' : 'Float (no intervention → recovery)'}</th></tr></thead>
            <tbody>
              {an.milestones.map((r) => (
                <tr key={r.id}>
                  <td><ActLink id={r.id} withName /></td>
                  {KEYS.map((k) => <td key={k} className="num whitespace-nowrap">{d(r.dates[k])}{k !== 'baseline' && <span className="ms-1.5"><DeltaWd n={r.variance[k]} /></span>}</td>)}
                  <td className="num whitespace-nowrap">{r.float.unmitigated ?? '—'} → {r.float.recovery ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={t('Float changes')} sub={t('Activities whose float changes in the scenario')} pad={false}>
          <div className="overflow-x-auto">
            <table className="tbl" data-testid="float-changes">
              <thead><tr><th>{t('Activity')}</th><th>{t('Current forecast')}</th><th>{t('No intervention')}</th><th>{t('With recovery')}</th></tr></thead>
              <tbody>
                {floatRows.map(({ a, f, u, r }) => (
                  <tr key={a.id}>
                    <td><ActLink id={a.id} /> <span className="ms-1">{name(a)}</span></td>
                    <td className="num">{f}</td>
                    <td className={cx('num', u <= 0 && 'font-semibold text-red-700')}>{u} <span className="text-[11.5px]"><DeltaWd n={f - u} /></span></td>
                    <td className={cx('num', r <= 0 && 'font-semibold text-red-700')}>{r}</td>
                  </tr>
                ))}
                {!floatRows.length && <tr><td colSpan={4} className="text-slate-500">{T.ar ? 'لا تغيير في الفائض. حرّك أحد الروافع.' : 'No float changes. Move a lever.'}</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-4 py-2 text-[12px] text-slate-500">{T.ar ? 'الفائض بأيام العمل. السالب يعني أن النشاط يؤخر تاريخ الإنجاز.' : 'Float in working days. The change column shows float consumed by the scenario.'}</p>
        </Card>

        <Card title={t('Recovery in this scenario')} sub={t('Recovery actions are managed on the Recovery Planning page. Every action that is not rejected and whose prerequisites are met is included here.')}>
          <ul className="space-y-2 text-[13px]">
            {an.actions.map((x) => (
              <li key={x.action.id} className="flex items-start gap-2">
                {x.applied ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-green-600" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-slate-400" />}
                <div className="min-w-0">
                  <div><span className="mono" dir="ltr">{x.action.id}</span> {actionText(x.action, T.lang)}</div>
                  <div className="text-[12px] text-slate-500">
                    {x.applied ? <>{t('Calculated benefit')}: {wd(x.standaloneGain ?? 0)} {t('alone')} · {wd(x.marginalGain ?? 0)} {t('in plan')}</>
                      : !x.active ? t('Rejected') : <>{t('Not applied')}: {x.checks.filter((c) => !c.met).map((c) => L(c.label)).join('; ')}</>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <TestLever />
          <Link href="/recovery/" className="mt-3 inline-block text-[12.5px] font-medium text-blue-700 hover:underline">{t('Recovery Planning')} →</Link>
        </Card>
      </div>

      <Card title={t('Assumptions')}>
        <ul className="list-disc space-y-1 ps-5 text-[13px] text-slate-700">
          {(T.ar ? [
            'التوقعات حتمية بنقطة واحدة: لا توجد احتمالات أو محاكاة مونت كارلو.',
            'يُطبَّق تأخير التسليم كمدة إضافية على نشاط التسليم؛ وتأخير المواد كإزاحة لتاريخ التسليم؛ وتأخير الاعتماد كإزاحة لتاريخ معالجة البند أو الواجهة.',
            'لا تُطبَّق القيود على الأعمال الجارية بل تُعرض كتنبيه، لأن المحرك لا يعرف أي جزء من العمل المتبقي يتأثر.',
            'لا يُحسب أي تعافٍ إلا إذا كانت متطلباته متوفرة في البيانات، ولا يُحذف منطق إلزامي أبداً؛ إعادة التسلسل تقتصر على المنطق التفضيلي أو التداخل المسموح فنياً.',
            'الموارد غير موزونة (لا توجد تسوية موارد). تكلفة التعافي غير محسوبة.',
          ] : [
            'Deterministic single-point forecasts: no probabilities or Monte Carlo simulation.',
            'A handover delay is added as duration on the handover activity; a material delay moves the delivery date; an approval delay moves the clearance date of the register item or interface.',
            'Constraints are not applied to work already in progress; they are flagged, because the engine cannot tell which part of the remaining scope they affect.',
            'Recovery is only credited when its prerequisites are met in the data, and mandatory logic is never removed; resequencing is limited to preferential logic or technically permissible overlaps.',
            'Resources are not levelled. The cost of recovery is not calculated.',
          ]).map((x) => <li key={x}>{x}</li>)}
        </ul>
      </Card>
    </div>
  );
}

function TestLever() {
  const { data, saveAction, newActionId } = useApp();
  const T = useT();
  const { t, name, party } = T;
  const [act, setAct] = useState(() => (data.activities.some((a) => a.id === 'A6030') ? 'A6030' : ''));
  const [pct, setPct] = useState(50);
  const [errs, setErrs] = useState<Bi[]>([]);
  const options = data.activities.filter((a) => isResourceDriven(a) && statusOf(a, true) !== 'Completed');
  const actId = act || options[0]?.id || '';
  const add = () => {
    if (pct <= 0 || pct > 100) return setErrs([{ en: 'Extra crew must be between 1 and 100%.', ar: 'يجب أن يكون الفريق الإضافي بين 1 و100%.' }]);
    setErrs([]);
    const a = data.activities.find((x) => x.id === actId);
    if (!a) return;
    saveAction({ id: newActionId(), kind: 'add-resources', activityId: actId, extraCrewPct: pct, description: `Additional ${pct}% crew on ${a.name}`, descriptionAr: `فريق إضافي ${pct}% على ${a.nameAr}`, responsible: a.responsible, targetDate: data.meta.dataDate, expectedBenefit: 0, status: 'Proposed' });
  };
  return (
    <div className="mt-4 rounded-md border border-line p-3">
      <div className="font-medium text-slate-800">{t('Additional resources')}</div>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <select className="input max-w-[240px]" value={actId} onChange={(e) => setAct(e.target.value)} data-testid="res-act">{options.map((a) => <option key={a.id} value={a.id}>{a.id} — {name(a)}</option>)}</select>
        <label className="flex items-center gap-1 text-[12.5px]">+<input type="number" className="input w-20" min={1} max={100} value={pct} onChange={(e) => setPct(+e.target.value)} />%</label>
        <button className="btn" onClick={add} data-testid="add-res"><Plus size={14} />{t('Add to action plan')}</button>
      </div>
      <p className="mt-1 text-[11.5px] text-slate-500">{T.ar ? `${party(options.find((a) => a.id === actId)?.responsible)} · الخفض في المدة محدود بـ 30% (تناقص العائد والازدحام).` : `${party(options.find((a) => a.id === actId)?.responsible)} · Duration reduction is capped at 30% (diminishing returns, congestion).`}</p>
      <Errors list={errs} />
    </div>
  );
}

function Lever({ title, days, max, onDays, children, testid }: { title: string; days: number; max: number; onDays: (v: number) => void; children: React.ReactNode; testid: string }) {
  const { t } = useT();
  return (
    <div>
      <div className="flex items-center justify-between"><span className="font-medium text-slate-800">{title}</span><span className={cx('num font-semibold', days > 0 ? 'text-amber-700' : 'text-slate-500')} dir="ltr">+{days} {t('wd')}</span></div>
      <div className="mt-1.5">{children}</div>
      <input type="range" className="mt-2 w-full" min={0} max={max} value={days} onChange={(e) => onDays(+e.target.value)} data-testid={testid} aria-label={title} />
    </div>
  );
}
