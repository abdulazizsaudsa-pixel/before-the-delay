'use client';

import { useMemo, useState } from 'react';
import { Info, Plus, Trash2 } from 'lucide-react';
import type { ReadinessCategory, ReadinessItem, ReadyStatus } from '@/types';
import { READINESS_CATEGORIES, REGISTER_CATEGORIES } from '@/types';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { ActLink, Card, CritTag, Errors, Modal, PageHeader, ReadyBadge, Ref, Stat } from '@/components/ui';
import { PARTIES } from '@/data/parties';
import { nextItemId } from '@/modules/editing/edits';
import { statusOf } from '@/modules/scheduling/cpm';
import type { Bi } from '@/i18n/text';
import { cx } from '@/utils/format';

const SHORT: Record<ReadinessCategory, { en: string; ar: string }> = {
  'Site handover': { en: 'Site', ar: 'الموقع' },
  'Approved drawings': { en: 'Drawings', ar: 'المخططات' },
  'Material availability': { en: 'Material', ar: 'المواد' },
  'Permits and access': { en: 'Permits', ar: 'التصاريح' },
  'Interface clearance': { en: 'Interfaces', ar: 'الواجهات' },
  'Resource availability': { en: 'Resources', ar: 'الموارد' },
  'Predecessor completion': { en: 'Predecessors', ar: 'السابقة' },
};

export default function ReadinessPage() {
  const an = useAnalysis();
  const { data, updateItem, deleteItem } = useApp();
  const T = useT();
  const { t, L, d, name, cat, party, lang } = T;
  const [onlyIssues, setOnlyIssues] = useState(true);
  const [adding, setAdding] = useState(false);
  const [fCat, setFCat] = useState<'all' | ReadinessCategory>('all');

  const look = useMemo(() => data.activities
    .filter((a) => an.readiness[a.id]?.inLookAhead)
    .map((a) => ({ a, r: an.readiness[a.id], s: statusOf(a, true) }))
    .sort((x, y) => x.r.plannedStartIdx - y.r.plannedStartIdx), [data.activities, an.readiness]);
  const rows = look.filter((x) => !onlyIssues || !x.r.readyToStart);
  const notStarted = look.filter((x) => x.s === 'Not Started');
  const ready = notStarted.filter((x) => x.r.readyToStart).length;
  const blocked = notStarted.filter((x) => x.r.blockers.length).length;
  const items = data.items.filter((i) => fCat === 'all' || i.category === fCat);

  // Which register items are late for an activity they affect (due after its planned start)
  const lateFor = (it: ReadinessItem) => it.activityIds.filter((id) => an.readiness[id]?.conditions.some((c) => c.ref === it.id && c.late));

  return (
    <div className="space-y-4">
      <PageHeader title={t('Readiness & Constraints')}
        subtitle={T.ar ? 'لكل نشاط مفتوح تُقيَّم سبع فئات جاهزية بحالة جاهز أو قيد المتابعة أو معطّل. السجل قابل للتعديل، وكل تغيير يعيد حساب البرنامج.' : 'Seven readiness categories are checked for every open activity as Ready, Pending or Blocked. The register is editable and every change recalculates the programme.'} />

      <div className="card flex gap-3 border-blue-200 bg-blue-50/50 px-4 py-3 text-[13px] text-slate-700">
        <Info size={18} className="mt-0.5 shrink-0 text-blue-600" />
        <p><span className="font-semibold text-slate-900">{t('Readiness is not progress.')}</span> {t('Progress says how much work is done. Readiness says whether the next work can actually start: access, drawings, material, permits, interfaces, crews and predecessors.')}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('Execution readiness')} value={`${an.metrics.eri.toFixed(0)}%`} tone={an.metrics.eri < 70 ? 'warn' : 'good'} sub={t('next 90 working days')} />
        <Stat label={T.ar ? 'أنشطة مقرر بدؤها' : 'Starts due in look-ahead'} value={notStarted.length} />
        <Stat label={t('Ready to start')} value={ready} tone="good" />
        <Stat label={t('Start blocked')} value={blocked} tone={blocked ? 'bad' : 'good'} />
      </div>

      <Card title={t('Upcoming starts and what stops them')} id="readiness-matrix"
        sub={T.ar ? 'الأنشطة المخطط تنفيذها خلال 90 يوم عمل، مرتبة حسب البدء المخطط في البرنامج المُبلغ.' : 'Work planned within the next 90 working days, ordered by planned start in the reported programme.'}
        right={<label className="flex items-center gap-2 text-[12.5px] text-slate-600"><input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />{t('Only blocked or pending')}</label>}
        pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl" data-testid="readiness-matrix">
            <thead>
              <tr>
                <th className="min-w-[200px]">{t('Activity')}</th>
                <th>{t('Planned start')}</th>
                <th>{t('Total float')}</th>
                {READINESS_CATEGORIES.map((c) => <th key={c} className="text-center" title={cat(c)}>{SHORT[c][lang]}</th>)}
                <th>{t('Score')}</th>
                <th className="min-w-[220px] max-w-[300px]">{t('Blocking')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ a, r, s }) => {
                const tf = an.forecast.byId[a.id].totalFloat;
                return (
                  <tr key={a.id}>
                    <td><ActLink id={a.id} /> <span className="ms-1 text-slate-900">{name(a)}</span>{s === 'In Progress' && <span className="ms-1 text-[11.5px] text-blue-700">({t('In Progress')})</span>}</td>
                    <td className="num whitespace-nowrap">{d(r.plannedStart)}</td>
                    <td className="num">{tf === null ? '—' : tf <= 0 ? <CritTag /> : tf}</td>
                    {r.categories.map((c) => <td key={c.category} className="text-center"><ReadyBadge s={c.status} compact /></td>)}
                    <td className={cx('num font-semibold', r.score < 50 ? 'text-red-700' : r.score < 100 ? 'text-amber-700' : 'text-green-700')}>{r.score}%</td>
                    <td className="max-w-[300px] text-[12px]">
                      {r.blockers.length ? <>{r.blockers.slice(0, 2).map((b) => <div key={b.ref} className="mb-0.5 line-clamp-2" title={L(b.label)}><Ref id={b.ref} /> <span className="text-slate-600">{L(b.label)}</span></div>)}{r.blockers.length > 2 && <div className="text-slate-500">{T.ar ? `+${r.blockers.length - 2} أخرى` : `+${r.blockers.length - 2} more`}</div>}</>
                        : r.conditions.filter((c) => c.status === 'Pending').slice(0, 2).map((b) => <div key={b.ref} className="mb-0.5 text-slate-500"><Ref id={b.ref} /> {cat(b.category)}</div>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2 text-[12px] text-slate-500">
          <span className="inline-flex items-center gap-1"><ReadyBadge s="Ready" compact />{t('Ready')}</span>
          <span className="inline-flex items-center gap-1"><ReadyBadge s="Pending" compact />{T.ar ? 'قيد المتابعة — يُتوقع معالجته قبل البدء المخطط' : 'Pending — expected to clear before the planned start'}</span>
          <span className="inline-flex items-center gap-1"><ReadyBadge s="Blocked" compact />{T.ar ? 'معطّل — لن يُعالج قبل البدء المخطط' : 'Blocked — will not clear before the planned start'}</span>
          <span className="inline-flex items-center gap-1"><ReadyBadge s="n/a" compact />{t('n/a')}</span>
          <span>{T.ar ? 'الدرجة: جاهز 1، قيد المتابعة 0.5، معطّل 0؛ متوسط الفئات المنطبقة.' : 'Score: Ready 1, Pending 0.5, Blocked 0; mean of applicable categories.'}</span>
        </div>
      </Card>

      <Card title={t('Constraint register')} id="register" sub={t('Open register items become start-no-earlier-than constraints at their due date. Marking an item Ready removes the constraint and recalculates.')}
        right={<div className="flex flex-wrap items-center gap-2">
          <select className="input" value={fCat} onChange={(e) => setFCat(e.target.value as typeof fCat)}>
            <option value="all">{t('All')}</option>
            {REGISTER_CATEGORIES.map((c) => <option key={c} value={c}>{cat(c)}</option>)}
          </select>
          <button className="btn btn-primary" onClick={() => setAdding(true)} data-testid="add-constraint"><Plus size={14} />{t('Add constraint')}</button>
        </div>} pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl" data-testid="register-table">
            <thead><tr><th>{t('ID')}</th><th>{t('Category')}</th><th className="min-w-[260px]">{t('Description')}</th><th>{t('Affected activities')}</th><th>{t('Status')}</th><th>{t('Responsible party')}</th><th>{t('Due date')}</th><th className="min-w-[200px]">{t('Comments')}</th><th /></tr></thead>
            <tbody>
              {items.map((it) => {
                const late = lateFor(it);
                return (
                  <tr key={it.id} data-testid={`ri-${it.id}`}>
                    <td className="mono whitespace-nowrap font-semibold" dir="ltr">{it.id}</td>
                    <td className="whitespace-nowrap">{cat(it.category)}</td>
                    <td>{lang === 'ar' ? it.descriptionAr || it.description : it.description}{late.length > 0 && <div className="mt-1 text-[11.5px] font-medium text-red-700">{t('Late for planned start')}: {late.join(', ')}</div>}</td>
                    <td className="whitespace-nowrap">{it.activityIds.map((id) => <div key={id}><ActLink id={id} /></div>)}</td>
                    <td>
                      <select className={cx('input-sm', it.status === 'Blocked' ? 'border-red-300 text-red-700' : it.status === 'Pending' ? 'border-amber-300 text-amber-800' : 'border-green-300 text-green-700')}
                        value={it.status} onChange={(e) => updateItem(it.id, { status: e.target.value as ReadyStatus })} data-testid={`status-${it.id}`}>
                        {(['Ready', 'Pending', 'Blocked'] as const).map((s) => <option key={s} value={s}>{t(s)}</option>)}
                      </select>
                    </td>
                    <td>
                      <select className="input-sm max-w-[180px]" value={it.owner} onChange={(e) => updateItem(it.id, { owner: e.target.value })}>
                        {Object.keys(PARTIES).map((k) => <option key={k} value={k}>{party(k)}</option>)}
                      </select>
                    </td>
                    <td><input type="date" className="input-sm" value={it.dueDate} onChange={(e) => e.target.value && updateItem(it.id, { dueDate: e.target.value })} data-testid={`due-${it.id}`} /></td>
                    <td><CommentCell value={it.comments} onSave={(v) => updateItem(it.id, { comments: v })} /></td>
                    <td><button className="text-slate-400 hover:text-red-700" onClick={() => window.confirm(`${t('Delete')} ${it.id}?`) && deleteItem(it.id)} aria-label={t('Delete')}><Trash2 size={14} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-2 text-[12px] text-slate-500">
          {t('Derived from')}: {cat('Material availability')} ← {t('procurement register')} · {cat('Interface clearance')} ← {t('interface register')} · {cat('Predecessor completion')} ← {t('schedule logic')} · {cat('Site handover')} ← {T.ar ? 'أنشطة التسليم في المنطق + بنود السجل' : 'handover activities in the logic + register items'}
        </p>
      </Card>
      {adding && <AddItem onClose={() => setAdding(false)} />}
    </div>
  );
}

function CommentCell({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return <textarea className="input-sm w-full min-w-[180px]" rows={2} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />;
}

function AddItem({ onClose }: { onClose: () => void }) {
  const { data, updateItem } = useApp();
  const { t, cat, party, ar } = useT();
  const [f, setF] = useState({ category: 'Site handover' as ReadinessCategory, description: '', activities: '', status: 'Pending' as ReadyStatus, owner: 'CIVIL', dueDate: '', comments: '' });
  const [errs, setErrs] = useState<Bi[]>([]);
  const save = () => {
    const ids = f.activities.split(/[,\s،]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
    const e: Bi[] = [];
    if (!f.description.trim()) e.push({ en: 'Enter a description.', ar: 'أدخل الوصف.' });
    if (!ids.length) e.push({ en: 'Enter at least one affected activity.', ar: 'أدخل نشاطاً متأثراً واحداً على الأقل.' });
    if (!f.dueDate) e.push({ en: 'Enter a due date.', ar: 'أدخل تاريخ الاستحقاق.' });
    if (e.length) return setErrs(e);
    const r = updateItem(nextItemId(data.items), { category: f.category, description: f.description, descriptionAr: f.description, activityIds: ids, status: f.status, owner: f.owner, dueDate: f.dueDate, comments: f.comments });
    setErrs(r);
    if (!r.length) onClose();
  };
  return (
    <Modal title={t('New constraint')} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn btn-primary" onClick={save} data-testid="save-constraint">{t('Save and recalculate')}</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">{t('Category')}</span><select className="input w-full" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ReadinessCategory })}>{REGISTER_CATEGORIES.map((c) => <option key={c} value={c}>{cat(c)}</option>)}</select></label>
        <label><span className="label">{t('Status')}</span><select className="input w-full" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as ReadyStatus })}>{(['Pending', 'Blocked', 'Ready'] as const).map((s) => <option key={s} value={s}>{t(s)}</option>)}</select></label>
        <label className="sm:col-span-2"><span className="label">{t('Description')}</span><input className="input w-full" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} data-testid="new-desc" /></label>
        <label><span className="label">{t('Affected activities')}</span><input className="input w-full" dir="ltr" placeholder="A6030, A7030" value={f.activities} onChange={(e) => setF({ ...f, activities: e.target.value })} data-testid="new-acts" /><span className="text-[11.5px] text-slate-500">{t('Comma-separated activity IDs')}</span></label>
        <label><span className="label">{t('Due date')}</span><input type="date" className="input w-full" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} data-testid="new-due" /></label>
        <label><span className="label">{t('Responsible party')}</span><select className="input w-full" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}>{Object.keys(PARTIES).map((k) => <option key={k} value={k}>{party(k)}</option>)}</select></label>
        <label><span className="label">{t('Comments')}</span><input className="input w-full" value={f.comments} onChange={(e) => setF({ ...f, comments: e.target.value })} /></label>
      </div>
      {ar && <p className="mt-2 text-[12px] text-slate-500">يُحفظ الوصف كما أُدخل في اللغتين.</p>}
      <Errors list={errs} />
    </Modal>
  );
}
