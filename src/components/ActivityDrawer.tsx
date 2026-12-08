'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Network, Pencil, X } from 'lucide-react';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { downstream, edgesOf } from '@/modules/dependencies/graph';
import { statusOf } from '@/modules/scheduling/cpm';
import { ActLink, CritTag, DeltaWd, Errors, ReadyBadge, Ref, SevBadge, StatusPill } from './ui';
import type { Bi } from '@/i18n/text';
import { cx } from '@/utils/format';

export function ActivityDrawer() {
  const { selectedActivity: id, openActivity, data, warnings, updateActivity, setFocusNode } = useApp();
  const an = useAnalysis();
  const T = useT();
  const { t, L, d, name, disc, party, cat, wd } = T;
  const router = useRouter();
  const a = data.activities.find((x) => x.id === id);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ as: '', af: '', rep: '', phy: '', rd: '' });
  const [errors, setErrors] = useState<Bi[]>([]);

  useEffect(() => {
    setEditing(false); setErrors([]);
    if (a) setForm({ as: a.actualStart ?? '', af: a.actualFinish ?? '', rep: String(a.reportedPct), phy: String(a.physicalPct), rd: String(a.remainingDuration) });
  }, [id, a]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && openActivity(null);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [openActivity]);

  const edges = useMemo(() => edgesOf(data.activities), [data.activities]);
  if (!a || !id) return null;
  const st = statusOf(a, true);
  const rd = an.readiness[id];
  const ds = [...downstream(id, edges)];
  const ms = ds.filter((x) => data.activities.find((y) => y.id === x)?.keyMilestone);
  const succ = edges.filter((e) => e.from === id);
  const ws = warnings.filter((w) => w.activityId === id || w.affected.includes(id) || w.sources.includes(id));
  const adj = an.adjustments.forecast.filter((x) => x.activityId === id);
  const flags = an.flags.filter((x) => x.activityId === id);

  const rows: { k: string; label: string; s: typeof an.baseline }[] = [
    { k: 'baseline', label: t('Baseline'), s: an.baseline },
    { k: 'reported', label: t('Reported programme'), s: an.reported },
    { k: 'forecast', label: t('Current forecast'), s: an.forecast },
    ...(an.hasScenario ? [{ k: 'unmitigated', label: t('Scenario without intervention'), s: an.unmitigated }] : []),
    { k: 'recovery', label: t('Scenario with recovery'), s: an.recovery },
  ];
  const fin = (s: typeof an.baseline) => an.cal.finishDateOf(s.byId[id].ef, s.byId[id].es);

  const save = () => {
    const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
    const errs = updateActivity(id, {
      actualStart: form.as || null,
      actualFinish: form.af || null,
      reportedPct: num(form.rep),
      physicalPct: num(form.phy),
      remainingDuration: num(form.rd),
    });
    setErrors(errs);
    if (!errs.length) setEditing(false);
  };

  const trace = () => { setFocusNode(id); openActivity(null); router.push('/dependencies/'); };

  return (
    <div className="no-print fixed inset-0 z-50" data-testid="activity-drawer">
      <div className="absolute inset-0 bg-slate-900/30" onClick={() => openActivity(null)} />
      <aside className="absolute inset-y-0 end-0 flex w-full max-w-[600px] flex-col bg-white shadow-2xl fade-in">
        <header className="border-b border-line px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
                <span className="mono font-semibold text-slate-700" dir="ltr">{a.id}</span>
                <span dir="ltr">{a.wbs}</span>
                <StatusPill s={st} />
                {an.forecast.byId[id].critical && st !== 'Completed' && <CritTag />}
              </div>
              <h2 className="mt-1 text-[17px] font-semibold leading-snug text-slate-900">{name(a)}</h2>
              <div className="mt-1 text-[12.5px] text-slate-600">{disc(a.discipline)} · {t('Responsible')}: {party(a.responsible)}</div>
            </div>
            <button className="btn btn-ghost px-1.5" onClick={() => openActivity(null)} aria-label={t('Close')}><X size={18} /></button>
          </div>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-[13px]">
          {/* Dates */}
          <section>
            <table className="tbl">
              <thead><tr><th /><th>{t('Forecast start')}</th><th>{t('Forecast finish')}</th><th>{t('Total float')}</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.k}>
                    <td className="font-medium text-slate-600">{r.label}</td>
                    <td className="num">{d(an.cal.dateOf(r.s.byId[id].es))}</td>
                    <td className="num">{a.type === 'milestone' ? '—' : d(fin(r.s))}</td>
                    <td className="num">{r.s.byId[id].totalFloat === null ? '—' : wd(r.s.byId[id].totalFloat!)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[12px] text-slate-500">
              {t('Driver')}: {an.forecast.byId[id].driver.ref ? <Ref id={an.forecast.byId[id].driver.ref!} /> : an.forecast.byId[id].driver.kind}
              {' · '}{t('Variance')} {t('Current forecast')} / {t('Baseline')}: <DeltaWd n={an.forecast.byId[id].ef - an.baseline.byId[id].ef} />
            </p>
          </section>

          {/* Progress & edit */}
          <section className="rounded-md border border-line p-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">{t('Progress')}</h3>
              {!editing && <button className="btn" onClick={() => setEditing(true)} data-testid="edit-progress"><Pencil size={13} />{t('Edit progress')}</button>}
            </div>
            {!editing ? (
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
                <div><dt className="text-slate-500">{t('Actual start')}</dt><dd className="num">{d(a.actualStart)}</dd></div>
                <div><dt className="text-slate-500">{t('Actual finish')}</dt><dd className="num">{d(a.actualFinish)}</dd></div>
                <div><dt className="text-slate-500">{t('Original duration')}</dt><dd className="num">{wd(a.originalDuration)}</dd></div>
                <div><dt className="text-slate-500">{t('Reported progress')}</dt><dd className="num">{a.reportedPct}%</dd></div>
                <div><dt className="text-slate-500">{t('Verified progress')}</dt><dd className={cx('num', a.reportedPct - a.physicalPct >= 8 && 'font-semibold text-amber-700')}>{a.physicalPct}%</dd></div>
                <div><dt className="text-slate-500">{t('Remaining duration')}</dt><dd className="num">{wd(a.remainingDuration)}</dd></div>
              </dl>
            ) : (
              <div className="mt-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <label><span className="label">{t('Actual start')}</span><input type="date" className="input w-full" value={form.as} max={data.meta.dataDate} onChange={(e) => setForm({ ...form, as: e.target.value })} /></label>
                  <label><span className="label">{t('Actual finish')}</span><input type="date" className="input w-full" value={form.af} max={data.meta.dataDate} onChange={(e) => setForm({ ...form, af: e.target.value })} disabled={a.type === 'milestone'} /></label>
                  <label><span className="label">{t('Remaining duration')} ({t('wd')})</span><input type="number" min={0} className="input w-full" value={form.rd} onChange={(e) => setForm({ ...form, rd: e.target.value })} disabled={a.type === 'milestone'} data-testid="rd-input" /></label>
                  <label><span className="label">{t('Reported progress')} %</span><input type="number" min={0} max={100} className="input w-full" value={form.rep} onChange={(e) => setForm({ ...form, rep: e.target.value })} disabled={a.type === 'milestone'} /></label>
                  <label><span className="label">{t('Verified progress')} %</span><input type="number" min={0} max={100} className="input w-full" value={form.phy} onChange={(e) => setForm({ ...form, phy: e.target.value })} disabled={a.type === 'milestone'} /></label>
                </div>
                <p className="mt-2 text-[12px] text-slate-500">{t('The baseline (original durations and logic) cannot be edited. Progress edits recalculate the current forecast and every scenario.')}</p>
                <Errors list={errors} />
                <div className="mt-3 flex justify-end gap-2">
                  <button className="btn" onClick={() => { setEditing(false); setErrors([]); }}>{t('Cancel')}</button>
                  <button className="btn btn-primary" onClick={save} data-testid="save-progress">{t('Save and recalculate')}</button>
                </div>
              </div>
            )}
          </section>

          {/* Readiness */}
          {rd && (
            <section>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">{t('Readiness')} <span className="ms-1 text-slate-500 num">{rd.score}%</span></h3>
                <span className="text-[12px] text-slate-500">{t('Planned start')}: {d(rd.plannedStart)}</span>
              </div>
              <ul className="mt-2 divide-y divide-line rounded-md border border-line">
                {rd.categories.map((c) => (
                  <li key={c.category} className="px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800">{cat(c.category)}</span>
                      <ReadyBadge s={c.status} />
                    </div>
                    {c.conditions.filter((x) => x.status !== 'Ready').map((x) => (
                      <div key={x.ref} className="mt-1 text-[12px] text-slate-600">
                        <Ref id={x.ref} /> {L(x.label)} — {L(x.evidence)}
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Logic */}
          <section className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-1.5 font-semibold text-slate-900">{t('Predecessors')}</h3>
              <ul className="space-y-1">
                {a.predecessors.map((r) => (
                  <li key={r.pred} className="flex flex-wrap items-center gap-1.5"><ActLink id={r.pred} /><span className="mono text-slate-500" dir="ltr">{r.type}{r.lag ? (r.lag > 0 ? '+' : '') + r.lag : ''}</span><span className={cx('text-[11.5px]', r.nature === 'preferential' ? 'text-amber-700' : 'text-slate-400')}>{t(r.nature)}</span></li>
                ))}
                {!a.predecessors.length && <li className="text-slate-500">—</li>}
              </ul>
            </div>
            <div>
              <h3 className="mb-1.5 font-semibold text-slate-900">{t('Successors')}</h3>
              <ul className="space-y-1">
                {succ.map((e) => <li key={e.to} className="flex items-center gap-1.5"><ActLink id={e.to} /><span className="mono text-slate-500" dir="ltr">{e.rel.type}{e.rel.lag ? (e.rel.lag > 0 ? '+' : '') + e.rel.lag : ''}</span></li>)}
                {!succ.length && <li className="text-slate-500">—</li>}
              </ul>
            </div>
          </section>

          <section className="rounded-md bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-slate-900">{t('Downstream impact')}</h3>
                <p className="text-slate-600"><span className="num font-semibold">{ds.length}</span> {t('activities affected downstream')} · <span className="num font-semibold">{ms.length}</span> {t('milestones reached')}</p>
              </div>
              <button className="btn" onClick={trace} data-testid="trace-btn"><Network size={14} />{t('Trace downstream')}</button>
            </div>
            {ms.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{ms.map((m) => <ActLink key={m} id={m} withName />)}</div>}
          </section>

          {ws.length > 0 && (
            <section>
              <h3 className="mb-1.5 font-semibold text-slate-900">{t('Early warnings')}</h3>
              <ul className="space-y-1.5">
                {ws.slice(0, 6).map((w) => <li key={w.id} className="flex items-start gap-2"><SevBadge s={w.severity} /><span className="text-slate-700">{L(w.title)}</span></li>)}
              </ul>
            </section>
          )}

          {(adj.length > 0 || flags.length > 0) && (
            <section className="text-[12px] text-slate-600">
              <h3 className="mb-1 font-semibold text-slate-900">{T.ar ? 'ما أضافه المحرك إلى التوقع' : 'What the engine added to the forecast'}</h3>
              <ul className="space-y-0.5">
                {adj.map((x, i) => (
                  <li key={i} dir="auto">• {x.kind === 'physical' ? (T.ar ? `المدة المتبقية ${x.from} ← ${x.to} يوم عمل بناءً على الإنجاز المتحقق` : `Remaining ${x.from} → ${x.to} wd from verified progress`) : x.from !== undefined ? (T.ar ? `المدة ${x.from} ← ${x.to} يوم عمل (${x.ref})` : `Duration ${x.from} → ${x.to} wd (${x.ref})`) : x.date ? (T.ar ? `لا يبدأ قبل ${d(x.date)} (${x.ref})` : `Cannot start before ${d(x.date)} (${x.ref})`) : `${x.ref}`}</li>
                ))}
                {flags.map((x, i) => <li key={'f' + i}>• {T.ar ? `القيد ${x.ref} (${d(x.date)}) يؤثر في عمل جارٍ — يُعرض كتنبيه ولا يُطبّق` : `${x.ref} (${d(x.date)}) affects work already in progress — flagged, not applied`}</li>)}
              </ul>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
