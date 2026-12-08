'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { useAnalysis, useApp } from '@/state/AppState';
import { ActLink, Card, LinkedText, PageHeader, StatusPill } from '@/components/ui';
import { downstream, edgesOf, layeredLayout, upstream } from '@/modules/dependencies/graph';
import { drivingChain } from '@/modules/risk/rules';
import { cx, fmtDate } from '@/utils/format';
import { SERIES, STATUS } from '@/utils/colors';

const NW = 150, NH = 34, CG = 64, RG = 14;

export default function DependenciesPage() {
  const an = useAnalysis();
  const { focusNode, setFocusNode, openActivity } = useApp();
  const acts = an.data.activities;
  const sel = focusNode && acts.some((a) => a.id === focusNode) ? focusNode : 'A4110';
  const [chainOnly, setChainOnly] = useState(false);
  const edges = useMemo(() => edgesOf(acts), [acts]);
  const layout = useMemo(() => layeredLayout(acts, edges, an.baseline.order), [acts, edges, an.baseline.order]);
  const up = useMemo(() => upstream(sel, edges), [sel, edges]);
  const down = useMemo(() => downstream(sel, edges), [sel, edges]);
  const sc = an.unmitigated;
  const cp = new Set(sc.criticalPath);
  const byId = useMemo(() => new Map(acts.map((a) => [a.id, a])), [acts]);

  const pos = (id: string) => ({ x: 20 + layout.rank[id] * (NW + CG), y: 20 + layout.row[id] * (NH + RG) });
  const W = 40 + layout.cols.length * (NW + CG);
  const H = 40 + Math.max(...layout.cols.map((c) => c.length)) * (NH + RG);

  const [view, setView] = useState({ s: 0.85, x: 0, y: 0 });
  const box = useRef<HTMLDivElement>(null);
  // Centre the view on the selected activity whenever the selection changes
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setView((v) => {
      const s = v.s;
      const p = { x: 20 + layout.rank[sel] * (NW + CG), y: 20 + layout.row[sel] * (NH + RG) };
      return { s, x: el.clientWidth * 0.3 - p.x * s, y: el.clientHeight * 0.35 - p.y * s };
    });
  }, [sel, layout]);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const onDown = (e: RPE<SVGSVGElement>) => { drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; };
  const onMove = (e: RPE<SVGSVGElement>) => { if (drag.current) setView((v) => ({ ...v, x: drag.current!.vx + (e.clientX - drag.current!.x), y: drag.current!.vy + (e.clientY - drag.current!.y) })); };
  const onUp = () => { drag.current = null; };

  const visible = (id: string) => !chainOnly || id === sel || up.has(id) || down.has(id);
  const tone = (id: string) => (id === sel ? 'sel' : down.has(id) ? 'down' : up.has(id) ? 'up' : 'none');
  const a = byId.get(sel)!;
  const ms = acts.filter((x) => x.keyMilestone && down.has(x.id));
  const blockers = an.readiness[sel]?.conditions.filter((c) => c.state !== 'met') ?? [];
  const downBlockers = [...down].flatMap((id) => (an.readiness[id]?.conditions ?? []).filter((c) => c.state === 'unmet' && c.family !== 'Logic').map((c) => ({ id, c })));
  const chain = drivingChain(sc, sel, byId);

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="04 · Dependency Intelligence" title="How one problem travels through the network"
        subtitle="Layered network of every logic link, ordered by topological depth. Select an activity to highlight its predecessors (blue) and every downstream successor (orange) through to the milestones. Red links form the critical path of the current scenario." />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card id="network" pad={false} title="Dependency network" right={
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Select activity" className="input text-[12px]" value={sel} onChange={(e) => setFocusNode(e.target.value)}>
              {acts.map((x) => <option key={x.id} value={x.id}>{x.id} — {x.name.slice(0, 40)}</option>)}
            </select>
            <label className="flex items-center gap-1.5 text-[12px] text-slate-400"><input type="checkbox" checked={chainOnly} onChange={(e) => setChainOnly(e.target.checked)} /> Chain only</label>
            <button className="btn px-2" aria-label="Zoom out" onClick={() => setView((v) => ({ ...v, s: Math.max(0.25, v.s / 1.25) }))}><ZoomOut size={14} /></button>
            <button className="btn px-2" aria-label="Zoom in" onClick={() => setView((v) => ({ ...v, s: Math.min(2, v.s * 1.25) }))}><ZoomIn size={14} /></button>
            <button className="btn px-2" aria-label="Fit whole network" onClick={() => setView({ s: 0.45, x: 10, y: 10 })}><Maximize2 size={14} /></button>
          </div>
        }>
          <div className="flex flex-wrap gap-4 border-b border-line px-4 py-2 text-[11.5px] text-slate-400">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: '#22d3ee' }} />Selected</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.baseline }} />Predecessors ({up.size})</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.unmitigated }} />Downstream ({down.size})</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: STATUS.bad }} />Critical path link</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-300" />Unmet readiness condition</span>
            <span className="ml-auto text-slate-500">Drag to pan · click a node to select · double-click for details</span>
          </div>
          <div ref={box} className="h-[64vh] min-h-[420px] overflow-hidden bg-[radial-gradient(#15233d_1px,transparent_1px)] [background-size:18px_18px]">
            <svg className="h-full w-full cursor-grab touch-none active:cursor-grabbing" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp} role="img" aria-label="Dependency network">
              <defs>
                {['#334155', STATUS.bad, SERIES.unmitigated, SERIES.baseline].map((c, i) => (
                  <marker key={i} id={`arr${i}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={c} /></marker>
                ))}
              </defs>
              <g transform={`translate(${view.x},${view.y}) scale(${view.s})`}>
                <rect width={W} height={H} fill="transparent" />
                {edges.filter((e) => visible(e.from) && visible(e.to)).map((e, i) => {
                  const p = pos(e.from), q = pos(e.to);
                  const x1 = p.x + NW, y1 = p.y + NH / 2, x2 = q.x, y2 = q.y + NH / 2;
                  const isCp = cp.has(e.from) && cp.has(e.to) && sc.byId[e.to].driver.ref === e.from;
                  const inDown = (e.from === sel || down.has(e.from)) && down.has(e.to);
                  const inUp = (e.to === sel || up.has(e.to)) && up.has(e.from);
                  const c = inDown ? SERIES.unmitigated : inUp ? SERIES.baseline : isCp ? STATUS.bad : '#334155';
                  const mk = inDown ? 2 : inUp ? 3 : isCp ? 1 : 0;
                  const dim = !inDown && !inUp && !isCp;
                  const mx = (x1 + x2) / 2;
                  return <path key={i} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 2},${y2}`} fill="none" stroke={c} strokeWidth={dim ? 1 : 2} opacity={dim ? 0.45 : 0.95} markerEnd={`url(#arr${mk})`} strokeDasharray={e.rel.nature === 'preferential' ? '5 4' : undefined} />;
                })}
                {acts.filter((x) => visible(x.id)).map((x) => {
                  const p = pos(x.id);
                  const t = tone(x.id);
                  const s = sc.byId[x.id];
                  const fill = t === 'sel' ? '#0e3a47' : t === 'down' ? '#3a2014' : t === 'up' ? '#14254a' : '#0d1729';
                  const stroke = t === 'sel' ? '#22d3ee' : t === 'down' ? SERIES.unmitigated : t === 'up' ? SERIES.baseline : s.critical && s.status !== 'Completed' ? '#7f2a3a' : '#213558';
                  const unmet = an.readiness[x.id]?.conditions.some((c) => c.state === 'unmet');
                  const done = s.status === 'Completed';
                  return (
                    <g key={x.id} transform={`translate(${p.x},${p.y})`} className="cursor-pointer" opacity={done && t === 'none' ? 0.55 : 1}
                      onClick={(e) => { e.stopPropagation(); setFocusNode(x.id); }} onDoubleClick={() => openActivity(x.id)} onPointerDown={(e) => e.stopPropagation()}>
                      <rect width={NW} height={NH} rx={x.type === 'milestone' ? 17 : 6} fill={fill} stroke={stroke} strokeWidth={t === 'sel' ? 2.5 : 1.5} />
                      <text x={8} y={14} fill="#67e8f9" fontSize="10.5" fontFamily="monospace">{x.id}{x.keyMilestone ? ' ◆' : ''}</text>
                      <text x={NW - 8} y={14} fill="#94a3b8" fontSize="9.5" textAnchor="end" fontFamily="monospace">{done ? 'done' : `TF ${s.totalFloat}`}</text>
                      <text x={8} y={27} fill="#cbd5e1" fontSize="10">{x.name.length > 24 ? x.name.slice(0, 23) + '…' : x.name}</text>
                      {unmet && <circle cx={NW - 6} cy={NH - 6} r={3.5} fill="#fcd34d" />}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        </Card>

        <div className="space-y-4 xl:sticky xl:top-16 xl:self-start">
          <Card eyebrow="Selected activity" title={<span><span className="num text-cyan-300">{a.id}</span> {a.name}</span>}>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone={sc.byId[sel].status === 'Completed' ? 'good' : 'info'}>{sc.byId[sel].status}</StatusPill>
              {sc.byId[sel].critical && sc.byId[sel].status !== 'Completed' && <StatusPill tone="bad">Critical</StatusPill>}
              <StatusPill tone="neutral">TF {sc.byId[sel].totalFloat ?? '—'} wd</StatusPill>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-ink-850 p-2"><div className="num text-[18px] font-semibold text-white">{up.size}</div><div className="text-[10.5px] text-slate-500">upstream</div></div>
              <div className="rounded-lg bg-ink-850 p-2"><div className="num text-[18px] font-semibold text-white">{down.size}</div><div className="text-[10.5px] text-slate-500">downstream</div></div>
              <div className="rounded-lg bg-ink-850 p-2"><div className="num text-[18px] font-semibold text-white">{ms.length}</div><div className="text-[10.5px] text-slate-500">milestones</div></div>
            </div>
            <button className="btn mt-3 w-full justify-center" onClick={() => openActivity(sel)}>Open full activity panel</button>
          </Card>
          <Card eyebrow="Why is it scheduled here?" title="Driving chain">
            <ol className="space-y-1 text-[12.5px]">
              {chain.map((c, i) => (
                <li key={i} className="flex items-center gap-2"><span className="num w-4 text-slate-600">{i + 1}</span>{byId.has(c) ? <><ActLink id={c} /><span className="truncate text-slate-400">{byId.get(c)!.name}</span></> : <span className="text-amber-200">{c}</span>}</li>
              ))}
            </ol>
          </Card>
          <Card eyebrow="Affected milestones" title="Downstream milestone exposure">
            {ms.length === 0 ? <p className="text-[12.5px] text-slate-500">No key milestone downstream.</p> : (
              <table className="tbl"><thead><tr><th>Milestone</th><th>Forecast</th><th className="text-right">TF</th></tr></thead>
                <tbody>{ms.map((m) => <tr key={m.id}><td><ActLink id={m.id} /> <span className="text-slate-400">{m.name.slice(0, 26)}</span></td><td className="num whitespace-nowrap">{fmtDate(an.cal.dateOf(sc.byId[m.id].es))}</td><td className="num text-right">{sc.byId[m.id].totalFloat}</td></tr>)}</tbody>
              </table>
            )}
          </Card>
          <Card eyebrow="Blocking execution" title="Constraints on this chain">
            <ul className="space-y-1.5 text-[12px]">
              {blockers.map((b, i) => <li key={i} className={cx('rounded-md bg-ink-850 px-2.5 py-1.5', b.state === 'unmet' ? 'text-rose-200' : 'text-amber-200')}><span className="text-slate-500">{sel} · {b.family}:</span> {b.label}<div className="text-[11px] text-slate-500">{b.evidence}</div></li>)}
              {downBlockers.slice(0, 8).map((d, i) => <li key={`d${i}`} className="rounded-md bg-ink-850 px-2.5 py-1.5 text-slate-300"><LinkedText text={`${d.id} · ${d.c.family}: ${d.c.label}`} /><div className="text-[11px] text-slate-500">{d.c.evidence}</div></li>)}
              {blockers.length + downBlockers.length === 0 && <li className="text-slate-500">No unmet non-logic conditions on this chain.</li>}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
