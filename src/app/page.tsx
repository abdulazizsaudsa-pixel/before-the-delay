'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { AlertTriangle, ArrowRight, Flag, Gauge, Layers, Link2, ShieldAlert, Target } from 'lucide-react';
import { useAnalysis, useApp } from '@/state/AppState';
import { Card, LinkedText, PageHeader, SeverityBadge, Stat, StatusPill } from '@/components/ui';
import { DisciplineChart, MilestoneTimeline, ProgressReadiness, SCurveChart } from '@/components/charts';
import { buildReport, disciplineBreakdown, scheduleHealth } from '@/modules/reporting/report';
import { cx, fmtDate, signed } from '@/utils/format';
import { SERIES } from '@/utils/colors';

export default function ExecutivePage() {
  const an = useAnalysis();
  const { risks } = useApp();
  const m = an.metrics;
  const disc = useMemo(() => disciplineBreakdown(an), [an]);
  const report = useMemo(() => buildReport(an, risks), [an, risks]);
  const acts = an.data.activities;

  const openConstraints =
    an.data.procurement.filter((p) => p.acceptance !== 'Accepted').length +
    an.data.interfaces.filter((i) => i.status !== 'Agreed' && i.status !== 'Closed').length +
    an.data.constraints.filter((c) => c.status !== 'Resolved').length;
  const critical = acts.filter((a) => !a.actualFinish && an.unmitigated.byId[a.id].critical);
  const critIfs = an.data.interfaces.filter((i) => i.status !== 'Agreed' && i.status !== 'Closed' && i.affectedActivities.some((id) => (an.unmitigated.byId[id].totalFloat ?? 1e9) <= an.data.meta.nearCriticalThreshold));
  const upcoming = an.milestones.filter((r) => an.cal.indexOnOrAfter(r.unmitigated) >= an.D).slice(0, 3);
  const repH = scheduleHealth(an, 'reported');
  const scH = scheduleHealth(an, 'unmitigated');
  const hidden = an.unmitigated.projectFinish - an.reported.projectFinish;
  const tone = (h: string) => (h === 'Red' ? 'bad' : h === 'Amber' ? 'warn' : 'good') as 'bad' | 'warn' | 'good';

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="01 · Executive Intelligence"
        title="Is the project ready to deliver what it reports?"
        subtitle={<>Status at data date {fmtDate(an.data.meta.dataDate)}. Every figure below is calculated live from the schedule network, the progress records and the constraint registers — reported progress, verified progress and execution readiness are measured separately.</>}
        actions={<Link className="btn btn-primary" href="/risks/">Open risk detector <ArrowRight size={13} /></Link>}
      />

      <div id="kpi-row" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Planned progress" value={`${m.planned.toFixed(1)}%`} sub="Baseline value earned by data date" icon={<Target size={14} />} />
        <Stat label="Reported progress" value={`${m.reported.toFixed(1)}%`} sub={`${signed(+(m.reported - m.planned).toFixed(1), 'pts')} vs planned`} icon={<Gauge size={14} />} />
        <Stat label="Physical progress" value={`${m.physical.toFixed(1)}%`} sub={`${m.progressGap.toFixed(1)} pts below reported`} icon={<Layers size={14} />} />
        <Stat label="Execution Readiness Index" value={`${m.eri.toFixed(0)}%`} tone={m.eri < 70 ? 'bad' : m.eri < 85 ? 'warn' : 'good'} sub={`${Object.values(an.readiness).filter((r) => r.inLookAhead).length} work fronts in ${an.data.meta.lookAheadDays}-wd look-ahead`} icon={<ShieldAlert size={14} />} />
        <Stat label="Schedule risk status" value={scH.health} tone={tone(scH.health)} sub={`Reported programme: ${repH.health}`} icon={<AlertTriangle size={14} />} />
        <Stat label="Open constraints" value={openConstraints} sub="Procurement, interface & site registers" icon={<Link2 size={14} />} />
        <Stat label="Critical activities" value={critical.length} sub={`Open activities with TF ≤ ${an.data.meta.criticalTolerance} wd (scenario)`} />
        <Stat label="Critical interfaces" value={critIfs.length} sub={critIfs.map((i) => i.id).join(', ') || 'None near-critical'} />
        <Stat label="Hidden slippage" value={`${hidden} wd`} tone={hidden > 0 ? 'warn' : 'good'} sub="Constraint-aware vs reported completion" />
        <Stat label="Next key milestone" value={<span className="text-[17px]">{upcoming[0] ? fmtDate(upcoming[0].unmitigated) : '—'}</span>} sub={upcoming[0]?.name} icon={<Flag size={14} />} />
      </div>

      {/* Two versions of the truth */}
      <div id="readiness-gap" className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-2" eyebrow="B · The central question" title="Reported progress vs execution readiness">
          <ProgressReadiness an={an} />
        </Card>
        <Card className="xl:col-span-3" eyebrow="Two versions of the truth" title="When will the project actually finish?">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { l: 'Baseline', d: an.finish.baseline, c: SERIES.baseline, s: 'Approved programme' },
              { l: 'Reported programme', d: an.finish.reported, c: SERIES.reported, s: `${signed(an.reported.projectFinish - an.baseline.projectFinish)} · logic + statused durations` },
              { l: 'Constraint-aware forecast', d: an.finish.unmitigated, c: SERIES.unmitigated, s: `${signed(an.unmitigated.projectFinish - an.baseline.projectFinish)} · verified progress + constraints` },
            ].map((x) => (
              <div key={x.l} className="rounded-lg border border-line bg-ink-850 p-3">
                <div className="flex items-center gap-1.5 text-[11.5px] text-slate-400"><span className="h-2 w-2 rounded-full" style={{ background: x.c }} />{x.l}</div>
                <div className="num mt-1 text-[19px] font-semibold text-white">{fmtDate(x.d)}</div>
                <div className="mt-0.5 text-[11.5px] text-slate-500">{x.s}</div>
              </div>
            ))}
          </div>
          <div className={cx('mt-3 rounded-lg border px-3.5 py-3 text-[13px] leading-relaxed', an.unmitigated.projectFinish > an.contractIdx ? 'border-rose-500/30 bg-rose-500/5 text-rose-100' : 'border-amber-500/30 bg-amber-500/5 text-amber-100')}>
            The reported programme finishes <b>{an.contractIdx - an.reported.projectFinish >= 0 ? `${an.contractIdx - an.reported.projectFinish} wd inside` : `${an.reported.projectFinish - an.contractIdx} wd beyond`}</b> the contractual date ({fmtDate(an.data.meta.contractCompletion)}).
            Once verified progress and {an.forecastAdjustments.filter((a) => a.kind !== 'Physical-progress remaining').length} register constraints are linked into the network, completion is{' '}
            <b>{an.unmitigated.projectFinish > an.contractIdx ? `${an.unmitigated.projectFinish - an.contractIdx} wd beyond` : `${an.contractIdx - an.unmitigated.projectFinish} wd inside`}</b> contract.
            The driving chain changes from <span className="num">{an.reported.criticalPath[0]}</span> to <LinkedText text={an.unmitigated.criticalPath.slice(0, 3).join(' → ')} />.
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3" eyebrow="A · Weighted progress" title="Planned vs actual progress (S-curve)">
          <SCurveChart an={an} which="unmitigated" />
        </Card>
        <Card className="xl:col-span-2" eyebrow="E · Emerging" title="Top 5 emerging schedule risks" right={<Link href="/risks/" className="text-[12px] text-cyan-300 hover:underline">All {risks.length} →</Link>}>
          <ol className="space-y-2.5">
            {risks.slice(0, 5).map((r) => (
              <li key={r.id} className="rounded-lg border border-line/70 bg-ink-850 px-3 py-2.5">
                <div className="flex items-center gap-2"><SeverityBadge s={r.severity} /><span className="num text-[11px] text-slate-500">{r.id}</span><span className="text-[11px] text-slate-500">· resolve by {fmtDate(r.requiredResolution)}</span></div>
                <div className="mt-1 text-[12.5px] leading-snug text-slate-200"><LinkedText text={r.description} /></div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card eyebrow="C · Key milestones" title="Project milestone timeline — baseline, reported, forecast and recovery">
        <MilestoneTimeline an={an} showRecovery={an.measures.some((x) => x.applied)} />
      </Card>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3" eyebrow="D · Disciplines" title="Discipline performance breakdown">
          <DisciplineChart rows={disc} />
          <div className="mt-3 overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Discipline</th><th className="text-right">Planned</th><th className="text-right">Reported</th><th className="text-right">Physical</th><th className="text-right">SPI*</th><th className="text-right">Readiness</th><th className="text-right">Critical</th></tr></thead>
              <tbody>
                {disc.map((d) => (
                  <tr key={d.discipline}>
                    <td>{d.discipline}</td>
                    <td className="num text-right">{d.planned.toFixed(0)}%</td>
                    <td className="num text-right">{d.reported.toFixed(0)}%</td>
                    <td className="num text-right">{d.physical.toFixed(0)}%</td>
                    <td className={cx('num text-right', d.spi !== null && d.spi < 0.9 && 'text-amber-200')}>{d.spi?.toFixed(2) ?? '—'}</td>
                    <td className={cx('num text-right', d.readiness !== null && d.readiness < 60 && 'text-rose-300')}>{d.readiness === null ? '—' : `${d.readiness.toFixed(0)}%`}</td>
                    <td className="num text-right">{d.criticalActivities}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1.5 text-[11px] text-slate-500">*SPI proxy = physical ÷ planned progress. Readiness “—” = no work fronts in the look-ahead window.</p>
          </div>
        </Card>
        <Card className="xl:col-span-2" eyebrow="F · Decisions" title="Management attention required">
          <ul className="space-y-2.5">
            {report.decisions.slice(0, 6).map((d, i) => (
              <li key={i} className="flex gap-2.5 text-[12.5px] leading-snug text-slate-300">
                <span className="num mt-0.5 h-5 w-5 shrink-0 rounded-md bg-cyan-500/10 text-center text-[11px] leading-5 text-cyan-300">{i + 1}</span>
                <span><LinkedText text={d} /></span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <StatusPill tone={tone(repH.health)}>Reported: {repH.health}</StatusPill>
            <StatusPill tone={tone(scH.health)}>Forecast: {scH.health}</StatusPill>
          </div>
          <p className="mt-2 text-[11.5px] text-slate-500">{scH.reason}.</p>
        </Card>
      </div>
    </div>
  );
}
