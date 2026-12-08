'use client';

import { Fragment, useMemo, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import type { Activity, ActStatus, Discipline } from '@/types';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { ActLink, Card, CritTag, Errors, PageHeader, Segmented, StatusPill } from '@/components/ui';
import { Gantt } from '@/components/Gantt';
import { statusOf } from '@/modules/scheduling/cpm';
import type { Bi } from '@/i18n/text';
import { cx } from '@/utils/format';

type Crit = 'all' | 'critical' | 'near' | 'non';
type Which = 'forecast' | 'unmitigated' | 'recovery';

export default function SchedulePage() {
  const an = useAnalysis();
  const { data, updateActivity } = useApp();
  const T = useT();
  const { t, d, name, disc, party, wd } = T;
  const [view, setView] = useState<'table' | 'gantt'>('table');
  const [which, setWhich] = useState<Which>('forecast');
  const [fDisc, setDisc] = useState<'all' | Discipline>('all');
  const [fStatus, setStatus] = useState<'all' | ActStatus>('all');
  const [fCrit, setCrit] = useState<Crit>('all');
  const [q, setQ] = useState('');
  const [zoom, setZoom] = useState(2);
  const [edit, setEdit] = useState<string | null>(null);
  const sched = an[which];
  const near = data.meta.nearCriticalThreshold;

  const disciplines = useMemo(() => [...new Set(data.activities.map((a) => a.discipline))], [data.activities]);
  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return data.activities.filter((a) => {
      const s = sched.byId[a.id];
      const st = statusOf(a, true);
      if (fDisc !== 'all' && a.discipline !== fDisc) return false;
      if (fStatus !== 'all' && st !== fStatus) return false;
      if (fCrit === 'critical' && !(s.critical && st !== 'Completed')) return false;
      if (fCrit === 'near' && !(s.totalFloat !== null && s.totalFloat > data.meta.criticalTolerance && s.totalFloat <= near)) return false;
      if (fCrit === 'non' && (s.critical || st === 'Completed')) return false;
      if (qq && !`${a.id} ${a.name} ${a.nameAr} ${a.wbs}`.toLowerCase().includes(qq)) return false;
      return true;
    });
  }, [data, sched, fDisc, fStatus, fCrit, q, near]);
  const filtered = fDisc !== 'all' || fStatus !== 'all' || fCrit !== 'all' || q;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Project Schedule')}
        subtitle={T.ar ? 'البرنامج الزمني الكامل بطريقة المسار الحرج. حدّث التقدم أو المدة المتبقية أو التواريخ الفعلية لأي نشاط، وسيُعاد حساب الشبكة والسيناريوهات فوراً.' : 'The full CPM programme. Update progress, remaining duration or actual dates on any activity and the network and every scenario are recalculated.'}
        actions={<Segmented value={view} onChange={setView} options={[{ value: 'table', label: t('Table') }, { value: 'gantt', label: t('Gantt') }]} />}
      />

      <div className="card flex flex-wrap items-end gap-3 px-4 py-3" data-testid="filters">
        <label><span className="label">{t('Discipline')}</span>
          <select className="input" value={fDisc} onChange={(e) => setDisc(e.target.value as typeof fDisc)} data-testid="f-disc">
            <option value="all">{t('All')}</option>
            {disciplines.map((x) => <option key={x} value={x}>{disc(x)}</option>)}
          </select>
        </label>
        <label><span className="label">{t('Status')}</span>
          <select className="input" value={fStatus} onChange={(e) => setStatus(e.target.value as typeof fStatus)} data-testid="f-status">
            <option value="all">{t('All')}</option>
            {(['Not Started', 'In Progress', 'Completed'] as const).map((x) => <option key={x} value={x}>{t(x)}</option>)}
          </select>
        </label>
        <label><span className="label">{t('Criticality')}</span>
          <select className="input" value={fCrit} onChange={(e) => setCrit(e.target.value as Crit)} data-testid="f-crit">
            <option value="all">{t('All')}</option>
            <option value="critical">{t('Critical')}</option>
            <option value="near">{t('Near-critical')} (≤ {near} {t('wd')})</option>
            <option value="non">{t('Non-critical')}</option>
          </select>
        </label>
        <label><span className="label">{t('Schedule shown')}</span>
          <select className="input" value={which} onChange={(e) => setWhich(e.target.value as Which)}>
            <option value="forecast">{t('Current forecast')}</option>
            <option value="unmitigated">{t('Scenario without intervention')}</option>
            <option value="recovery">{t('Scenario with recovery')}</option>
          </select>
        </label>
        <label className="min-w-[180px] flex-1"><span className="label">{t('Search')}</span>
          <input className="input w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T.ar ? 'الرمز أو الاسم' : 'ID or name'} />
        </label>
        {view === 'gantt' && <label><span className="label">{t('Zoom')}</span><input type="range" min={0.8} max={4} step={0.2} value={zoom} onChange={(e) => setZoom(+e.target.value)} /></label>}
        {filtered && <button className="btn btn-ghost" onClick={() => { setDisc('all'); setStatus('all'); setCrit('all'); setQ(''); }}>{t('Clear filters')}</button>}
        <span className="ms-auto text-[12.5px] text-slate-500" data-testid="row-count"><span className="num font-semibold text-slate-800">{rows.length}</span> {t('activities shown')}</span>
      </div>

      {view === 'gantt' ? (
        <Card pad><Gantt an={an} acts={rows} sched={sched} zoom={zoom} /></Card>
      ) : (
        <Card pad={false}>
          <div className="max-h-[70vh] overflow-auto">
            <table className="tbl" data-testid="schedule-table">
              <thead>
                <tr>
                  <th />
                  <th>{t('ID')}</th><th>{t('WBS')}</th><th className="min-w-[230px]">{t('Name')}</th><th>{t('Discipline')}</th>
                  <th>{t('Planned start')}</th><th>{t('Planned finish')}</th><th>{t('Actual start')}</th><th>{t('Actual finish')}</th>
                  <th>{t('Forecast finish')}</th>
                  <th title={t('Original duration')}>{t('OD')}</th><th title={t('Remaining duration')}>{t('RD')}</th>
                  <th>{t('Progress')}</th><th>{t('Predecessors')}</th><th>{t('Total float')}</th><th>{t('Critical')}</th><th>{t('Responsible')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const s = sched.byId[a.id];
                  const b = an.baseline.byId[a.id];
                  const st = statusOf(a, true);
                  const ms = a.type === 'milestone';
                  return (
                    <Fragment key={a.id}>
                      <tr className={cx(edit === a.id && 'bg-blue-50/60')}>
                        <td>
                          <button className="text-slate-400 hover:text-blue-700" onClick={() => setEdit(edit === a.id ? null : a.id)} aria-label={t('Edit progress')} data-testid={`edit-${a.id}`}><Pencil size={14} /></button>
                        </td>
                        <td><ActLink id={a.id} /></td>
                        <td className="mono whitespace-nowrap text-slate-500" dir="ltr">{a.wbs}</td>
                        <td><div className="text-slate-900">{name(a)}</div><StatusPill s={st} /></td>
                        <td className="whitespace-nowrap">{disc(a.discipline)}</td>
                        <td className="num whitespace-nowrap">{d(an.cal.dateOf(b.es))}</td>
                        <td className="num whitespace-nowrap">{ms ? '—' : d(an.cal.finishDateOf(b.ef, b.es))}</td>
                        <td className="num whitespace-nowrap">{d(a.actualStart)}</td>
                        <td className="num whitespace-nowrap">{d(a.actualFinish)}</td>
                        <td className={cx('num whitespace-nowrap', s.ef > b.ef && st !== 'Completed' && 'text-red-700')}>{ms ? d(an.cal.dateOf(s.es)) : d(an.cal.finishDateOf(s.ef, s.es))}</td>
                        <td className="num">{a.originalDuration}</td>
                        <td className="num">{st === 'Completed' ? 0 : s.duration}{st === 'In Progress' && s.duration !== a.remainingDuration && <span className="ms-1 text-[11px] text-amber-700" title={T.ar ? 'المدة المستخدمة في التوقع بعد احتساب الإنجاز المتحقق' : 'Duration used in the forecast after verified progress'}>({a.remainingDuration})</span>}</td>
                        <td className="whitespace-nowrap num">{ms ? '—' : <>{a.reportedPct}% <span className={cx('text-[11.5px]', a.reportedPct - a.physicalPct >= 8 ? 'font-semibold text-amber-700' : 'text-slate-500')}>/ {a.physicalPct}%</span></>}</td>
                        <td className="whitespace-nowrap text-[12px]" dir="ltr">{a.predecessors.map((r) => `${r.pred} ${r.type}${r.lag ? (r.lag > 0 ? '+' : '') + r.lag : ''}`).join(', ') || '—'}</td>
                        <td className={cx('num', s.totalFloat !== null && s.totalFloat <= 0 ? 'font-semibold text-red-700' : s.totalFloat !== null && s.totalFloat <= near ? 'text-amber-700' : '')}>{s.totalFloat === null ? '—' : s.totalFloat}</td>
                        <td>{s.critical && st !== 'Completed' ? <CritTag /> : ''}</td>
                        <td className="whitespace-nowrap text-[12px]">{party(a.responsible)}</td>
                      </tr>
                      {edit === a.id && <EditRow a={a} onClose={() => setEdit(null)} save={updateActivity} dataDate={data.meta.dataDate} />}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-4 py-2 text-[12px] text-slate-500">
            {T.ar ? `المدد بأيام العمل. التقدم: المُبلغ / المتحقق. الفائض الكلي = الانتهاء المتأخر − الانتهاء المبكر. ${wd(near)} أو أقل = قريب من الحرج.` : `Durations in working days. Progress: reported / verified. Total float = late finish − early finish; ${wd(near)} or less is near-critical.`}
          </p>
        </Card>
      )}
    </div>
  );
}

function EditRow({ a, onClose, save, dataDate }: { a: Activity; onClose: () => void; save: (id: string, p: Parameters<ReturnType<typeof useApp>['updateActivity']>[1]) => Bi[]; dataDate: string }) {
  const { t, ar } = useT();
  const [f, setF] = useState({ as: a.actualStart ?? '', af: a.actualFinish ?? '', rep: String(a.reportedPct), phy: String(a.physicalPct), rd: String(a.remainingDuration) });
  const [errs, setErrs] = useState<Bi[]>([]);
  const ms = a.type === 'milestone';
  const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
  const go = () => {
    const e = save(a.id, { actualStart: f.as || null, actualFinish: f.af || null, reportedPct: num(f.rep), physicalPct: num(f.phy), remainingDuration: num(f.rd) });
    setErrs(e);
    if (!e.length) onClose();
  };
  return (
    <tr className="bg-blue-50/60">
      <td colSpan={17} className="!py-3">
        <div className="flex flex-wrap items-end gap-3" data-testid="edit-row">
          <label><span className="label">{t('Actual start')}</span><input type="date" className="input-sm" max={dataDate} value={f.as} onChange={(e) => setF({ ...f, as: e.target.value })} /></label>
          {!ms && <label><span className="label">{t('Actual finish')}</span><input type="date" className="input-sm" max={dataDate} value={f.af} onChange={(e) => setF({ ...f, af: e.target.value })} /></label>}
          {!ms && <label><span className="label">{t('Reported')} %</span><input type="number" min={0} max={100} className="input-sm w-20" value={f.rep} onChange={(e) => setF({ ...f, rep: e.target.value })} /></label>}
          {!ms && <label><span className="label">{t('Verified')} %</span><input type="number" min={0} max={100} className="input-sm w-20" value={f.phy} onChange={(e) => setF({ ...f, phy: e.target.value })} /></label>}
          {!ms && <label><span className="label">{t('RD')} ({t('wd')})</span><input type="number" min={0} className="input-sm w-20" value={f.rd} onChange={(e) => setF({ ...f, rd: e.target.value })} data-testid="row-rd" /></label>}
          <button className="btn btn-primary" onClick={go} data-testid="row-save"><Check size={14} />{t('Save and recalculate')}</button>
          <button className="btn" onClick={onClose}><X size={14} />{t('Cancel')}</button>
        </div>
        {!ms && (() => {
          const rd = num(f.rd), phy = num(f.phy);
          const physRem = Number.isFinite(phy) ? Math.ceil(a.originalDuration * (1 - phy / 100)) : NaN;
          if (!f.as || f.af || !Number.isFinite(rd) || !(physRem > rd)) return null;
          return <p className="mt-2 text-[12px] text-amber-800" data-testid="rd-hint">{ar
            ? `التوقع الحالي يستخدم ${physRem} يوم عمل متبقية مستنتجة من التقدم المتحقق (${phy}%)، وهي أكبر من المدة المتبقية المُبلغة. تؤثر المدة المُبلغة على البرنامج المُبلغ فقط ما لم تتجاوز ${physRem}.`
            : `The current forecast uses ${physRem} wd remaining, derived from verified progress (${phy}%), which is more than the statused remaining duration. The statused value only changes the reported programme unless it exceeds ${physRem}.`}</p>;
        })()}
        <Errors list={errs} />
      </td>
    </tr>
  );
}
