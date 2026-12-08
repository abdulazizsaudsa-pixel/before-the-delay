import { describe, expect, it } from 'vitest';
import type { Activity, CalendarDef, Relationship } from '@/types';
import { WorkCalendar } from '@/modules/scheduling/calendar';
import { runCPM } from '@/modules/scheduling/cpm';
import { weightedPct } from '@/modules/scheduling/progress';
import { analyze, buildMods } from '@/modules/simulation/analysis';
import { DEFAULT_INPUTS, emptyMods, runForecast } from '@/modules/simulation/engine';
import { RECOVERY_MEASURES } from '@/modules/recovery/catalog';
import { detectRisks } from '@/modules/risk/rules';
import { PROJECT_DATA, CALENDAR } from '@/data';

/* ---------------------------------------------------------------- helpers */
const CAL5: CalendarDef = { name: 'Mon–Fri', workDays: [1, 2, 3, 4, 5], holidays: [] };
const cal = new WorkCalendar(CAL5, '2025-01-06'); // Monday
const rel = (pred: string, type: Relationship['type'] = 'FS', lag = 0): Relationship => ({ pred, type, lag, nature: 'mandatory' });
const task = (id: string, d: number, preds: Relationship[] = [], extra: Partial<Activity> = {}): Activity => ({
  id, name: id, wbs: 'T', phase: 'Engineering and Design', discipline: 'Civil', type: d === 0 ? 'milestone' : 'task',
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

describe('Project dataset & scenarios', () => {
  const an = analyze(PROJECT_DATA, CALENDAR, DEFAULT_INPUTS);

  it('has a sizeable, valid integrated network', () => {
    expect(PROJECT_DATA.activities.length).toBeGreaterThanOrEqual(35);
    expect(an.baseline.order.length).toBe(PROJECT_DATA.activities.length);
  });
  it('baseline finish is consistent with contract completion', () => {
    expect(an.baseline.projectFinish).toBeLessThanOrEqual(an.contractIdx);
  });
  it('keeps baseline immutable while scenarios change', () => {
    const snapshot = JSON.stringify(PROJECT_DATA.activities);
    const before = an.baseline.byId.M14020.es;
    const heavy = analyze(PROJECT_DATA, CALENDAR, { ...DEFAULT_INPUTS, handoverDelay: { activityId: 'A4110', days: 40 }, recoveryMeasures: ['RM-01', 'RM-02'] });
    expect(heavy.baseline.byId.M14020.es).toBe(before);
    expect(JSON.stringify(PROJECT_DATA.activities)).toBe(snapshot);
  });
  it('constraint-aware forecast is never earlier than the reported programme', () => {
    expect(an.forecast.projectFinish).toBeGreaterThanOrEqual(an.reported.projectFinish);
  });
  it('propagates a handover delay through the network (not a fixed multiplier)', () => {
    const tf = an.unmitigated.byId.A4110.totalFloat!;
    const d = 20;
    const s = analyze(PROJECT_DATA, CALENDAR, { ...DEFAULT_INPUTS, handoverDelay: { activityId: 'A4110', days: d } });
    expect(s.unmitigated.projectFinish - an.unmitigated.projectFinish).toBe(Math.max(0, d - tf));
  });
  it('absorbs a delay on an activity with float', () => {
    const tf = an.unmitigated.byId.A10020.totalFloat!;
    expect(tf).toBeGreaterThan(20);
    const s = analyze(PROJECT_DATA, CALENDAR, { ...DEFAULT_INPUTS, procurementDelay: { packageId: 'PRC-PWR-02', days: 20 } });
    expect(s.unmitigated.projectFinish).toBe(an.unmitigated.projectFinish);
    expect(s.unmitigated.byId.A10020.totalFloat!).toBeLessThanOrEqual(tf);
  });
  it('reduced resource availability lengthens resource-driven work only', () => {
    const s = analyze(PROJECT_DATA, CALENDAR, { ...DEFAULT_INPUTS, resourceAvailability: 80 });
    expect(s.unmitigated.byId.A6030.duration).toBe(Math.ceil((40 * 100) / 80));
    expect(s.unmitigated.byId.A12000.duration).toBe(60); // testing not resource-scaled
  });
});

describe('Recovery measures', () => {
  const ctx = { data: PROJECT_DATA, inputs: DEFAULT_INPUTS };
  it('never applies a measure whose prerequisites fail', () => {
    const rm7 = RECOVERY_MEASURES.find((m) => m.id === 'RM-07')!;
    expect(rm7.prerequisites(ctx).every((p) => p.met)).toBe(false);
    expect(buildMods(PROJECT_DATA, DEFAULT_INPUTS, ['RM-07']).applied).toEqual([]);
  });
  it('refuses to remove mandatory logic', () => {
    const rm = RECOVERY_MEASURES.find((m) => m.id === 'RM-02')!;
    const bad = { ...PROJECT_DATA, activities: PROJECT_DATA.activities.map((a) => (a.id === 'A6020' ? { ...a, predecessors: a.predecessors.map((r) => ({ ...r, nature: 'mandatory' as const })) } : a)) };
    expect(() => rm.apply(emptyMods(), { data: bad, inputs: DEFAULT_INPUTS })).toThrow(/mandatory/);
  });
  it('recalculates the schedule and recovers time when feasible measures are applied', () => {
    const an = analyze(PROJECT_DATA, CALENDAR, { ...DEFAULT_INPUTS, recoveryMeasures: ['RM-01', 'RM-03', 'RM-08'] });
    expect(an.recovery.projectFinish).toBeLessThan(an.unmitigated.projectFinish);
    expect(an.baseline.projectFinish).toBe(analyze(PROJECT_DATA, CALENDAR, DEFAULT_INPUTS).baseline.projectFinish);
  });
  it('reports standalone gain equal to an independent recalculation', () => {
    const an = analyze(PROJECT_DATA, CALENDAR, DEFAULT_INPUTS);
    const ev = an.measures.find((m) => m.measure.id === 'RM-05')!;
    const cal2 = new WorkCalendar(CALENDAR, PROJECT_DATA.meta.startDate);
    const one = runForecast(PROJECT_DATA, cal2, buildMods(PROJECT_DATA, DEFAULT_INPUTS, ['RM-05']).mods).schedule;
    expect(ev.standaloneGain).toBe(an.unmitigated.projectFinish - one.projectFinish);
  });
});

describe('Risk detection traceability', () => {
  const an = analyze(PROJECT_DATA, CALENDAR, DEFAULT_INPUTS);
  const risks = detectRisks(an);
  const known = new Set<string>([
    ...PROJECT_DATA.activities.map((a) => a.id), ...PROJECT_DATA.procurement.map((p) => p.id),
    ...PROJECT_DATA.interfaces.map((i) => i.id), ...PROJECT_DATA.constraints.map((c) => c.id),
  ]);
  it('detects risks across rule families', () => {
    const rules = new Set(risks.map((r) => r.rule));
    for (const r of ['R01-PROGRESS-READINESS', 'R02-HANDOVER', 'R04-PROCUREMENT-LATE', 'R05-NOT-ACCEPTED', 'R06-SITE-ACCESS', 'R08-INTERFACE', 'R10-MILESTONE-EXPOSURE']) expect(rules.has(r as never)).toBe(true);
  });
  it('every risk references only existing source data', () => {
    for (const r of risks) {
      expect(known.has(r.activityId)).toBe(true);
      for (const s of r.sources) expect(known.has(s)).toBe(true);
    }
  });
  it('flags the NE2 progress / readiness mismatch', () => {
    expect(risks.some((r) => r.rule === 'R01-PROGRESS-READINESS' && r.activityId === 'A4010')).toBe(true);
  });
});
