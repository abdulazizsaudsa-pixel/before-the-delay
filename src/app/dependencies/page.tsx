'use client';

import { memo, useEffect, useMemo, useState } from 'react';
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Edge as FlowEdge, type Node as FlowNode, type NodeProps,
} from '@xyflow/react';
import { useApp, useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { ActLink, Card, CritTag, DeltaWd, PageHeader, ReadyBadge, Ref, Segmented } from '@/components/ui';
import { downstream, edgesOf, layeredLayout, upstream } from '@/modules/dependencies/graph';
import { statusOf } from '@/modules/scheduling/cpm';
import { C } from '@/utils/colors';
import { cx } from '@/utils/format';

type Which = 'forecast' | 'unmitigated' | 'recovery';
type NodeData = { id: string; label: string; tf: number | null; crit: boolean; done: boolean; blocked: boolean; ms: boolean; role: 'sel' | 'up' | 'down' | 'none' | 'dim'; rtl: boolean };

const ActNode = memo(function ActNode({ data }: NodeProps<FlowNode<NodeData>>) {
  const d = data;
  const ring = d.role === 'sel' ? 'ring-2 ring-blue-600' : d.role === 'down' ? 'ring-2 ring-[#f47230]' : d.role === 'up' ? 'ring-2 ring-blue-300' : '';
  return (
    <div className={cx('w-[168px] rounded-md border bg-white px-2 py-1.5 text-[11px] shadow-sm', d.crit && !d.done ? 'border-red-500' : 'border-slate-300', d.done && 'bg-slate-50 text-slate-400', ring, d.role === 'dim' && 'opacity-30')} dir={d.rtl ? 'rtl' : 'ltr'}>
      <Handle type="target" position={d.rtl ? Position.Right : Position.Left} className="!h-1.5 !w-1.5 !border-0 !bg-slate-400" />
      <div className="flex items-center justify-between gap-1">
        <span className={cx('font-mono font-semibold', d.done ? 'text-slate-400' : 'text-blue-800')} dir="ltr">{d.ms ? '◆ ' : ''}{d.id}</span>
        <span className="flex items-center gap-1">
          {d.blocked && <span className="h-2 w-2 rounded-full bg-amber-500" title="blocked prerequisite" />}
          {d.tf !== null && <span className={cx('rounded px-1 font-medium tabular-nums', d.crit ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600')}>{d.tf}</span>}
        </span>
      </div>
      <div className="mt-0.5 line-clamp-2 leading-snug text-slate-700">{d.label}</div>
      <Handle type="source" position={d.rtl ? Position.Left : Position.Right} className="!h-1.5 !w-1.5 !border-0 !bg-slate-400" />
    </div>
  );
});
const nodeTypes = { act: ActNode };

export default function DependenciesPage() {
  return <ReactFlowProvider><Inner /></ReactFlowProvider>;
}

function Inner() {
  const an = useAnalysis();
  const { data, focusNode, setFocusNode, openActivity } = useApp();
  const T = useT();
  const { t, L, d, name, ar, cat } = T;
  const [which, setWhich] = useState<Which>('forecast');
  const [mode, setMode] = useState<'all' | 'trace'>('all');
  const [sel, setSel] = useState<string | null>(focusNode ?? null);
  const flow = useReactFlow();
  const sched = an[which];
  const acts = data.activities;

  const edges = useMemo(() => edgesOf(acts), [acts]);
  const layout = useMemo(() => layeredLayout(acts, edges, an.baseline.order), [acts, edges, an.baseline.order]);
  const up = useMemo(() => (sel ? upstream(sel, edges) : new Set<string>()), [sel, edges]);
  const down = useMemo(() => (sel ? downstream(sel, edges) : new Set<string>()), [sel, edges]);
  const maxRank = Math.max(...Object.values(layout.rank));

  useEffect(() => {
    if (focusNode) { setSel(focusNode); setMode('trace'); setFocusNode(null); }
  }, [focusNode, setFocusNode]);

  const visible = (id: string) => mode === 'all' || !sel || id === sel || up.has(id) || down.has(id);
  const role = (id: string): NodeData['role'] => (!sel ? 'none' : id === sel ? 'sel' : down.has(id) ? 'down' : up.has(id) ? 'up' : 'dim');

  const nodes: FlowNode<NodeData>[] = useMemo(() => acts.filter((a) => visible(a.id)).map((a) => {
    const s = sched.byId[a.id];
    const r = an.readiness[a.id];
    return {
      id: a.id, type: 'act', draggable: false,
      position: { x: (ar ? maxRank - layout.rank[a.id] : layout.rank[a.id]) * 220, y: layout.row[a.id] * 74 },
      data: { id: a.id, label: name(a), tf: s.totalFloat, crit: s.critical, done: statusOf(a, true) === 'Completed', blocked: !!r?.blockers.length, ms: a.type === 'milestone', role: role(a.id), rtl: ar },
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [acts, sched, an.readiness, layout, ar, sel, mode, up, down, maxRank, T.lang]);

  const flowEdges: FlowEdge[] = useMemo(() => edges.filter((e) => visible(e.from) && visible(e.to)).map((e) => {
    const drivingCrit = sched.byId[e.to].critical && sched.byId[e.from].critical && sched.byId[e.to].driver.ref === e.from;
    const inTrace = sel && ((down.has(e.to) && (e.from === sel || down.has(e.from))) || (up.has(e.from) && (e.to === sel || up.has(e.to))));
    const isDown = sel && down.has(e.to) && (e.from === sel || down.has(e.from));
    const color = isDown ? C.um : inTrace ? '#93c5fd' : drivingCrit ? C.crit : '#cbd5e1';
    return {
      id: `${e.from}-${e.to}-${e.rel.type}${e.rel.lag}`, source: e.from, target: e.to, type: 'smoothstep',
      style: { stroke: color, strokeWidth: drivingCrit || inTrace ? 2 : 1, opacity: sel && !inTrace ? 0.25 : 1, strokeDasharray: e.rel.nature === 'preferential' ? '5 4' : undefined },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      label: e.rel.type !== 'FS' || e.rel.lag ? `${e.rel.type}${e.rel.lag ? (e.rel.lag > 0 ? '+' : '') + e.rel.lag : ''}` : undefined,
      labelStyle: { fontSize: 10, fill: '#475569' },
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [edges, sched, sel, mode, up, down]);

  // Fit to the selection (or to the work around the data date on first load)
  useEffect(() => {
    const h = setTimeout(() => {
      if (sel) flow.fitView({ nodes: [{ id: sel }, ...[...down].slice(0, 25).map((id) => ({ id }))], padding: 0.15, duration: 300, maxZoom: 1.1 });
      else {
        // Open with a readable zoom on the near-term critical work rather than the whole network
        const near = acts.filter((a) => !a.actualFinish && sched.byId[a.id]?.critical).sort((x, y) => sched.byId[x.id].es - sched.byId[y.id].es).slice(0, 6);
        flow.fitView({ nodes: (near.length ? near : acts.filter((a) => !a.actualFinish).slice(0, 6)).map((a) => ({ id: a.id })), padding: 0.2, duration: 0, minZoom: 0.6, maxZoom: 1 });
      }
    }, 50);
    return () => clearTimeout(h);
  }, [sel, mode, which, ar, flow, down, acts, sched]);

  const selAct = acts.find((a) => a.id === sel);
  const preds = sel ? edges.filter((e) => e.to === sel) : [];
  const succs = sel ? edges.filter((e) => e.from === sel) : [];
  const msIds = [...down].filter((id) => acts.find((a) => a.id === id)?.keyMilestone);
  const driving: string[] = [];
  if (sel) {
    let cur = sel;
    for (let i = 0; i < 30; i++) {
      const next = edges.filter((e) => e.from === cur && sched.byId[e.to].driver.ref === cur).map((e) => e.to)
        .sort((x, y) => (sched.byId[x].totalFloat ?? 1e9) - (sched.byId[y].totalFloat ?? 1e9))[0];
      if (!next) break;
      driving.push(next);
      cur = next;
    }
  }
  const rd = sel ? an.readiness[sel] : undefined;

  return (
    <div className="space-y-4">
      <PageHeader title={t('Dependency Intelligence')}
        subtitle={T.ar ? 'شبكة الأنشطة مبنية من العلاقات الفعلية في البرنامج. اختر نشاطاً لعرض سوابقه ولواحقه والأثر اللاحق حتى المعالم.' : 'The activity network, built from the actual relationships in the programme. Select an activity to see its predecessors, successors and downstream impact up to the milestones.'} />
      <div className="card flex flex-wrap items-end gap-3 px-4 py-3">
        <label><span className="label">{t('Activity')}</span>
          <select className="input max-w-[320px]" value={sel ?? ''} onChange={(e) => setSel(e.target.value || null)} data-testid="dep-select">
            <option value="">—</option>
            {acts.map((a) => <option key={a.id} value={a.id}>{a.id} — {name(a)}</option>)}
          </select>
        </label>
        <label><span className="label">{t('Schedule shown')}</span>
          <select className="input" value={which} onChange={(e) => setWhich(e.target.value as Which)}>
            <option value="forecast">{t('Current forecast')}</option>
            <option value="unmitigated">{t('Scenario without intervention')}</option>
            <option value="recovery">{t('Scenario with recovery')}</option>
          </select>
        </label>
        <div><span className="label">{t('Show')}</span><Segmented value={mode} onChange={setMode} options={[{ value: 'all', label: t('Whole network') }, { value: 'trace', label: t('Trace selection') }]} /></div>
        <div className="ms-auto flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate-600">
          <span className="inline-flex items-center gap-1"><span className="h-0.5 w-5 bg-red-600" />{t('Critical path')}</span>
          <span className="inline-flex items-center gap-1"><span className="h-0.5 w-5" style={{ background: C.um }} />{t('Downstream')}</span>
          <span className="inline-flex items-center gap-1"><span className="h-0.5 w-5 bg-blue-300" />{t('Upstream')}</span>
          <span className="inline-flex items-center gap-1"><svg width="20" height="4"><line x1="0" x2="20" y1="2" y2="2" stroke="#94a3b8" strokeDasharray="4 3" strokeWidth="2" /></svg>{t('preferential')}</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" />{t('Has blocked prerequisite')}</span>
          <span className="inline-flex items-center gap-1"><span className="rounded bg-slate-100 px-1 text-[10.5px]">12</span>{t('Total float')}</span>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="card h-[68vh] min-h-[460px] overflow-hidden" data-testid="network" dir="ltr">
          <ReactFlow nodes={nodes} edges={flowEdges} nodeTypes={nodeTypes} onNodeClick={(_, n) => setSel(n.id)} onPaneClick={() => mode === 'all' && setSel(null)}
            minZoom={0.15} maxZoom={1.6} nodesConnectable={false} elementsSelectable>
            <Background color="#e5e9f0" gap={22} />
            <Controls showInteractive={false} position={ar ? 'bottom-right' : 'bottom-left'} />
          </ReactFlow>
        </div>

        <Card title={selAct ? <span><span className="mono" dir="ltr">{selAct.id}</span> {name(selAct)}</span> : t('Network')} className="max-h-[68vh] overflow-y-auto">
          {!selAct ? <p className="text-[13px] text-slate-500">{t('Select an activity to trace its logic.')}</p> : (
            <div className="space-y-4 text-[13px]" data-testid="dep-panel">
              <div className="flex flex-wrap items-center gap-2">
                {sched.byId[selAct.id].critical && statusOf(selAct, true) !== 'Completed' && <CritTag />}
                <span className="text-slate-600">{t('Total float')}: <span className="num font-medium text-slate-900">{sched.byId[selAct.id].totalFloat ?? '—'}</span></span>
                <button className="btn ms-auto" onClick={() => openActivity(selAct.id)}>{t('Open activity')}</button>
              </div>
              <div className="rounded-md bg-orange-50 p-3">
                <div className="font-semibold text-slate-900">{t('Downstream impact')}</div>
                <p className="text-slate-700"><span className="num font-semibold">{down.size}</span> {t('activities affected downstream')} · <span className="num font-semibold">{msIds.length}</span> {t('milestones reached')}</p>
                <ul className="mt-2 space-y-1">
                  {msIds.map((id) => {
                    const row = an.milestones.find((m) => m.id === id);
                    const s = sched.byId[id];
                    return (
                      <li key={id} className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
                        <ActLink id={id} /> <span className="text-slate-700">{name(acts.find((a) => a.id === id))}</span>
                        <span className="ms-auto num">{d(an.cal.dateOf(s.es))}</span>
                        {row && <DeltaWd n={s.es - an.baseline.byId[id].es} />}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div>
                <div className="mb-1 font-semibold text-slate-900">{t('Predecessors')}</div>
                {preds.map((e) => <div key={e.from} className="flex items-center gap-1.5"><button onClick={() => setSel(e.from)} className="link-id" dir="ltr">{e.from}</button><span className="truncate text-slate-600">{name(acts.find((a) => a.id === e.from))}</span><span className="ms-auto mono text-[11px] text-slate-400" dir="ltr">{e.rel.type}{e.rel.lag ? (e.rel.lag > 0 ? '+' : '') + e.rel.lag : ''}</span>{sched.byId[sel!].driver.ref === e.from && <span className="chip bg-blue-50 text-blue-800 ring-blue-200">{t('Driver')}</span>}</div>)}
                {!preds.length && <div className="text-slate-400">—</div>}
              </div>
              <div>
                <div className="mb-1 font-semibold text-slate-900">{t('Successors')}</div>
                {succs.map((e) => <div key={e.to} className="flex items-center gap-1.5"><button onClick={() => setSel(e.to)} className="link-id" dir="ltr">{e.to}</button><span className="truncate text-slate-600">{name(acts.find((a) => a.id === e.to))}</span></div>)}
                {!succs.length && <div className="text-slate-400">—</div>}
              </div>
              {driving.length > 0 && (
                <div>
                  <div className="mb-1 font-semibold text-slate-900">{t('Driving path to completion')}</div>
                  <p className="text-[12px] leading-relaxed text-slate-600" dir="ltr">{[sel, ...driving].join(' → ')}</p>
                  <p className="mt-1 text-[12px] text-slate-500">{T.ar ? 'كل نشاط في هذه السلسلة يبدأ مباشرة بعد سابقه؛ التأخير هنا ينتقل دون امتصاص.' : 'Each activity in this chain starts as soon as the previous one allows; a delay here passes along without being absorbed.'}</p>
                </div>
              )}
              {rd && rd.conditions.some((c) => c.status !== 'Ready') && (
                <div>
                  <div className="mb-1 font-semibold text-slate-900">{t('Readiness')}</div>
                  {rd.conditions.filter((c) => c.status !== 'Ready').map((c) => (
                    <div key={c.ref} className="mb-1 flex items-start gap-1.5 text-[12.5px]"><ReadyBadge s={c.status} compact /><span><Ref id={c.ref} /> <span className="text-slate-600">{cat(c.category)} — {L(c.label)}</span></span></div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
