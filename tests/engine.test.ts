import { describe, expect, it } from 'vitest';
import type { Activity, CalendarDef, Relationship } from '@/types';
import { WorkCalendar } from '@/modules/scheduling/calendar';
import { runCPM } from '@/modules/scheduling/cpm';
import { weightedPct } from '@/modules/scheduling/progress';
import { analyze, leverMods } from '@/modules/simulation/analysis';
import { emptyMods, runForecast, type ScenarioInputs } from '@/modules/simulation/engine';
import { RECOVERY_MEASURES } from '@/modules/recovery/catalog';
import { detectRisks } from '@/modules/risk/rules';
import { assessReadiness } from '@/modules/readiness/readiness';
import { applyActivityPatch, applyItemPatch } from '@/modules/editing/edits';
import { PROJECT_DATA, CALENDAR, defaultInputs, seedData } from '@/data';

/* ---------------------------------------------------------------- helpers */
const CAL5: CalendarDef = { name: 'Mon–Fri', workDays: [1, 2, 3, 4, 5], holidays: [] };
const cal = new WorkCalendar(CAL5, '2025-01-06'); // Monday
const rel = (pred: string, type: Relationship['type'] = 'FS', lag = 0): Relationship => ({ pred, type, lag, nature: 'mandatory' });
const task = (id: string, d: number, preds: Relationship[] = [], extra: Partial<Activity> = {}): Activity => ({
  id, name: id, nameAr: id, responsible: 'PMC', wbs: 'T', phase: 'Engineering and Design', discipline: 'Civil', type: d === 0 ? 'milestone' : 'task',
  originalDuration: d, predecessors: preds, weight: d, reportedPct: 0, physicalPct: 0, remainingDuration: d, ...extra,
});
const plan = (acts: Activity[], extra: Partial<Parameters<typeof runCPM>[0]> = {}) =>
  runCPM({ activities: acts, useProgress: false, ...extra }, cal, '2025-01-06');

/*   A(5) ─┬─> B(3) ─┐
 *         └─> C(1) ─┴─> D(2)      critical: A-B-D, C has 2 days float */
const NET = [task('A', 5), task('B', 3, [rel('A')]), task('C', 1, [rel('A')]), task('D', 2, [rel('B'), rel('C')])];

describe('Working calendar', () => {
  it('skips weekends and holidays', () => {
    const c = new WorkCalendar({ ...CAL5, holidays: ['2025-01-08'] }, '2025-01-06');
    expect(c.dateOf(0)).toBe('2025-01-06');
    expect(c.dateOf(1)).toBe('2025-01-07');
    expect(c.dateOf(2)).toBe('2025-01-09'); // holiday skipped
    expect(c.dateOf(4)).toBe('2025-01-13'); // weekend skipped
    expect(c.indexOnOrAfter('2025-01-11')).toBe(4); // Saturday rolls to Monday
  });
  it('supports the KSA Sunday–Thursday week', () => {
    const k = new WorkCalendar(CALENDAR, '2024-03-03');
    expect(k.isWorkDay('2024-03-08')).toBe(false); // Friday
    expect(k.isWorkDay('2024-03-10')).toBe(true); // Sunday
  });
});

describe('CPM forward / backward pass', () => {
  const r = plan(NET);
  it('computes early dates', () => {
    expect([r.byId.A.es, r.byId.A.ef]).toEqual([0, 5]);
    expect([r.byId.B.es, r.byId.B.ef]).toEqual([5, 8]);
    expect([r.byId.C.es, r.byId.C.ef]).toEqual([5, 6]);
    expect([r.byId.D.es, r.byId.D.ef]).toEqual([8, 10]);
    expect(r.projectFinish).toBe(10);
  });
  it('computes late dates and total float', () => {
    expect([r.byId.C.ls, r.byId.C.lf]).toEqual([7, 8]);
    expect(r.byId.C.totalFloat).toBe(2);
    expect(r.byId.C.freeFloat).toBe(2);
    expect(r.byId.B.totalFloat).toBe(0);
  });
  it('identifies the critical path', () => {
    expect(['A', 'B', 'D'].every((id) => r.byId[id].critical)).toBe(true);
    expect(r.byId.C.critical).toBe(false);
    expect(r.criticalPath).toEqual(['A', 'B', 'D']);
  });
  it('honours a configurable critical tolerance', () => {
    const t = runCPM({ activities: NET, useProgress: false }, cal, '2025-01-06', 2);
    expect(t.byId.C.critical).toBe(true);
  });
  it('supports SS, FF and SF relationships with lags', () => {
    const acts = [task('P', 10), task('S1', 4, [rel('P', 'SS', 3)]), task('F1', 4, [rel('P', 'FF', 2)]), task('X', 2, [rel('P', 'SF', 5)])];
    const s = plan(acts);
    expect(s.byId.S1.es).toBe(3); // SS+3
    expect(s.byId.F1.ef).toBe(12); // FF+2 → finish ≥ 12
    expect(s.byId.X.ef).toBe(5); // SF+5 → finish ≥ start(P)+5
    expect(s.byId.F1.totalFloat).toBe(0);
    expect(s.byId.P.totalFloat).toBe(0); // P drives F1 via FF
  });
  it('detects logic loops', () => {
    expect(() => plan([task('A', 1, [rel('B')]), task('B', 1, [rel('A')])])).toThrow(/loop/i);
  });
  it('rejects unknown predecessors', () => {
    expect(() => plan([task('A', 1, [rel('ZZ')])])).toThrow(/unknown/);
  });
});

describe('Delay propagation', () => {
  it('propagates a critical delay one-for-one to the finish', () => {
    const d = plan(NET, { durationOverride: { B: 3 + 4 } });
    expect(d.projectFinish).toBe(14);
  });
  it('absorbs a non-critical delay within float, then propagates the excess', () => {
    expect(plan(NET, { durationOverride: { C: 1 + 2 } }).projectFinish).toBe(10);
    const over = plan(NET, { durationOverride: { C: 1 + 5 } });
    expect(over.projectFinish).toBe(13);
    expect(over.criticalPath).toEqual(['A', 'C', 'D']); // critical path switched
  });
  it('applies start-no-earlier-than constraints and records the driver', () => {
    const s = plan(NET, { snet: [{ activityId: 'C', index: 9, source: 'PRC-X delivery' }] });
    expect(s.byId.C.es).toBe(9);
    expect(s.byId.C.driver).toEqual({ kind: 'constraint', ref: 'PRC-X delivery' });
    expect(s.projectFinish).toBe(12);
  });
});

describe('Progress-aware scheduling (retained logic)', () => {
  const acts = [
    task('A', 5, [], { actualStart: '2025-01-06', actualFinish: '2025-01-10', reportedPct: 100, physicalPct: 100 }),
    task('B', 10, [rel('A')], { actualStart: '2025-01-13', reportedPct: 50, physicalPct: 40, remainingDuration: 5 }),
    task('C', 3, [rel('A')]),
    task('D', 2, [rel('B'), rel('C')]),
  ];
  const dataDate = '2025-01-20'; // index 10
  const s = runCPM({ activities: acts, useProgress: true }, cal, dataDate);
  it('fixes completed work at actual dates', () => {
    expect([s.byId.A.es, s.byId.A.ef]).toEqual([0, 5]);
    expect(s.byId.A.totalFloat).toBeNull();
  });
  it('schedules remaining work from the data date', () => {
    expect(s.byId.B.es).toBe(5); // actual start retained
    expect(s.byId.B.ef).toBe(15); // data date 10 + remaining 5
    expect(s.byId.C.es).toBe(10); // not started → cannot start before data date
    expect(s.byId.D.es).toBe(15);
  });
  it('weights progress by budget', () => {
    expect(weightedPct(acts, (a) => a.reportedPct)).toBeCloseTo((5 * 100 + 10 * 50) / 20, 6);
  });
});

/* ------------------------------------------------------------------ */
/* Scenarios named in the specification                                */
/* ------------------------------------------------------------------ */
describe('Specification scenarios (CPM)', () => {
  it('simple linear chain: dates add up and everything is critical', () => {
    const s = plan([task('A', 4), task('B', 6, [rel('A')]), task('C', 3, [rel('B')])]);
    expect([s.byId.B.es, s.byId.C.es, s.projectFinish]).toEqual([4, 10, 13]);
    expect(['A', 'B', 'C'].every((id) => s.byId[id].totalFloat === 0 && s.byId[id].critical)).toBe(true);
    expect(cal.finishDateOf(s.byId.C.ef, s.byId.C.es)).toBe('2025-01-22'); // 13th working day, weekends skipped
  });
  it('parallel activities: the longer branch drives the merge', () => {
    const s = plan([task('S', 0), task('P1', 8, [rel('S')]), task('P2', 5, [rel('S')]), task('M', 0, [rel('P1'), rel('P2')])]);
    expect(s.byId.P1.es).toBe(s.byId.P2.es); // both start together
    expect(s.byId.M.es).toBe(8);
    expect(s.byId.M.driver).toEqual({ kind: 'logic', ref: 'P1' });
    expect(s.byId.P2.totalFloat).toBe(3);
  });
  it('activities with float: float = LF − EF and is shown as non-critical', () => {
    const r = plan(NET);
    expect(r.byId.C.totalFloat).toBe(r.byId.C.lf - r.byId.C.ef);
    expect(r.byId.C.totalFloat).toBe(2);
    expect(r.byId.C.critical).toBe(false);
  });
  it('delayed predecessor: successor moves by the delay beyond the link', () => {
    const acts = [
      task('A', 5, [], { actualStart: '2025-01-06', reportedPct: 40, physicalPct: 40, remainingDuration: 6 }), // should have finished at idx 5
      task('B', 3, [rel('A')]),
    ];
    const s = runCPM({ activities: acts, useProgress: true }, cal, '2025-01-10'); // data date idx 4
    expect(s.byId.A.ef).toBe(4 + 6);
    expect(s.byId.B.es).toBe(10); // 5 days later than planned (5)
    expect(s.byId.B.driver).toEqual({ kind: 'logic', ref: 'A' });
  });
  it('milestone affected by a critical activity: moves one-for-one', () => {
    const acts = [task('A', 5), task('B', 4, [rel('A')]), task('C', 2, [rel('A')]), task('MS', 0, [rel('B'), rel('C')])];
    const base = plan(acts);
    const late = plan(acts, { durationOverride: { B: 4 + 7 } });
    const lateNonCrit = plan(acts, { durationOverride: { C: 2 + 1 } });
    expect(late.byId.MS.es - base.byId.MS.es).toBe(7);
    expect(lateNonCrit.byId.MS.es).toBe(base.byId.MS.es); // absorbed by C's 2 wd float
  });
  it('recovery scenario: overlapping a critical link recovers time but not beyond the next path', () => {
    const acts = [task('A', 10), task('B', 6, [rel('A')]), task('X', 12), task('E', 0, [rel('B'), rel('X')])];
    const base = plan(acts); // A+B = 16, X = 12
    const rec = plan(acts, { logicOverride: { B: [{ pred: 'A', type: 'SS', lag: 4, nature: 'mandatory' }] } });
    expect(base.projectFinish).toBe(16);
    expect(rec.byId.B.es).toBe(4);
    expect(rec.projectFinish).toBe(12); // limited by X, which becomes critical
    expect(rec.byId.X.critical).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* Demonstration project                                               */
/* ------------------------------------------------------------------ */
const NO_ACTIONS: ScenarioInputs = { ...defaultInputs(), actions: [] };

describe('Project dataset & scenarios', () => {
  const an = analyze(PROJECT_DATA, CALENDAR, NO_ACTIONS);

  it('has at least 40 activities in a valid integrated network', () => {
    expect(PROJECT_DATA.activities.length).toBeGreaterThanOrEqual(40);
    expect(an.baseline.order.length).toBe(PROJECT_DATA.activities.length);
    expect(PROJECT_DATA.activities.every((a) => a.nameAr && a.responsible)).toBe(true);
  });
  it('baseline finish is inside the contractual date', () => {
    expect(an.baseline.projectFinish).toBeLessThanOrEqual(an.contractIdx);
  });
  it('tells the hidden-readiness story: reported looks fine, constraint-aware forecast does not', () => {
    expect(an.reported.projectFinish).toBeLessThanOrEqual(an.contractIdx);
    expect(an.forecast.projectFinish).toBeGreaterThan(an.contractIdx);
    expect(an.forecast.criticalPath).toContain('A4110');
    expect(an.readiness.A6020.categories.find((c) => c.category === 'Site handover')!.status).toBe('Blocked');
  });
  it('keeps the baseline immutable while scenarios change', () => {
    const snapshot = JSON.stringify(PROJECT_DATA.activities);
    const before = an.baseline.byId.M14020.es;
    const heavy = analyze(PROJECT_DATA, CALENDAR, { ...defaultInputs(), handoverDelay: { activityId: 'A4110', days: 40 } });
    expect(heavy.baseline.byId.M14020.es).toBe(before);
    expect(JSON.stringify(PROJECT_DATA.activities)).toBe(snapshot);
  });
  it('constraint-aware forecast is never earlier than the reported programme', () => {
    expect(an.forecast.projectFinish).toBeGreaterThanOrEqual(an.reported.projectFinish);
  });
  it('propagates a handover delay through float, not as a multiplier', () => {
    const tf = an.unmitigated.byId.A4110.totalFloat!;
    const s = analyze(PROJECT_DATA, CALENDAR, { ...NO_ACTIONS, handoverDelay: { activityId: 'A4110', days: 14 } });
    expect(s.unmitigated.projectFinish - an.unmitigated.projectFinish).toBe(Math.max(0, 14 - tf));
    expect(s.forecast.projectFinish).toBe(an.forecast.projectFinish); // current forecast unaffected by levers
  });
  it('absorbs a delay on an activity with float', () => {
    const tf = an.unmitigated.byId.A10020.totalFloat!;
    expect(tf).toBeGreaterThan(20);
    const s = analyze(PROJECT_DATA, CALENDAR, { ...NO_ACTIONS, procurementDelay: { packageId: 'PRC-PWR-02', days: 20 } });
    expect(s.unmitigated.projectFinish).toBe(an.unmitigated.projectFinish);
  });
  it('a design-approval delay moves the register item, which moves the activity', () => {
    const held = applyItemPatch(PROJECT_DATA, 'RI-03', { dueDate: '2027-08-01' }).data;
    const a0 = analyze(held, CALENDAR, NO_ACTIONS);
    const s = analyze(held, CALENDAR, { ...NO_ACTIONS, approvalDelay: { targetId: 'RI-03', days: 7 } });
    expect(s.unmitigated.byId.A9020.es - a0.unmitigated.byId.A9020.es).toBe(7);
    expect(s.unmitigated.byId.A9020.driver.ref).toBe('RI-03');
  });
  it('reduced resource availability lengthens resource-driven work only', () => {
    const s = analyze(PROJECT_DATA, CALENDAR, { ...NO_ACTIONS, resourceAvailability: 80 });
    expect(s.unmitigated.byId.A6030.duration).toBe(Math.ceil((40 * 100) / 80));
    expect(s.unmitigated.byId.A12000.duration).toBe(60);
  });
});

describe('Readiness register', () => {
  const cal2 = new WorkCalendar(CALENDAR, PROJECT_DATA.meta.startDate);
  it('evaluates all seven categories per open activity, independent of progress', () => {
    const an = analyze(PROJECT_DATA, CALENDAR, NO_ACTIONS);
    const r = an.readiness.A6020;
    expect(r.categories).toHaveLength(7);
    expect(r.categories.find((c) => c.category === 'Material availability')!.status).not.toBe('n/a');
    // A4010 is reported 92 % complete but has a blocked condition downstream? its readiness is not its progress
    expect(an.readiness.A4010.score).not.toBe(PROJECT_DATA.activities.find((a) => a.id === 'A4010')!.reportedPct);
  });
  it('an open register item becomes a start-no-earlier-than constraint; marking it Ready removes it', () => {
    const an = analyze(PROJECT_DATA, CALENDAR, NO_ACTIONS);
    const idx = cal2.indexOnOrAfter(PROJECT_DATA.items.find((i) => i.id === 'RI-03')!.dueDate);
    expect(an.forecast.byId.A9020.es).toBeGreaterThanOrEqual(idx);
    const ready = applyItemPatch(PROJECT_DATA, 'RI-03', { status: 'Ready' }).data;
    const an2 = analyze(ready, CALENDAR, NO_ACTIONS);
    expect(an2.forecast.byId.A9020.driver.ref).not.toBe('RI-03');
    expect(an2.readiness.A9020.conditions.find((c) => c.ref === 'RI-03')!.status).toBe('Ready');
  });
  it('a pending item due after the planned start counts as blocked for that activity', () => {
    const base = seedData();
    const an = analyze(base, CALENDAR, NO_ACTIONS);
    const ps = an.readiness.A12010.plannedStart;
    const late = applyItemPatch(base, 'RI-11', { status: 'Pending', dueDate: '2028-01-30' }).data;
    const an2 = analyze(late, CALENDAR, NO_ACTIONS);
    expect('2028-01-30' > ps).toBe(true);
    expect(an2.readiness.A12010.conditions.find((c) => c.ref === 'RI-11')!.status).toBe('Blocked');
    void assessReadiness;
  });
});

describe('Progress edits', () => {
  it('rejects invalid edits', () => {
    expect(applyActivityPatch(PROJECT_DATA, 'A4010', { actualFinish: '2027-05-01' }).errors.length).toBeGreaterThan(0); // after data date
    expect(applyActivityPatch(PROJECT_DATA, 'A4010', { reportedPct: 140 }).errors.length).toBeGreaterThan(0);
    expect(applyActivityPatch(PROJECT_DATA, 'A4010', { remainingDuration: 0 }).errors.length).toBeGreaterThan(0);
    expect(applyActivityPatch(PROJECT_DATA, 'A4010', { actualFinish: '2026-01-01' }).errors.length).toBeGreaterThan(0); // before start
  });
  it('a remaining-duration edit propagates to successors and the milestone', () => {
    const an = analyze(PROJECT_DATA, CALENDAR, NO_ACTIONS);
    const { data, errors } = applyActivityPatch(PROJECT_DATA, 'A4010', { remainingDuration: 80, physicalPct: 70 });
    expect(errors).toEqual([]);
    const an2 = analyze(data, CALENDAR, NO_ACTIONS);
    const before = an.forecast.byId.A4010.ef;
    expect(an2.forecast.byId.A4010.ef).toBeGreaterThan(before);
    expect(an2.forecast.byId.M14020.es - an.forecast.byId.M14020.es).toBe(an2.forecast.byId.A4010.ef - before); // on the critical path
    expect(an2.baseline.byId.M14020.es).toBe(an.baseline.byId.M14020.es); // baseline untouched
  });
  it('an actual finish sets 100 % and zero remaining', () => {
    const { data } = applyActivityPatch(PROJECT_DATA, 'A2080', { actualFinish: '2026-11-26' });
    const a = data.activities.find((x) => x.id === 'A2080')!;
    expect([a.reportedPct, a.physicalPct, a.remainingDuration]).toEqual([100, 100, 0]);
  });
});

describe('Recovery options and actions', () => {
  const ctx = { data: PROJECT_DATA, inputs: NO_ACTIONS };
  it('never applies an option whose prerequisites fail', () => {
    const rm7 = RECOVERY_MEASURES.find((m) => m.id === 'RM-07')!;
    expect(rm7.prerequisites(ctx).every((p) => p.met)).toBe(false);
    const an = analyze(PROJECT_DATA, CALENDAR, { ...NO_ACTIONS, actions: [{ id: 'ACT-01', kind: 'technical-measure', relatedRef: 'RM-07', description: '', responsible: 'TC', targetDate: '2027-09-01', expectedBenefit: 15, status: 'Approved' }] });
    expect(an.actions[0].applied).toBe(false);
    expect(an.recovery.projectFinish).toBe(an.unmitigated.projectFinish);
  });
  it('refuses to remove mandatory logic', () => {
    const rm = RECOVERY_MEASURES.find((m) => m.id === 'RM-02')!;
    const bad = { ...PROJECT_DATA, activities: PROJECT_DATA.activities.map((a) => (a.id === 'A6020' ? { ...a, predecessors: a.predecessors.map((r) => ({ ...r, nature: 'mandatory' as const })) } : a)) };
    expect(() => rm.apply(emptyMods(), { data: bad, inputs: NO_ACTIONS })).toThrow(/mandatory/);
  });
  it('the demo action plan recovers time and reports honest per-action benefits', () => {
    const an = analyze(PROJECT_DATA, CALENDAR, defaultInputs());
    expect(an.recovery.projectFinish).toBeLessThan(an.unmitigated.projectFinish);
    const rm7 = an.actions.find((a) => a.action.relatedRef === 'RM-07')!;
    expect(rm7.applied).toBe(false); // IF-002 not agreed
    for (const a of an.actions.filter((x) => x.applied)) expect(a.standaloneGain).toBeGreaterThanOrEqual(0);
  });
  it('a recovery option is withdrawn when a progress update breaks its prerequisite', () => {
    // RM-01 (sectional handover) needs NE2 fit-out verified at 70 % or more.
    const { data, errors } = applyActivityPatch(seedData(), 'A4010', { physicalPct: 60 });
    expect(errors).toEqual([]);
    const before = analyze(PROJECT_DATA, CALENDAR, defaultInputs());
    const after = analyze(data, CALENDAR, defaultInputs());
    expect(before.actions.find((a) => a.action.id === 'ACT-01')!.applied).toBe(true);
    expect(after.actions.find((a) => a.action.id === 'ACT-01')!.applied).toBe(false);
    expect(after.forecast.projectFinish).toBeGreaterThan(before.forecast.projectFinish);
    expect(after.recovery.projectFinish).toBeGreaterThan(before.recovery.projectFinish);
  });
  it('rejected actions are excluded', () => {
    const inputs = defaultInputs();
    const all = analyze(PROJECT_DATA, CALENDAR, inputs);
    const rej = analyze(PROJECT_DATA, CALENDAR, { ...inputs, actions: inputs.actions.map((a) => ({ ...a, status: 'Rejected' as const })) });
    expect(rej.recovery.projectFinish).toBe(rej.unmitigated.projectFinish);
    expect(all.recovery.projectFinish).toBeLessThanOrEqual(rej.recovery.projectFinish);
  });
  it('clearing a constraint earlier moves the activity it holds', () => {
    const held = applyItemPatch(PROJECT_DATA, 'RI-03', { dueDate: '2027-08-01' }).data; // RI-03 now drives A9020
    const an0 = analyze(held, CALENDAR, NO_ACTIONS);
    expect(an0.unmitigated.byId.A9020.driver).toEqual({ kind: 'constraint', ref: 'RI-03' });
    const an = analyze(held, CALENDAR, { ...NO_ACTIONS, actions: [{ id: 'ACT-09', kind: 'clear-constraint', relatedRef: 'RI-03', description: '', responsible: 'ENG', targetDate: '2027-06-01', expectedBenefit: 0, status: 'Approved' }] });
    expect(an.actions[0].applied).toBe(true);
    expect(an.recovery.byId.A9020.es).toBeLessThan(an0.unmitigated.byId.A9020.es);
  });
  it('added crew shortens a resource-driven activity, capped at 30 %', () => {
    const an = analyze(PROJECT_DATA, CALENDAR, { ...NO_ACTIONS, actions: [{ id: 'ACT-09', kind: 'add-resources', activityId: 'A6030', extraCrewPct: 200, description: '', responsible: 'SIG', targetDate: '2026-12-01', expectedBenefit: 0, status: 'Approved' }] });
    expect(an.actions[0].feasible).toBe(false); // > 100 % rejected
    const ok = analyze(PROJECT_DATA, CALENDAR, { ...NO_ACTIONS, actions: [{ id: 'ACT-09', kind: 'add-resources', activityId: 'A6030', extraCrewPct: 50, description: '', responsible: 'SIG', targetDate: '2026-12-01', expectedBenefit: 0, status: 'Approved' }] });
    expect(ok.recovery.byId.A6030.duration).toBe(Math.ceil(40 * Math.max(0.7, 100 / 150)));
    const test = analyze(PROJECT_DATA, CALENDAR, { ...NO_ACTIONS, actions: [{ id: 'ACT-09', kind: 'add-resources', activityId: 'A12000', extraCrewPct: 50, description: '', responsible: 'TC', targetDate: '2026-12-01', expectedBenefit: 0, status: 'Approved' }] });
    expect(test.actions[0].feasible).toBe(false); // testing is not crew-driven
  });
  it('standalone gain equals an independent recalculation', () => {
    const an = analyze(PROJECT_DATA, CALENDAR, NO_ACTIONS);
    const ev = an.measures.find((m) => m.measure.id === 'RM-05')!;
    const cal2 = new WorkCalendar(CALENDAR, PROJECT_DATA.meta.startDate);
    const mods = leverMods(PROJECT_DATA, NO_ACTIONS);
    RECOVERY_MEASURES.find((m) => m.id === 'RM-05')!.apply(mods, ctx);
    expect(ev.standaloneGain).toBe(an.unmitigated.projectFinish - runForecast(PROJECT_DATA, cal2, mods).schedule.projectFinish);
  });
});

describe('Early warnings', () => {
  const an = analyze(PROJECT_DATA, CALENDAR, NO_ACTIONS);
  const ws = detectRisks(an);
  const known = new Set<string>([
    ...PROJECT_DATA.activities.map((a) => a.id), ...PROJECT_DATA.procurement.map((p) => p.id),
    ...PROJECT_DATA.interfaces.map((i) => i.id), ...PROJECT_DATA.items.map((c) => c.id),
  ]);
  it('covers the main rule families', () => {
    const rules = new Set(ws.map((r) => r.rule));
    for (const r of ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R08', 'R10'] as const) expect(rules.has(r)).toBe(true);
  });
  it('every warning is complete and traceable', () => {
    for (const w of ws) {
      expect(known.has(w.activityId)).toBe(true);
      for (const s of w.sources) expect(known.has(s)).toBe(true);
      for (const t of [w.whatHappened, w.whyItMatters, w.action, w.severityBasis]) expect(t.en.length * t.ar.length).toBeGreaterThan(0);
      expect(w.evidence.length).toBeGreaterThan(0);
      expect(w.owner).toBeTruthy();
    }
  });
  it('flags the NE2 progress / readiness mismatch and the late handover', () => {
    expect(ws.some((r) => r.rule === 'R01' && r.activityId === 'A4010')).toBe(true);
    expect(ws.some((r) => r.rule === 'R02' && r.activityId === 'A4110' && r.severity === 'Critical')).toBe(true);
  });
});
