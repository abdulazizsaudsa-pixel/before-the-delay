'use client';

import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { actionText } from '@/i18n/text';
import { PageHeader } from '@/components/ui';
import { criticalPathChange, disciplineBreakdown, managementSummary, openConstraints, scheduleHealth } from '@/modules/reporting/report';
import type { ScheduleKey } from '@/modules/simulation/analysis';
import { cx } from '@/utils/format';

export default function ReportPage() {
  const an = useAnalysis();
  const { warnings, data, inputs } = useApp();
  const T = useT();
  const { t, L, d, name, party, disc, e, wd } = T;
  const [note, setNote] = useState(false);
  const summary = useMemo(() => managementSummary(an, warnings), [an, warnings]);
  const health = scheduleHealth(an, 'forecast');
  const cons = openConstraints(an);
  const discs = disciplineBreakdown(an);
  const cp = criticalPathChange(an);
  const m = an.metrics;
  const byId = (id: string) => data.activities.find((a) => a.id === id);
  const fmtSigned = (n: number) => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${Math.abs(n)}`);

  const levers: string[] = [];
  if (inputs.handoverDelay.days) levers.push(T.ar ? `تأخير تسليم ${inputs.handoverDelay.activityId} +${inputs.handoverDelay.days} يوم عمل` : `${inputs.handoverDelay.activityId} handover +${inputs.handoverDelay.days} wd`);
  if (inputs.procurementDelay.days) levers.push(T.ar ? `تأخير توريد ${inputs.procurementDelay.packageId} +${inputs.procurementDelay.days} يوم عمل` : `${inputs.procurementDelay.packageId} delivery +${inputs.procurementDelay.days} wd`);
  if (inputs.approvalDelay.days) levers.push(T.ar ? `تأخير اعتماد ${inputs.approvalDelay.targetId} +${inputs.approvalDelay.days} يوم عمل` : `${inputs.approvalDelay.targetId} approval +${inputs.approvalDelay.days} wd`);
  if (inputs.resourceAvailability !== 100) levers.push(T.ar ? `توفر الموارد ${inputs.resourceAvailability}%` : `crews at ${inputs.resourceAvailability}%`);
  const applied = an.actions.filter((a) => a.applied);
  const blockedActions = an.actions.filter((a) => a.active && !a.feasible);
  const keys: ScheduleKey[] = ['baseline', 'reported', 'forecast', 'unmitigated', 'recovery'];
  const label: Record<ScheduleKey, string> = { baseline: t('Baseline'), reported: t('Reported programme'), forecast: t('Current forecast'), unmitigated: t('Scenario without intervention'), recovery: t('Scenario with recovery') };

  const exportPdf = () => {
    if (window.self !== window.top) { setNote(true); return; }
    window.print();
  };

  return (
    <div>
      <div className="no-print">
        <PageHeader title={t('Management Report')} subtitle={t('PDF export opens the browser print dialog. Choose "Save as PDF".')}
          actions={<button className="btn btn-primary" onClick={exportPdf} data-testid="export-pdf"><Printer size={14} />{t('Export PDF')}</button>} />
        {note && <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{t('Printing is blocked in this embedded viewer. Open the app in its own browser tab (or run it locally) to export the PDF.')}</p>}
      </div>

      <article className="report-page card mx-auto max-w-[900px] space-y-6 p-8 text-[12.5px] leading-relaxed text-slate-800" data-testid="report">
        <header className="border-b-2 border-navy-900 pb-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('Weekly project controls report')}</div>
          <h1 className="mt-1 text-[20px] font-semibold text-slate-900">{T.projectName}</h1>
          <div className="mt-1 flex flex-wrap gap-x-5 text-[12px] text-slate-600">
            <span>{t('Data date')}: <b>{d(data.meta.dataDate)}</b></span>
            <span>{t('Contract completion')}: <b>{d(data.meta.contractCompletion)}</b></span>
            <span>{t('Scenario')}: {levers.length ? levers.join(' · ') : t('Current status, no scenario delays')}</span>
          </div>
        </header>

        <Section n={1} title={t('Overall status')}>
          <div className="keep mb-2 flex items-center gap-2">
            <span className={cx('inline-block h-3 w-3 rounded-full', health.health === 'Red' ? 'bg-red-600' : health.health === 'Amber' ? 'bg-amber-500' : 'bg-green-600')} />
            <b>{t(health.health)}</b> — {L(health.reason)}
          </div>
          <div className="space-y-1.5">{summary.map((p, i) => <p key={i}>{L(p)}</p>)}</div>
        </Section>

        <Section n={2} title={t('Progress comparison')}>
          <table className="rtbl keep">
            <thead><tr><th>{t('Discipline')}</th><th>{t('Planned')}</th><th>{t('Reported')}</th><th>{t('Verified')}</th><th>{t('Variance')}</th><th>{t('Readiness')}</th></tr></thead>
            <tbody>
              <tr className="font-semibold"><td>{T.ar ? 'المشروع' : 'Project'}</td><td>{m.planned.toFixed(1)}%</td><td>{m.reported.toFixed(1)}%</td><td>{m.physical.toFixed(1)}%</td><td dir="ltr">{fmtSigned(+m.progressVariance.toFixed(1))} {t('pts')}</td><td>{m.eri.toFixed(0)}%</td></tr>
              {discs.map((r) => <tr key={r.discipline}><td>{disc(r.discipline)}</td><td>{r.planned.toFixed(1)}%</td><td>{r.reported.toFixed(1)}%</td><td>{r.physical.toFixed(1)}%</td><td dir="ltr">{fmtSigned(+(r.reported - r.planned).toFixed(1))}</td><td>{r.readiness === null ? '—' : `${r.readiness.toFixed(0)}%`}</td></tr>)}
            </tbody>
          </table>
        </Section>

        <Section n={3} title={t('Forecast completion')}>
          <table className="rtbl keep">
            <thead><tr><th /><th>{t('Forecast completion')}</th><th>{T.ar ? 'مقابل خط الأساس' : 'vs baseline'}</th><th>{t('vs contract')}</th></tr></thead>
            <tbody>{keys.map((k) => <tr key={k}><td>{label[k]}</td><td><b>{d(an.finish[k])}</b></td><td dir="ltr">{fmtSigned(an.finishIdx[k] - an.baseline.projectFinish)} {t('wd')}</td><td dir="ltr" className={an.finishIdx[k] > an.contractIdx ? 'text-red-700' : ''}>{fmtSigned(an.finishIdx[k] - an.contractIdx)} {t('wd')}</td></tr>)}</tbody>
          </table>
        </Section>

        <Section n={4} title={t('Critical path')}>
          <table className="rtbl keep">
            <thead><tr><th>{t('ID')}</th><th>{t('Activity')}</th><th>{t('Forecast start')}</th><th>{t('Forecast finish')}</th><th>{t('Responsible')}</th></tr></thead>
            <tbody>{an.forecast.criticalPath.filter((id) => !byId(id)?.actualFinish).map((id) => { const s = an.forecast.byId[id]; return <tr key={id}><td dir="ltr">{id}</td><td>{name(byId(id))}{cp.entered.includes(id) && <span className="text-amber-700"> *</span>}</td><td>{d(an.cal.dateOf(s.es))}</td><td>{byId(id)?.type === 'milestone' ? '—' : d(an.cal.finishDateOf(s.ef, s.es))}</td><td>{party(byId(id)?.responsible)}</td></tr>; })}</tbody>
          </table>
          {cp.entered.length > 0 && <p className="mt-1 text-[11.5px] text-slate-500">* {T.ar ? 'على المسار الحرج في التوقع الحالي وليس في البرنامج المُبلغ.' : 'On the critical path in the current forecast but not in the reported programme.'}</p>}
        </Section>

        <Section n={5} title={t('Top risks')} pb>
          <table className="rtbl">
            <thead><tr><th>{t('Severity')}</th><th>{t('What happened')}</th><th>{t('Recommended action')}</th><th>{t('Owner')}</th><th>{t('Resolve by')}</th></tr></thead>
            <tbody>{warnings.slice(0, 8).map((w) => <tr key={w.id} className="keep"><td className={cx('font-semibold', w.severity === 'Critical' ? 'text-red-700' : w.severity === 'High' ? 'text-amber-700' : '')}>{T.sev(w.severity)}</td><td><b>{L(w.title)}</b><br />{L(w.whatHappened)}</td><td>{L(w.action)}</td><td>{party(w.owner)}</td><td>{w.resolveBy ? d(w.resolveBy) : t('Act now')}</td></tr>)}</tbody>
          </table>
        </Section>

        <Section n={6} title={t('Open constraints')}>
          <table className="rtbl">
            <thead><tr><th>{t('ID')}</th><th>{t('Description')}</th><th>{t('Status')}</th><th>{t('Due date')}</th><th>{t('Owner')}</th><th>{t('Affected activities')}</th></tr></thead>
            <tbody>{cons.map((c) => <tr key={c.ref} className="keep"><td dir="ltr">{c.ref}</td><td>{L(c.text)}</td><td>{e(c.status)}</td><td>{d(c.date)}</td><td>{party(c.owner)}</td><td dir="ltr">{c.activities.join(', ')}</td></tr>)}</tbody>
          </table>
        </Section>

        <Section n={7} title={t('Milestone impacts')}>
          <table className="rtbl keep">
            <thead><tr><th>{t('Milestone')}</th><th>{t('Baseline')}</th><th>{t('Current forecast')}</th><th>{t('Without intervention')}</th><th>{t('With recovery')}</th><th>{t('Total float')}</th></tr></thead>
            <tbody>{an.milestones.map((r) => <tr key={r.id}><td>{name(byId(r.id))}</td><td>{d(r.dates.baseline)}</td><td>{d(r.dates.forecast)} <span dir="ltr">({fmtSigned(r.variance.forecast)})</span></td><td>{d(r.dates.unmitigated)} <span dir="ltr">({fmtSigned(r.variance.unmitigated)})</span></td><td>{d(r.dates.recovery)} <span dir="ltr">({fmtSigned(r.variance.recovery)})</span></td><td>{r.float.forecast ?? '—'}</td></tr>)}</tbody>
          </table>
        </Section>

        <Section n={8} title={t('Recommended actions')}>
          <ol className="list-decimal space-y-1.5 ps-5">
            {applied.map((x) => <li key={x.action.id} className="keep"><b>{x.action.id}</b> {actionText(x.action, T.lang)} — {party(x.action.responsible)}, {d(x.action.targetDate)}. {t('Calculated benefit')}: {wd(x.standaloneGain ?? 0)} {t('alone')}, {wd(x.marginalGain ?? 0)} {t('in plan')}. ({t(x.action.status)})</li>)}
            {blockedActions.map((x) => <li key={x.action.id} className="keep"><b>{x.action.id}</b> {actionText(x.action, T.lang)} — {t('Not applied')}: {x.checks.filter((c) => !c.met).map((c) => L(c.label)).join('; ')}.</li>)}
            {warnings.filter((w) => w.severity === 'Critical').slice(0, 3).map((w) => <li key={w.id} className="keep">{L(w.action)} ({party(w.owner)})</li>)}
          </ol>
          <p className="mt-3 rounded border border-slate-300 p-2 keep"><b>{t('Decision required')}:</b> {an.finishIdx.recovery <= an.contractIdx
            ? (T.ar ? `اعتماد خطة التعافي (${applied.map((a) => a.action.id).join('، ')}) التي تعيد الإنجاز إلى ${d(an.finish.recovery)}، ضمن التاريخ التعاقدي.` : `Approve the recovery plan (${applied.map((a) => a.action.id).join(', ')}), which brings completion to ${d(an.finish.recovery)}, inside the contractual date.`)
            : (T.ar ? `الخطة الحالية لا تكفي: الإنجاز ${d(an.finish.recovery)} بعد التاريخ التعاقدي. يلزم إجراءات إضافية على المسار الحرج.` : `The current plan is not enough: completion ${d(an.finish.recovery)} is after the contractual date. Further action on the critical path is needed.`)}</p>
        </Section>

        <footer className="border-t border-slate-300 pt-2 text-[10.5px] text-slate-500">
          {t('Prepared from the current data and scenario. Dates are calculated by the scheduling engine.')} {T.imported
            ? (T.ar ? 'البرنامج مستورد من ملف Primavera P6 ‏(.xer) وأُعيد حسابه بمحرك المسار الحرج في هذا التطبيق؛ قيود التواريخ والموارد وخطوط الأساس في P6 لا تُقرأ.' : 'The schedule was imported from a Primavera P6 .xer file and recalculated by this application’s CPM engine; P6 date constraints, resources and baselines are not read.')
            : T.ar
            ? 'هذا التطبيق عرض مستقل مبني على بيانات افتراضية لمشروع سكك حديدية. لا يرتبط بشركة SYSTRA أو بأي مشغل سكك حديدية، ونتائجه توضيحية وليست توقعات معتمدة.'
            : 'This application is an independent demonstration built using fictional railway project data. It is not affiliated with SYSTRA or any railway operator, and its outputs are illustrative rather than validated forecasts.'}
        </footer>
      </article>
    </div>
  );
}

function Section({ n, title, children, pb }: { n: number; title: string; children: React.ReactNode; pb?: boolean }) {
  return (
    <section className={cx(pb && 'pb')}>
      <h2 className="mb-2 text-[14px] font-semibold text-navy-900"><span className="me-1.5 text-slate-400">{n}.</span>{title}</h2>
      {children}
    </section>
  );
}
