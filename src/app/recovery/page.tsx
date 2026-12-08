'use client';

import { useState } from 'react';
import { CheckCircle2, Pencil, Plus, Trash2, XCircle, AlertTriangle } from 'lucide-react';
import type { ActionKind, ActionStatus, RecoveryAction } from '@/types';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { ActLink, Card, DeltaWd, Errors, Modal, PageHeader, Ref, Stat } from '@/components/ui';
import { CATEGORY_AR } from '@/modules/recovery/catalog';
import { isResourceDriven } from '@/modules/simulation/engine';
import { statusOf } from '@/modules/scheduling/cpm';
import { PARTIES } from '@/data/parties';
import { actionText, type Bi } from '@/i18n/text';
import { cx } from '@/utils/format';

const STATUSES: ActionStatus[] = ['Proposed', 'Approved', 'In progress', 'Completed', 'Rejected'];
const KIND_LABEL: Record<ActionKind, string> = { 'clear-constraint': 'Clear a constraint', 'add-resources': 'Add resources', 'technical-measure': 'Technical option' };

export default function RecoveryPage() {
  const an = useAnalysis();
  const { saveAction, deleteAction, newActionId, data } = useApp();
  const T = useT();
  const { t, L, d, party, wd } = T;
  const [form, setForm] = useState<RecoveryAction | null>(null);
  const um = an.finishIdx.unmitigated, rc = an.finishIdx.recovery;

  const addFromLibrary = (id: string) => {
    const m = an.measures.find((x) => x.measure.id === id)!.measure;
    saveAction({ id: newActionId(), kind: 'technical-measure', relatedRef: m.id, description: m.title.en, descriptionAr: m.title.ar, responsible: m.owner, targetDate: an.cal.dateOf(an.D + 20), expectedBenefit: 0, status: 'Proposed' });
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t('Recovery Planning')}
        subtitle={T.ar ? 'خطة إجراءات التعافي: لكل إجراء مسؤول وتاريخ مستهدف وقيد مرتبط. تُحسب الفائدة الفعلية بإعادة تشغيل الشبكة، وتُقارن بتقدير صاحب الإجراء.' : 'The recovery action plan: each action has an owner, a target date and a related constraint. Its real benefit is calculated by re-running the network and compared with the owner’s estimate.'}
        actions={<button className="btn btn-primary" onClick={() => setForm({ id: newActionId(), kind: 'clear-constraint', description: '', responsible: 'PMC', targetDate: an.cal.dateOf(an.D + 10), expectedBenefit: 0, status: 'Proposed' })} data-testid="new-action"><Plus size={14} />{t('New action')}</button>} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('Scenario without intervention')} value={<span className="text-[18px]">{d(an.finish.unmitigated)}</span>} tone={um > an.contractIdx ? 'bad' : 'neutral'} sub={<><DeltaWd n={um - an.contractIdx} /> {t('vs contract')}</>} />
        <Stat label={t('Scenario with recovery')} value={<span className="text-[18px]" data-testid="recovery-finish">{d(an.finish.recovery)}</span>} tone={rc > an.contractIdx ? 'bad' : 'good'} sub={<><DeltaWd n={rc - an.contractIdx} /> {t('vs contract')}</>} />
        <Stat label={t('Recovered')} value={wd(um - rc)} tone={um - rc > 0 ? 'good' : 'neutral'} />
        <Stat label={t('Applied')} value={`${an.actions.filter((a) => a.applied).length} / ${an.actions.length}`} sub={T.ar ? 'إجراءات مطبقة في السيناريو' : 'actions applied in the scenario'} />
      </div>

      <Card title={t('Recovery action plan')} sub={t('Calculated benefit is the working days the completion date moves when the action is added on its own to the scenario without intervention. "In plan" is what is lost if the action is removed from the whole plan.')} pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl" data-testid="actions-table">
            <thead><tr><th>{t('ID')}</th><th className="min-w-[240px]">{t('Action')}</th><th>{t('Related constraint')}</th><th>{t('Responsible')}</th><th>{t('Target date')}</th><th>{t('Status')}</th><th>{t('Expected benefit')}</th><th>{t('Calculated benefit')}</th><th>{t('Benefit check')}</th><th /></tr></thead>
            <tbody>
              {an.actions.map((x) => {
                const a = x.action;
                const calc = x.standaloneGain;
                const over = x.feasible && calc !== null && a.expectedBenefit > Math.max(calc, x.marginalGain ?? 0);
                return (
                  <tr key={a.id} className={cx(a.status === 'Rejected' && 'opacity-50')} data-testid={`action-${a.id}`}>
                    <td className="mono font-semibold" dir="ltr">{a.id}</td>
                    <td><div className="text-slate-900">{actionText(a, T.lang)}</div><div className="text-[11.5px] text-slate-500">{t(KIND_LABEL[a.kind])}{a.kind === 'add-resources' && a.activityId ? ` · +${a.extraCrewPct}% ` : ''}{a.kind === 'add-resources' && a.activityId && <ActLink id={a.activityId} />}</div></td>
                    <td>{a.relatedRef ? <Ref id={a.relatedRef} /> : '—'}</td>
                    <td className="text-[12px]">{party(a.responsible)}</td>
                    <td className="num whitespace-nowrap">{d(a.targetDate)}</td>
                    <td>
                      <select className="input-sm" value={a.status} onChange={(e) => saveAction({ ...a, status: e.target.value as ActionStatus })} data-testid={`astatus-${a.id}`}>
                        {STATUSES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                      </select>
                    </td>
                    <td className="num">{wd(a.expectedBenefit)}</td>
                    <td className="whitespace-nowrap">
                      {x.feasible ? <span className="num"><span className="font-semibold">{wd(calc ?? 0)}</span> <span className="text-[11.5px] text-slate-500">{t('alone')}</span>{x.applied && <><br /><span className="font-semibold">{wd(x.marginalGain ?? 0)}</span> <span className="text-[11.5px] text-slate-500">{t('in plan')}</span></>}</span>
                        : <span className="text-[12px] text-slate-500">—</span>}
                    </td>
                    <td className="text-[12px]">
                      {!x.feasible ? (
                        <div className="flex items-start gap-1 text-red-700"><XCircle size={14} className="mt-0.5 shrink-0" /><span>{t('Not applied')}: {x.checks.filter((c) => !c.met).map((c) => `${L(c.label)} (${L(c.evidence)})`).join('; ')}</span></div>
                      ) : over ? (
                        <div className="flex items-start gap-1 text-amber-700"><AlertTriangle size={14} className="mt-0.5 shrink-0" /><span>{t('Estimate higher than calculated')}{calc === 0 ? (T.ar ? ' — البند ليس على المسار الحاكم' : ' — not on the driving path') : ''}</span></div>
                      ) : x.applied ? (
                        <span className="inline-flex items-center gap-1 text-green-700"><CheckCircle2 size={14} />{t('Applied')}</span>
                      ) : <span className="text-slate-500">{t('Rejected')}</span>}
                    </td>
                    <td className="whitespace-nowrap">
                      <button className="text-slate-400 hover:text-blue-700" onClick={() => setForm(a)} aria-label={t('Edit')}><Pencil size={14} /></button>
                      <button className="ms-2 text-slate-400 hover:text-red-700" onClick={() => window.confirm(t('Delete this action?')) && deleteAction(a.id)} aria-label={t('Delete')}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                );
              })}
              {!an.actions.length && <tr><td colSpan={10} className="text-slate-500">{T.ar ? 'لا توجد إجراءات. أضف إجراءً أو اختر خياراً من المكتبة أدناه.' : 'No actions yet. Add one, or pick an option from the library below.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={t('Library of technical options')} sub={t('Each option is checked against the data. Its gain is calculated by re-running the network with the option added to the scenario without intervention.')}>
        <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3" data-testid="library">
          {an.measures.map((m) => (
            <div key={m.measure.id} className={cx('rounded-md border p-3 text-[13px]', m.feasible ? 'border-line' : 'border-dashed border-slate-300 bg-slate-50/60')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11.5px] text-slate-500"><span className="mono" dir="ltr">{m.measure.id}</span> · {T.ar ? CATEGORY_AR[m.measure.category] : m.measure.category}</div>
                  <div className="font-semibold text-slate-900">{L(m.measure.title)}</div>
                </div>
                <div className="text-end">
                  {m.feasible ? <div className="num text-[15px] font-semibold text-green-700" dir="ltr">−{m.standaloneGain} {t('wd')}</div> : <span className="chip bg-slate-100 text-slate-600 ring-slate-200">{t('Not feasible')}</span>}
                  <div className="text-[11px] text-slate-500">{t('Standalone gain')}</div>
                </div>
              </div>
              <p className="mt-1.5 text-slate-700">{L(m.measure.intervention)}</p>
              <div className="mt-2 text-[12px]">
                <div className="font-medium text-slate-600">{t('Prerequisites')}</div>
                <ul className="mt-0.5 space-y-0.5">
                  {m.prereqs.map((p, i) => <li key={i} className="flex items-start gap-1">{p.met ? <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-green-600" /> : <XCircle size={13} className="mt-0.5 shrink-0 text-red-600" />}<span>{L(p.label)} <span className="text-slate-500">— {L(p.evidence)}</span></span></li>)}
                </ul>
                <div className="mt-1.5 text-slate-500">{t('Introduced risks')}: {m.measure.introducedRisks.map((r) => L(r)).join(T.ar ? '؛ ' : '; ')}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">{m.measure.affectedActivities.map((id) => <ActLink key={id} id={id} />)}</div>
              </div>
              <div className="mt-2.5 flex justify-end">
                {m.inPlan ? <span className="chip bg-blue-50 text-blue-800 ring-blue-200">{t('In plan')}</span>
                  : <button className="btn" disabled={!m.feasible} onClick={() => addFromLibrary(m.measure.id)} data-testid={`lib-add-${m.measure.id}`}><Plus size={13} />{t('Add to action plan')}</button>}
              </div>
            </div>
          ))}
        </div>
      </Card>
      {form && <ActionForm initial={form} onClose={() => setForm(null)} />}
      <p className="text-[12px] text-slate-500">{T.ar ? `عدد الأنشطة في المشروع: ${data.activities.length}. الفائدة لا تُحسب إلا للإجراءات الممكنة.` : `Benefits are only calculated for feasible actions. ${data.activities.length} activities in the network.`}</p>
    </div>
  );
}

function ActionForm({ initial, onClose }: { initial: RecoveryAction; onClose: () => void }) {
  const an = useAnalysis();
  const { data, saveAction } = useApp();
  const T = useT();
  const { t, L, name, party, cat } = T;
  const [f, setF] = useState<RecoveryAction>(initial);
  const [errs, setErrs] = useState<Bi[]>([]);
  const refs = [
    ...data.items.filter((i) => i.status !== 'Ready').map((i) => ({ id: i.id, label: `${cat(i.category)} — ${T.ar ? i.descriptionAr : i.description}` })),
    ...data.procurement.filter((p) => p.acceptance !== 'Accepted').map((p) => ({ id: p.id, label: T.ar ? p.packageAr : p.package })),
    ...data.interfaces.filter((i) => i.status !== 'Agreed' && i.status !== 'Closed').map((i) => ({ id: i.id, label: T.ar ? i.descriptionAr : i.description })),
  ];
  const resActs = data.activities.filter((a) => isResourceDriven(a) && statusOf(a, true) !== 'Completed');
  const save = () => {
    const e: Bi[] = [];
    if (!f.description.trim()) e.push({ en: 'Enter a description.', ar: 'أدخل الوصف.' });
    if (!f.targetDate) e.push({ en: 'Enter a target date.', ar: 'أدخل التاريخ المستهدف.' });
    if (f.kind !== 'add-resources' && !f.relatedRef) e.push({ en: 'Select the related constraint or option.', ar: 'اختر القيد أو الخيار المرتبط.' });
    if (f.kind === 'add-resources' && !f.activityId) e.push({ en: 'Select an activity.', ar: 'اختر نشاطاً.' });
    if (!Number.isFinite(f.expectedBenefit) || f.expectedBenefit < 0) e.push({ en: 'Expected benefit must be ≥ 0.', ar: 'يجب أن تكون الفائدة المتوقعة ≥ 0.' });
    setErrs(e);
    if (e.length) return;
    saveAction(f);
    onClose();
  };
  return (
    <Modal title={`${f.id} — ${t('Action')}`} onClose={onClose} wide footer={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn btn-primary" onClick={save} data-testid="save-action">{t('Save and recalculate')}</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">{t('Type')}</span>
          <select className="input w-full" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ActionKind, relatedRef: undefined, activityId: undefined })} data-testid="action-kind">
            {(Object.keys(KIND_LABEL) as ActionKind[]).map((k) => <option key={k} value={k}>{t(KIND_LABEL[k])}</option>)}
          </select>
        </label>
        {f.kind === 'clear-constraint' && (
          <label><span className="label">{t('Related constraint')}</span>
            <select className="input w-full" value={f.relatedRef ?? ''} onChange={(e) => setF({ ...f, relatedRef: e.target.value })} data-testid="action-ref">
              <option value="">—</option>{refs.map((r) => <option key={r.id} value={r.id}>{r.id} — {r.label.slice(0, 70)}</option>)}
            </select>
          </label>
        )}
        {f.kind === 'technical-measure' && (
          <label><span className="label">{t('Recovery option')}</span>
            <select className="input w-full" value={f.relatedRef ?? ''} onChange={(e) => setF({ ...f, relatedRef: e.target.value })}>
              <option value="">—</option>{an.measures.map((m) => <option key={m.measure.id} value={m.measure.id}>{m.measure.id} — {L(m.measure.title)}{m.feasible ? '' : ` (${t('Not feasible')})`}</option>)}
            </select>
          </label>
        )}
        {f.kind === 'add-resources' && (
          <div className="flex gap-2">
            <label className="flex-1"><span className="label">{t('Activity')}</span>
              <select className="input w-full" value={f.activityId ?? ''} onChange={(e) => setF({ ...f, activityId: e.target.value })}>
                <option value="">—</option>{resActs.map((a) => <option key={a.id} value={a.id}>{a.id} — {name(a)}</option>)}
              </select>
            </label>
            <label className="w-24"><span className="label">{t('Extra crew')} %</span><input type="number" min={1} max={100} className="input w-full" value={f.extraCrewPct ?? 50} onChange={(e) => setF({ ...f, extraCrewPct: +e.target.value })} /></label>
          </div>
        )}
        <label className="sm:col-span-2"><span className="label">{t('Description')}</span><input className="input w-full" value={actionText(f, T.lang)} onChange={(e) => setF({ ...f, description: e.target.value, descriptionAr: undefined })} data-testid="action-desc" /></label>
        <label><span className="label">{t('Responsible')}</span><select className="input w-full" value={f.responsible} onChange={(e) => setF({ ...f, responsible: e.target.value })}>{Object.keys(PARTIES).map((k) => <option key={k} value={k}>{party(k)}</option>)}</select></label>
        <label><span className="label">{t('Target date')}</span><input type="date" className="input w-full" value={f.targetDate} onChange={(e) => setF({ ...f, targetDate: e.target.value })} data-testid="action-date" /></label>
        <label><span className="label">{t('Expected benefit')} ({t('wd')})</span><input type="number" min={0} className="input w-full" value={f.expectedBenefit} onChange={(e) => setF({ ...f, expectedBenefit: +e.target.value })} /></label>
        <label><span className="label">{t('Status')}</span><select className="input w-full" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as ActionStatus })}>{STATUSES.map((s) => <option key={s} value={s}>{t(s)}</option>)}</select></label>
      </div>
      <p className="mt-3 text-[12px] text-slate-500">{T.ar
        ? 'معالجة قيد: يُعتبر القيد مُعالجاً في التاريخ المستهدف. إضافة موارد: تُقصَّر المدة المتبقية بعد وصول الفريق (بحد أقصى 30%). خيار فني: يُطبَّق فقط إذا تحققت متطلباته.'
        : 'Clear a constraint: the constraint is treated as cleared on the target date. Add resources: remaining work after the crew arrives is shortened (at most 30%). Technical option: applied only if its prerequisites are met.'}</p>
      <Errors list={errs} />
    </Modal>
  );
}
