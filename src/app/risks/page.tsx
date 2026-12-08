'use client';

import { useMemo, useState } from 'react';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { ActLink, Card, PageHeader, Ref, SevBadge } from '@/components/ui';
import { RULES, type RuleId, type Severity } from '@/modules/risk/rules';
import { cx } from '@/utils/format';

export default function RisksPage() {
  const an = useAnalysis();
  const { warnings } = useApp();
  const T = useT();
  const { t, L, d, party } = T;
  const [sev, setSev] = useState<'all' | Severity>('all');
  const [rule, setRule] = useState<'all' | RuleId>('all');
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => warnings.filter((w) => (sev === 'all' || w.severity === sev) && (rule === 'all' || w.rule === rule)), [warnings, sev, rule]);
  const count = (s: Severity) => warnings.filter((w) => w.severity === s).length;

  return (
    <div className="space-y-4">
      <PageHeader title={t('Risk & Early Warning')}
        subtitle={T.ar ? `${warnings.length} إنذاراً مبكراً من ${Object.keys(RULES).length} قواعد ثابتة، مقيّمة على ${an.hasScenario ? 'السيناريو المحدد دون تدخل' : 'التوقع الحالي'}. كل إنذار يذكر ما حدث، والدليل، والمتأثر، وسبب أهميته، والإجراء، والمسؤول.` : `${warnings.length} early warnings from ${Object.keys(RULES).length} fixed rules, evaluated on ${an.hasScenario ? 'the selected scenario without intervention' : 'the current forecast'}. Each states what happened, the evidence, what is affected, why it matters, the action to consider and who owns it.`} />

      <div className="card flex flex-wrap items-end gap-3 px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'Critical', 'High', 'Medium', 'Low'] as const).map((s) => (
            <button key={s} onClick={() => setSev(s)} className={cx('rounded-md border px-2.5 py-1 text-[12.5px]', sev === s ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')} data-testid={`sev-${s}`}>
              {s === 'all' ? `${t('All')} (${warnings.length})` : `${T.sev(s)} (${count(s)})`}
            </button>
          ))}
        </div>
        <label><span className="label">{t('Rule')}</span>
          <select className="input" value={rule} onChange={(e) => setRule(e.target.value as typeof rule)}>
            <option value="all">{t('All')}</option>
            {(Object.keys(RULES) as RuleId[]).map((r) => <option key={r} value={r}>{r} — {L(RULES[r].title)}</option>)}
          </select>
        </label>
      </div>

      <div className="space-y-3" data-testid="warnings">
        {list.map((w) => {
          const expanded = open === w.id || list.length <= 3 || list.indexOf(w) < 3;
          return (
            <article key={w.id} className={cx('card border-s-4', w.severity === 'Critical' ? 'border-s-red-600' : w.severity === 'High' ? 'border-s-amber-500' : w.severity === 'Medium' ? 'border-s-yellow-400' : 'border-s-slate-300')} data-testid="warning">
              <button className="flex w-full flex-wrap items-start gap-3 px-4 py-3 text-start" onClick={() => setOpen(open === w.id ? null : w.id)}>
                <SevBadge s={w.severity} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900">{L(w.title)}</div>
                  <div className="mt-0.5 text-[12px] text-slate-500"><span className="mono" dir="ltr">{w.id}</span> · {w.rule} {L(RULES[w.rule].title)} · {t('Owner')}: {party(w.owner)}</div>
                </div>
                <div className="text-end text-[12px]">
                  <div className="text-slate-500">{t('Resolve by')}</div>
                  <div className={cx('font-semibold num', w.resolveBy ? 'text-slate-900' : 'text-red-700')}>{w.resolveBy ? d(w.resolveBy) : t('Act now')}</div>
                </div>
              </button>
              {expanded && (
                <div className="grid gap-x-6 gap-y-3 border-t border-line px-4 py-3 text-[13px] md:grid-cols-2">
                  <Field n={1} title={t('What happened')}>{L(w.whatHappened)}</Field>
                  <Field n={2} title={t('Evidence')}>
                    <ul className="list-disc space-y-0.5 ps-4 text-slate-700">{w.evidence.map((e, i) => <li key={i}>{L(e)}</li>)}</ul>
                  </Field>
                  <Field n={3} title={t('Affected')}>
                    <div className="flex flex-wrap gap-2">{w.affected.map((id) => <ActLink key={id} id={id} withName />)}</div>
                    {w.milestones.length > 0 && <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12.5px]"><span className="text-slate-500">{t('Milestones')}:</span>{w.milestones.map((m) => <ActLink key={m} id={m} />)}</div>}
                  </Field>
                  <Field n={4} title={t('Why it matters')}>{L(w.whyItMatters)}</Field>
                  <Field n={5} title={t('Recommended action')}>{L(w.action)}</Field>
                  <Field n={6} title={t('Owner')}>{party(w.owner)}
                    <div className="mt-1 text-[12px] text-slate-500">{t('Severity rule')}: {L(w.severityBasis)}</div>
                    <div className="text-[12px] text-slate-500">{t('Resolve by')}: {t('Latest date to act without moving completion (late start of the affected activity).')}</div>
                  </Field>
                  <div className="md:col-span-2 text-[12px] text-slate-500">{t('Sources')}: <span className="inline-flex flex-wrap gap-1.5">{[...new Set(w.sources)].map((s) => <Ref key={s} id={s} />)}</span></div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <Card title={t('How warnings are generated')} pad={false}>
        <table className="tbl">
          <thead><tr><th>{t('Rule')}</th><th>{t('Name')}</th><th>{T.ar ? 'الشرط' : 'Test'}</th></tr></thead>
          <tbody>{(Object.keys(RULES) as RuleId[]).map((r) => <tr key={r}><td className="mono">{r}</td><td className="whitespace-nowrap font-medium">{L(RULES[r].title)}</td><td>{L(RULES[r].test)}</td></tr>)}</tbody>
        </table>
        <p className="border-t border-line px-4 py-2 text-[12px] text-slate-500">{T.ar
          ? 'الخطورة: حرج = لا فائض والإنجاز بعد التاريخ التعاقدي؛ مرتفع = على المسار الحرج أو فائض ≤ 15 يوم عمل؛ متوسط = فائض حتى 40؛ منخفض = أكثر من 40. لا توجد درجات أو أوزان مخفية.'
          : 'Severity: Critical = no float and completion after the contractual date; High = on the critical path or float ≤ 15 wd; Medium = float up to 40 wd; Low = more than 40 wd. There are no hidden scores or weights.'}</p>
      </Card>
    </div>
  );
}

function Field({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-slate-500"><span className="grid h-4 w-4 place-items-center rounded-full bg-slate-200 text-[10px] text-slate-700">{n}</span>{title}</div>
      <div className="text-slate-800">{children}</div>
    </div>
  );
}
