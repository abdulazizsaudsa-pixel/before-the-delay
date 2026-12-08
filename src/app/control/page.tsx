'use client';

import { useAnalysis, useApp } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { ActLink, Card, DeltaWd, PageHeader } from '@/components/ui';
import { PARTIES } from '@/data/parties';
import type { InterfaceStatus, ProcAcceptance, SubmittalStatus } from '@/types';
import { cx } from '@/utils/format';

const SUBMITTAL: SubmittalStatus[] = ['Approved', 'Approved with comments', 'Under review', 'Not submitted'];
const ACCEPT: ProcAcceptance[] = ['Not Delivered', 'Pending Acceptance', 'Accepted', 'Rejected'];
const IFS: InterfaceStatus[] = ['Open', 'In Review', 'Agreed', 'Closed'];

export default function ControlPage() {
  const an = useAnalysis();
  const { data, updateProcurement, updateInterface } = useApp();
  const T = useT();
  const { t, d, e, party, name } = T;
  const { cal, reported, D } = an;

  return (
    <div className="space-y-4">
      <PageHeader title={t('Procurement & Interfaces')}
        subtitle={T.ar ? 'المشتريات والواجهات مرتبطة بالأنشطة التي تحتاجها. عدّل التواريخ المتوقعة أو الحالات وسيُعاد حساب البرنامج.' : 'Packages and interfaces are linked to the activities that need them. Change a forecast date or a status and the programme is recalculated.'} />

      <Card title={t('Procurement')} pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl" data-testid="procurement-table">
            <thead><tr>
              <th>{t('ID')}</th><th className="min-w-[200px]">{t('Package')}</th><th>{t('Approval status')}</th><th>{t('Linked activities')}</th>
              <th>{t('Required on site')}</th><th>{t('Forecast delivery')}</th><th>{t('Acceptance')}</th><th>{t('Acceptance days remaining')}</th><th>{t('Usable from')}</th><th>{t('Margin')}</th>
              <th>{t('Responsible party')}</th><th className="min-w-[220px]">{t('Open issues')}</th>
            </tr></thead>
            <tbody>
              {data.procurement.map((p) => {
                const install = p.installActivities.filter((id) => !data.activities.find((a) => a.id === id)?.actualStart);
                const ros = install.length ? Math.min(...install.map((id) => reported.byId[id].es)) : null;
                const base = p.actualDelivery ? Math.max(D, cal.indexOnOrAfter(p.actualDelivery)) : cal.indexOnOrAfter(p.forecastDelivery);
                const usable = p.acceptance === 'Accepted' ? null : base + p.acceptanceDaysRemaining + p.stagingDays;
                const margin = ros !== null && usable !== null ? ros - usable : null;
                return (
                  <tr key={p.id} data-testid={`prc-${p.id}`}>
                    <td className="mono font-semibold whitespace-nowrap" dir="ltr">{p.id}</td>
                    <td><div className="font-medium text-slate-900">{T.ar ? p.packageAr : p.package}</div><div className="text-[11.5px] text-slate-500">{T.ar ? p.descriptionAr : p.description}</div></td>
                    <td><select className="input-sm" value={p.approvalStatus} onChange={(ev) => updateProcurement(p.id, { approvalStatus: ev.target.value as SubmittalStatus })}>{SUBMITTAL.map((s) => <option key={s} value={s}>{e(s)}</option>)}</select></td>
                    <td className="whitespace-nowrap">{p.installActivities.map((id) => <div key={id}><ActLink id={id} /></div>)}</td>
                    <td className="num whitespace-nowrap">{ros !== null ? d(cal.dateOf(ros)) : '—'}</td>
                    <td>{p.actualDelivery ? <span className="num whitespace-nowrap">{d(p.actualDelivery)} <span className="text-[11px] text-slate-500">({t('Actual')})</span></span>
                      : <input type="date" className="input-sm" value={p.forecastDelivery} onChange={(ev) => ev.target.value && updateProcurement(p.id, { forecastDelivery: ev.target.value })} data-testid={`fd-${p.id}`} />}</td>
                    <td><select className="input-sm" value={p.acceptance} onChange={(ev) => updateProcurement(p.id, { acceptance: ev.target.value as ProcAcceptance })}>{ACCEPT.map((s) => <option key={s} value={s} disabled={s !== 'Not Delivered' && !p.actualDelivery}>{e(s)}</option>)}</select>
                      <div className="mt-0.5 text-[11px] text-slate-500">{e(p.inspection)}</div></td>
                    <td><input type="number" min={0} className="input-sm w-16" value={p.acceptanceDaysRemaining} disabled={p.acceptance === 'Accepted'} onChange={(ev) => updateProcurement(p.id, { acceptanceDaysRemaining: Math.max(0, Math.round(+ev.target.value)) })} /></td>
                    <td className="num whitespace-nowrap">{usable !== null ? d(cal.dateOf(usable)) : <span className="text-green-700">{e('Accepted')}</span>}</td>
                    <td>{margin === null ? '—' : <span className={cx('num font-semibold', margin < 0 ? 'text-red-700' : 'text-green-700')}>{margin < 0 ? <DeltaWd n={-margin} /> : `${margin} ${t('wd')}`}</span>}</td>
                    <td><select className="input-sm max-w-[170px]" value={p.owner} onChange={(ev) => updateProcurement(p.id, { owner: ev.target.value })}>{Object.keys(PARTIES).map((k) => <option key={k} value={k}>{party(k)}</option>)}</select></td>
                    <td className="text-[12px] text-slate-700">{T.ar ? p.notesAr : p.notes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-2 text-[12px] text-slate-500">{T.ar
          ? 'مطلوب في الموقع = أول بدء مخطط لنشاط التركيب في البرنامج المُبلغ. قابل للاستخدام = التسليم + أيام القبول المتبقية + التجهيز. الهامش السالب يعني أن المعدات تصل بعد حاجة التركيب.'
          : 'Required on site = first planned installation start in the reported programme. Usable from = delivery + remaining acceptance days + staging. A negative margin means the equipment arrives after installation needs it.'}</p>
      </Card>

      <Card title={t('Interfaces')} pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl" data-testid="interface-table">
            <thead><tr>
              <th>{t('ID')}</th><th className="min-w-[240px]">{t('Description')}</th><th>{t('Providing party')} → {t('Receiving party')}</th><th>{t('Status')}</th>
              <th>{t('Required by')}</th><th>{t('Forecast agreement')}</th><th>{t('Margin')}</th><th>{t('Linked activities')}</th><th>{t('Blocks start')}</th><th>{t('Responsible party')}</th><th className="min-w-[200px]">{t('Open issues')}</th>
            </tr></thead>
            <tbody>
              {data.interfaces.map((i) => {
                const closed = i.status === 'Agreed' || i.status === 'Closed';
                const margin = cal.indexOnOrAfter(i.requiredBy) - cal.indexOnOrAfter(i.forecastResolution);
                return (
                  <tr key={i.id} data-testid={`if-${i.id}`}>
                    <td className="mono font-semibold" dir="ltr">{i.id}</td>
                    <td><div className="text-slate-900">{T.ar ? i.descriptionAr : i.description}</div><div className="text-[11.5px] text-slate-500">{T.ar ? i.requiredInformationAr : i.requiredInformation}</div></td>
                    <td className="text-[12px]">{party(i.providingParty)} → {party(i.receivingParty)}</td>
                    <td><select className={cx('input-sm', closed ? 'text-green-700' : 'text-amber-800')} value={i.status} onChange={(ev) => updateInterface(i.id, { status: ev.target.value as InterfaceStatus })} data-testid={`ifs-${i.id}`}>{IFS.map((s) => <option key={s} value={s}>{e(s)}</option>)}</select></td>
                    <td className="num whitespace-nowrap">{d(i.requiredBy)}</td>
                    <td><input type="date" className="input-sm" value={i.forecastResolution} onChange={(ev) => ev.target.value && updateInterface(i.id, { forecastResolution: ev.target.value })} /></td>
                    <td>{closed ? '—' : <span className={cx('num font-semibold', margin < 0 ? 'text-red-700' : 'text-green-700')}>{margin < 0 ? <DeltaWd n={-margin} /> : `${margin} ${t('wd')}`}</span>}</td>
                    <td className="whitespace-nowrap">{i.affectedActivities.map((id) => <div key={id} title={name(data.activities.find((a) => a.id === id))}><ActLink id={id} /></div>)}</td>
                    <td>{i.blocksStart ? t('Yes') : t('No')}</td>
                    <td><select className="input-sm max-w-[170px]" value={i.owner} onChange={(ev) => updateInterface(i.id, { owner: ev.target.value })}>{Object.keys(PARTIES).map((k) => <option key={k} value={k}>{party(k)}</option>)}</select></td>
                    <td className="text-[12px] text-slate-700">{T.ar ? i.notesAr : i.notes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
