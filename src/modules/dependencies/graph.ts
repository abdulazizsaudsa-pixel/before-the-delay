import type { Activity, Relationship } from '@/types';

export interface Edge {
  from: string;
  to: string;
  rel: Relationship;
}

export function edgesOf(acts: Activity[], logic?: Record<string, Relationship[]>): Edge[] {
  const out: Edge[] = [];
  for (const a of acts) for (const r of logic?.[a.id] ?? a.predecessors) out.push({ from: r.pred, to: a.id, rel: r });
  return out;
}

export function successorsMap(edges: Edge[]) {
  const m = new Map<string, Edge[]>();
  for (const e of edges) (m.get(e.from) ?? m.set(e.from, []).get(e.from)!).push(e);
  return m;
}
export function predecessorsMap(edges: Edge[]) {
  const m = new Map<string, Edge[]>();
  for (const e of edges) (m.get(e.to) ?? m.set(e.to, []).get(e.to)!).push(e);
  return m;
}

/** All activities reachable downstream (transitive successors). */
export function downstream(id: string, edges: Edge[]): Set<string> {
  const sm = successorsMap(edges);
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const e of sm.get(cur) ?? []) if (!seen.has(e.to)) { seen.add(e.to); stack.push(e.to); }
  }
  return seen;
}

/** All activities upstream (transitive predecessors). */
export function upstream(id: string, edges: Edge[]): Set<string> {
  const pm = predecessorsMap(edges);
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const e of pm.get(cur) ?? []) if (!seen.has(e.from)) { seen.add(e.from); stack.push(e.from); }
  }
  return seen;
}

/**
 * Layered layout for the dependency network: column = longest-path depth
 * from the project start (topological rank), row = ordered by phase then id,
 * then refined with a barycentre pass to reduce edge crossings.
 */
export function layeredLayout(acts: Activity[], edges: Edge[], order: string[]) {
  const pm = predecessorsMap(edges);
  const rank: Record<string, number> = {};
  for (const id of order) {
    const ps = pm.get(id) ?? [];
    rank[id] = ps.length ? Math.max(...ps.map((e) => rank[e.from] + 1)) : 0;
  }
  const cols: string[][] = [];
  for (const id of order) (cols[rank[id]] ??= []).push(id);
  const phaseIdx = new Map(acts.map((a) => [a.id, a.phase]));
  const row: Record<string, number> = {};
  cols.forEach((c) => {
    c.sort((x, y) => (phaseIdx.get(x)! < phaseIdx.get(y)! ? -1 : 1));
    c.forEach((id, i) => (row[id] = i));
  });
  // barycentre ordering (two sweeps)
  for (let sweep = 0; sweep < 3; sweep++) {
    for (let k = 1; k < cols.length; k++) {
      cols[k].sort((x, y) => bary(x) - bary(y));
      cols[k].forEach((id, i) => (row[id] = i));
    }
  }
  function bary(id: string) {
    const ps = pm.get(id) ?? [];
    return ps.length ? ps.reduce((s, e) => s + row[e.from], 0) / ps.length : row[id];
  }
  return { rank, row, cols };
}
