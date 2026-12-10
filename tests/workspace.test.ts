import { describe, expect, it } from 'vitest';
import { analyze } from '@/modules/simulation/analysis';
import { detectRisks, SEV_RANK } from '@/modules/risk/rules';
import { applyActivityPatch } from '@/modules/editing/edits';
import { CALENDAR, defaultInputs, seedData } from '@/data';
import type { ProjectData } from '@/modules/simulation/engine';
import { buildBrief, buildWorkspace, briefText, floatToContract, impactOf, logicCheck, optionsFor, slipTest } from '@/modules/daily/workspace';

const run = (data: ProjectData = seedData()) => {
  const an = analyze(data, CALENDAR, defaultInputs());
  const ws = buildWorkspace(an, detectRisks(an));
  return { an, ws, brief: buildBrief(an, ws) };
};

describe('Daily workspace', () => {
  const { an, ws, brief } = run();

  it('overview agrees with the schedule calculation', () => {
    expect(ws.overview.finish).toBe(an.finish.unmitigated);
    expect(ws.overview.vsContract).toBe(an.unmitigated.projectFinish - an.contractIdx);
    expect(ws.overview.vsContract).toBe(15);
    expect(ws.overview.health).toBe('Red');
    expect(ws.overview.criticalFloatToContract).toBe(-15);
    expect(ws.overview.attention).toBe(ws.issues.length);
  });

  it('float to contract = total float − days late against the contract', () => {
    for (const a of an.data.activities.filter((x) => !x.actualFinish)) {
      expect(floatToContract(an, a.id)).toBe(an.unmitigated.byId[a.id].totalFloat! - 15);
    }
  });

  it('one issue per activity, ranked by priority then causes first', () => {
    const ids = ws.issues.map((i) => i.activityId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of ws.issues) {
      expect(i.findings.length).toBeGreaterThan(0);
      expect(i.priority).toBe(i.findings.reduce((m, f) => (SEV_RANK[f.severity] < SEV_RANK[m] ? f.severity : m), i.findings[0].severity));
    }
    for (let k = 1; k < ws.issues.length; k++) {
      const p = ws.issues[k - 1], q = ws.issues[k];
      expect(SEV_RANK[p.priority] <= SEV_RANK[q.priority]).toBe(true);
      if (p.priority === q.priority && p.kind === 'consequence') expect(q.kind).toBe('consequence');
    }
    expect(ws.issues.slice(0, 3).map((i) => i.activityId)).toEqual(['A4010', 'A4110', 'A6020']);
  });

  it('every consequence points to a cause on its driving chain', () => {
    const causes = new Set(ws.issues.filter((i) => i.kind === 'cause').map((i) => i.activityId));
    for (const i of ws.issues.filter((x) => x.kind === 'consequence')) {
      expect(i.drivenBy && causes.has(i.drivenBy), i.activityId).toBe(true);
    }
  });

  it('category counts match the issues filed under them', () => {
    for (const c of ws.categories) expect(c.count).toBe(ws.issues.filter((i) => i.categories.includes(c.id)).length);
    expect(ws.categories.find((c) => c.id === 'logic')!.count).toBe(0);
  });

  it('the logic check catches a missing predecessor', () => {
    const data = seedData();
    data.activities.find((a) => a.id === 'A6030')!.predecessors = [];
    expect(logicCheck(data.activities).noPredecessor).toEqual(['A6030']);
    const r = run(data);
    const issue = r.ws.issues.find((i) => i.activityId === 'A6030')!;
    expect(issue.categories).toContain('logic');
    expect(r.ws.categories.find((c) => c.id === 'logic')!.count).toBe(1);
  });

  it('impact chain runs from the driving predecessor to the milestone it drives', () => {
    const imp = impactOf(an, 'A4110');
    expect(imp.chainUp).toEqual(['A4010']);
    expect(imp.chainDown[0]).toBe('A6020');
    expect(an.data.activities.find((a) => a.id === imp.chainDown.at(-1))!.keyMilestone).toBe(true);
    expect(imp.milestones.map((m) => m.id)).toContain('M14020');
  });

  it('slip test: critical work moves completion day for day; float absorbs the rest', () => {
    expect(slipTest(an, 'A4110', 10).finish).toBe(10);
    const tf = an.unmitigated.byId['A10010'].totalFloat!;
    expect(tf).toBeGreaterThan(20);
    expect(slipTest(an, 'A10010', 20).finish).toBe(0);
  });

  it('links the recovery options that act on the activity', () => {
    const opts = optionsFor(an, 'A4110', ['RI-01', 'IF-001']);
    const act = opts.find((o) => o.ref === 'ACT-01')!;
    expect(act.inPlan).toBe(true);
    expect(act.gain).toBe(an.actions.find((x) => x.action.id === 'ACT-01')!.standaloneGain);
  });

  it('brief: three threats, decisions with calculated gains, no missing values', () => {
    expect(brief.threats).toHaveLength(3);
    expect(brief.decisions.some((x) => x.en.startsWith('Approve ACT-01') && x.en.includes('9 wd'))).toBe(true);
    expect(brief.decisions.some((x) => x.en.includes('re-status A4010'))).toBe(true);
    for (const lang of ['en', 'ar'] as const) {
      const t = briefText(an, brief, lang);
      expect(t).not.toMatch(/undefined|NaN|null|\[object/);
    }
  });

  it('recalculates when verified progress changes', () => {
    const r = applyActivityPatch(seedData(), 'A4010', { physicalPct: 60 });
    expect(r.errors).toEqual([]);
    const after = run(r.data);
    expect(after.ws.overview.vsContract).toBeGreaterThan(15);
    expect(after.brief.decisions.some((x) => x.en.includes('60% verified'))).toBe(true);
  });
});
