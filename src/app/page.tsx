'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { AlertTriangle, ArrowRight, CircleCheck, CircleX, CircleAlert } from 'lucide-react';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { Card, CritTag, DeltaWd, PageHeader, ReadyBadge, Ref, SevBadge, Stat, ActLink } from '@/components/ui';
import { CompletionStrip, DisciplineChart, SCurveChart } from '@/components/charts';
import { criticalPathChange, disciplineBreakdown, managementSummary, openConstraints, scheduleHealth } from '@/modules/reporting/report';
import { upcomingStarts } from '@/modules/readiness/readiness';
import { cx } from '@/utils/format';

export default function ExecutiveOverview() {
  const an = useAnalysis();
  const { warnings, openActivity, data } = useApp();
  const T = useT();
  const { t, L, d, name, wd, cat } = T;
  const m = an.metrics;
  const health = scheduleHealth(an, 'forecast');
  const summary = useMemo(() => managementSummary(an, warnings), [an, warnings]);
  const disc = useMemo(() => disciplineBreakdown(an), [an]);
  const cons = useMemo(() => openConstraints(an), [an]);
  const cp = criticalPathChange(an);
  const fcVsBase = an.forecast.projectFinish - an.baseline.projectFinish;
  const fcVsContract = an.forecast.projectFinish - an.contractIdx;
  const high = warnings.filter((w) => w.severity === 'Critical' || w.severity === 'High');
  const starts = upcomingStarts(data, an.readiness);
  const blockedStarts = starts.filter((r) => r.blockers.length);
  // The readiness warning: the blocked upcoming start with the least float.
  const focus = [...blockedStarts].sort((a, b) => (an.forecast.byId[a.id].totalFloat ?? 1e9) - (an.forecast.byId[b.id].totalFloat ?? 1e9))[0];
  const focusAct = focus && data.activities.find((a) => a.id === focus.id)!;
  const cpOpen = an.forecast.criticalPath.filter((id) => !data.activities.find((a) => a.id === id)?.actualFinish);
  const nextMs = an.milestones.filter((r) => !data.activities.find((a) => a.id === r.id)!.actualFinish);
  const HealthIcon = health.health === 'Red' ? CircleX : health.health === 'Amber' ? CircleAlert : CircleCheck;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Executive Overview')}
        subtitle={T.ar ? 'مترو الرياض – الامتداد الشمالي (دراسة حالة توضيحية). جميع المؤشرات محسوبة من البرنامج الزمني والسجلات؛ لا يوجد رقم مُدخل يدوياً.' : `${an.data.meta.name}. Every figure on this page is calculated from the schedule and the registers; none is typed in.`}
      />

      <div className={cx('card flex flex-col gap-2 border-s-4 px-4 py-3 md:flex-row md:items-center', health.health === 'Red' ? 'border-s-red-600' : health.health === 'Amber' ? 'border-s-amber-500' : 'border-s-green-600')} data-testid="status-banner">
        <div className="flex items-center gap-2">
          <HealthIcon size={20} className={health.health === 'Red' ? 'text-red-600' : health.health === 'Amber' ? 'text-amber-600' : 'text-green-600'} />
          <span className="font-semibold text-slate-900">{t('Project status')}: {t(health.health)}</span>
        </div>
        <span className="text-[13px] text-slate-600 md:ms-2">{L(health.reason)}</span>
        <span className="text-[11.5px] text-slate-400 md:ms-auto" title={t('Red: completion after the contractual date. Amber: inside the contract but more than 10 wd behind baseline, or readiness below 70%. Green: otherwise.')}>{t('How the status is set')} ⓘ</span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label={t('Planned progress')} value={T.pct(m.planned)} />
        <Stat label={t('Reported progress')} value={T.pct(m.reported)} tone={m.progressVariance < -2 ? 'warn' : 'neutral'} sub={<><span dir="ltr">{m.progressVariance >= 0 ? '+' : '−'}{Math.abs(m.progressVariance).toFixed(1)} {t('pts')}</span> {t('vs planned')}</>} />
        <Stat label={t('Verified progress')} value={T.pct(m.physical)} sub={<><span dir="ltr">−{m.progressGap.toFixed(1)} {t('pts')}</span> {T.ar ? 'مقابل المُبلغ' : 'vs reported'}</>} />
        <Stat label={t('Forecast completion')} value={<span className="text-[18px]">{d(an.finish.forecast)}</span>} tone={fcVsContract > 0 ? 'bad' : 'neutral'} sub={<><DeltaWd n={fcVsBase} /> {T.ar ? 'مقابل خط الأساس' : 'vs baseline'}</>} id="kpi-forecast" />
        <Stat label={t('vs contract')} value={<DeltaWd n={fcVsContract} />} tone={fcVsContract > 0 ? 'bad' : 'good'} sub={`${t('Contract completion')} ${d(an.data.meta.contractCompletion)}`} />
        <Stat label={t('Execution readiness')} value={`${m.eri.toFixed(0)}%`} tone={m.eri < 70 ? 'warn' : 'good'} sub={t('next 90 working days')} id="kpi-eri" />
        <Stat label={t('Open constraints')} value={cons.length} sub={T.ar ? `${cons.filter((c) => c.status === 'Blocked').length} معطّل` : `${cons.filter((c) => c.status === 'Blocked').length} blocked`} tone={cons.some((c) => c.status === 'Blocked') ? 'warn' : 'neutral'} />
        <Stat label={t('High-priority warnings')} value={high.length} tone={warnings.some((w) => w.severity === 'Critical') ? 'bad' : 'neutral'} sub={T.ar ? `${warnings.filter((w) => w.severity === 'Critical').length} حرج` : `${warnings.filter((w) => w.severity === 'Critical').length} critical`} />
      </div>

      {focus && focusAct && (
        <div className="card border-amber-300 bg-amber-50/60 p-4" id="readiness-warning" data-testid="readiness-warning">
          <div className="flex flex-col gap-3 md:flex-row md:items-start">
            <AlertTriangle className="shrink-0 text-amber-600" size={22} />
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-amber-800">{t('Readiness warning')}</div>
              <p className="mt-0.5 text-[14.5px] font-semibold text-slate-900">
                {T.ar
                  ? `${name(focusAct)} مخطط بدؤه في ${d(focus.plannedStart)}، لكن ${focus.blockers.length} من متطلباته معطّلة.`
                  : `${name(focusAct)} is planned to start ${d(focus.plannedStart)}, but ${focus.blockers.length} of its prerequisites are blocked.`}
              </p>
              <p className="mt-1 text-[13px] text-slate-700">
                {T.ar
                  ? `التقدم المُبلغ للأعمال السابقة يبدو مطمئناً، لكن شروط البدء غير متوفرة. ${an.forecast.byId[focus.id].totalFloat === 0 ? 'النشاط على المسار الحرج؛ أي تأخير فيه ينتقل مباشرة إلى تاريخ الإنجاز.' : ''} ${blockedStarts.length} نشاطاً قادماً لديه متطلب معطّل.`
                  : `Progress on the preceding work looks reasonable, but the conditions to start are not in place. ${an.forecast.byId[focus.id].totalFloat === 0 ? 'It is on the critical path, so any delay here moves completion directly.' : ''} ${blockedStarts.length} upcoming starts have a blocked prerequisite.`}
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {focus.blockers.map((b) => (
                  <li key={b.ref} className="inline-flex items-center gap-1.5 rounded border border-amber-200 bg-white px-2 py-1 text-[12px]">
                    <ReadyBadge s="Blocked" compact /> <span className="text-slate-600">{cat(b.category)}:</span> <Ref id={b.ref} />
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex shrink-0 gap-2">
              <button className="btn btn-primary" onClick={() => openActivity(focus.id)} data-testid="investigate">{t('Investigate')}<ArrowRight size={14} className="rtl:rotate-180" /></button>
              <Link className="btn" href="/readiness/">{t('Readiness & Constraints')}</Link>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card title={t('Management summary')}>
          <div className="space-y-2.5 text-[13.5px] leading-relaxed text-slate-800" data-testid="mgmt-summary">
            {summary.map((p, i) => <p key={i}>{L(p)}</p>)}
          </div>
        </Card>
        <Card title={t('Completion dates')} sub={T.ar ? 'الإنجاز حسب كل برنامج مقابل التاريخ التعاقدي' : 'Completion by programme against the contractual date'}>
          <CompletionStrip an={an} keys={['baseline', 'reported', 'forecast', ...(an.hasScenario ? ['unmitigated' as const] : []), 'recovery']} />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <Card title={t('S-curve')} sub={t('Cumulative weighted progress')}><SCurveChart an={an} /></Card>
        <Card title={t('Critical path status')} id="cp-card">
          <p className="text-[13px] text-slate-700">{t('Critical path runs through')}:</p>
          <ol className="mt-2 space-y-1">
            {cpOpen.map((id, i) => {
              const a = data.activities.find((x) => x.id === id)!;
              const isNew = cp.entered.includes(id);
              return (
                <li key={id} className="flex items-center gap-2 text-[12.5px]">
                  <span className="w-5 text-end text-slate-400 num">{i + 1}</span>
                  <ActLink id={id} /> <span className="truncate text-slate-800">{name(a)}</span>
                  {isNew && <span className="chip ms-auto bg-amber-50 text-amber-800 ring-amber-200">{T.ar ? 'جديد على المسار' : 'new on path'}</span>}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-[12px] text-slate-500">
            {cp.entered.length
              ? (T.ar ? `${cp.entered.length} من الأنشطة دخلت المسار الحرج مقارنة بالبرنامج المُبلغ، الذي يمر عبر ${cp.reported.slice(0, 3).join(' ← ')}.` : `${cp.entered.length} activities are on the critical path that the reported programme does not show (it runs through ${cp.reported.slice(0, 3).join(' → ')}).`)
              : t('unchanged')}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={t('Upcoming milestones')} pad={false}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>{t('Milestone')}</th><th>{t('Baseline')}</th><th>{t('Current forecast')}</th><th>{t('Variance')}</th><th>{t('Total float')}</th></tr></thead>
              <tbody>
                {nextMs.map((r) => {
                  const a = data.activities.find((x) => x.id === r.id)!;
                  return (
                    <tr key={r.id}>
                      <td><ActLink id={r.id} /> <span className="ms-1">{name(a)}</span></td>
                      <td className="num whitespace-nowrap">{d(r.dates.baseline)}</td>
                      <td className="num whitespace-nowrap font-medium">{d(r.dates.forecast)}</td>
                      <td><DeltaWd n={r.variance.forecast} /></td>
                      <td className="num">{r.float.forecast === null ? '—' : r.float.forecast <= 0 ? <CritTag /> : wd(r.float.forecast)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title={t('High-priority warnings')} right={<Link href="/risks/" className="text-[12.5px] font-medium text-blue-700 hover:underline">{t('View all')}</Link>} pad={false}>
          <ul className="divide-y divide-line">
            {high.slice(0, 6).map((w) => (
              <li key={w.id} className="flex items-start gap-3 px-4 py-2.5">
                <SevBadge s={w.severity} />
                <div className="min-w-0 text-[13px]">
                  <div className="font-medium text-slate-900">{L(w.title)}</div>
                  <div className="text-[12px] text-slate-500">{t('Owner')}: {T.party(w.owner)} · {t('Resolve by')}: {w.resolveBy ? d(w.resolveBy) : t('Act now')}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title={t('Discipline progress')}><DisciplineChart rows={disc} /></Card>
      <p className="text-[12px] text-slate-500">{t('Working calendar')}: {t('Sunday–Thursday working week; Friday and Saturday off; public holidays excluded. All durations, lags and float are in working days.')}</p>
    </div>
  );
}
