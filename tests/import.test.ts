import { describe, expect, it } from 'vitest';
import { importXer, parseCalendarData, parseXerTables, ImportError } from '@/modules/import/xer';
import { SAMPLE_XER } from '@/data/sampleXer';
import { analyze } from '@/modules/simulation/analysis';
import { detectRisks } from '@/modules/risk/rules';
import { DEFAULT_LEVERS } from '@/modules/simulation/engine';
import { buildWorkspace } from '@/modules/daily/workspace';

const run = (text: string, contractDate?: string) => {
  const r = importXer(text, { contractDate });
  const an = analyze(r.data, r.data.calendar!, { ...structuredClone(DEFAULT_LEVERS), actions: [] });
  return { ...r, an, ws: buildWorkspace(an, detectRisks(an)) };
};

/** Minimal XER builder for edge cases. */
function xer(tasks: string[][], preds: string[][] = [], project = ['1', 'P1', 'C1', '2026-03-01 08:00', '2026-01-04 08:00', '', '2026-06-30 16:00']) {
  const L = ['ERMHDR\t19.12\t2026-03-01',
    '%T\tPROJECT', '%F\tproj_id\tproj_short_name\tclndr_id\tlast_recalc_date\tplan_start_date\tplan_end_date\tscd_end_date', ['%R', ...project].join('\t'),
    '%T\tCALENDAR', '%F\tclndr_id\tdefault_flag\tclndr_name\tday_hr_cnt\tclndr_data',
    '%R\tC1\tY\tMon-Fri\t8\t(0||CalendarData()((0||DaysOfWeek()((0||1()())(0||2()((0||0(s|08:00|f|16:00)())))(0||3()((0||0(s|08:00|f|16:00)())))(0||4()((0||0(s|08:00|f|16:00)())))(0||5()((0||0(s|08:00|f|16:00)())))(0||6()((0||0(s|08:00|f|16:00)())))(0||7()())))(0||Exceptions()((0||0(d|46113)())))))',
    '%T\tTASK', '%F\ttask_id\tproj_id\twbs_id\ttask_type\tstatus_code\ttask_code\ttask_name\ttarget_drtn_hr_cnt\tremain_drtn_hr_cnt\tact_start_date\tact_end_date\tcomplete_pct_type\tphys_complete_pct',
    ...tasks.map((t) => ['%R', ...t].join('\t')),
    '%T\tTASKPRED', '%F\ttask_id\tpred_task_id\tproj_id\tpred_proj_id\tpred_type\tlag_hr_cnt',
    ...preds.map((p) => ['%R', ...p].join('\t')), '%E'];
  return L.join('\r\n');
}
const T = (id: string, code: string, type = 'TT_Task', status = 'TK_NotStart', od = 40, rd = od, as = '', af = '', pctType = 'CP_Drtn', phys = '0') =>
  [id, '1', 'W', type, status, code, `Task ${code}`, String(od), String(rd), as, af, pctType, phys];

describe('P6 .xer import', () => {
  it('reads the XER table structure', () => {
    const t = parseXerTables(SAMPLE_XER);
    expect(Object.keys(t)).toEqual(['PROJECT', 'CALENDAR', 'PROJWBS', 'TASK', 'TASKPRED']);
    expect(t.TASK.rows).toHaveLength(26);
  });

  it('reads the P6 work week (1 = Sunday) and holidays (serial dates)', () => {
    const c = parseCalendarData('(0||CalendarData()((0||DaysOfWeek()((0||1()())(0||2()((0||0(s|08:00|f|16:00)())))(0||3()((0||0(s|08:00|f|16:00)())))(0||4()((0||0(s|08:00|f|16:00)())))(0||5()((0||0(s|08:00|f|16:00)())))(0||6()((0||0(s|08:00|f|16:00)())))(0||7()())))(0||Exceptions()((0||0(d|43650)())(0||1(d|43651)((0||0(s|08:00|f|12:00)())))))))');
    expect(c.workDays).toEqual([1, 2, 3, 4, 5]);
    expect(c.holidays).toEqual(['2019-07-04']); // the second exception is a working day
  });

  it('imports the sample project and finds what the schedule shows', () => {
    const { report, data, ws, an } = run(SAMPLE_XER);
    expect(report.activities).toBe(26);
    expect(report.relationships).toBe(35);
    expect(report.contractDate).toBe('2027-08-12');
    expect(report.contractSource).toBe('must-finish-by');
    expect(data.calendar!.workDays).toEqual([0, 1, 2, 3, 4]);
    expect(report.holidays).toBe(7);
    expect(data.activities.at(-1)!.id).toBe('LD-M900');
    expect(an.finish.forecast).toBe('2027-09-02');
    expect(ws.overview.vsContract).toBe(15);
    expect(ws.logic.noPredecessor).toEqual(['LD-D120']);
    expect(ws.logic.noSuccessor).toEqual(['LD-T640']);
    const c230 = data.activities.find((a) => a.id === 'LD-C230')!;
    expect(c230.predecessors).toEqual([{ pred: 'LD-C200', type: 'SS', lag: 40, nature: 'mandatory' }]);
    expect(ws.issues.filter((i) => i.findings.some((f) => f.ref.startsWith('NF'))).length).toBeGreaterThan(0);
  });

  it('converts hours to working days and progress by the P6 percent type', () => {
    const { data } = run(xer([
      T('1', 'A', 'TT_Mile', 'TK_Complete', 0, 0, '2026-01-05 08:00', '2026-01-05 08:00'),
      T('2', 'B', 'TT_Task', 'TK_Active', 80, 20, '2026-02-02 08:00', '', 'CP_Drtn'),
      T('3', 'C', 'TT_Task', 'TK_Active', 80, 40, '2026-02-02 08:00', '', 'CP_Phys', '30'),
      T('4', 'D', 'TT_FinMile', 'TK_NotStart', 0, 0),
    ], [['2', '1', '1', '1', 'PR_FS', '0'], ['3', '1', '1', '1', 'PR_FS', '16'], ['4', '2', '1', '1', 'PR_FS', '0'], ['4', '3', '1', '1', 'PR_FF', '-8']]));
    const B = data.activities.find((a) => a.id === 'B')!;
    const C = data.activities.find((a) => a.id === 'C')!;
    expect([B.originalDuration, B.remainingDuration, B.reportedPct, B.physicalPct]).toEqual([10, 3, 75, 75]);
    expect([C.reportedPct, C.physicalPct]).toEqual([30, 30]);
    expect(C.predecessors[0].lag).toBe(2);
    expect(data.activities.find((a) => a.id === 'D')!.predecessors.find((r) => r.pred === 'C')).toMatchObject({ type: 'FF', lag: -1 });
    expect(data.activities[0].id).toBe('A');
    expect(data.activities.at(-1)!.id).toBe('D');
  });

  it('skips level-of-effort activities and external links, and says so', () => {
    const { report, data } = run(xer([T('1', 'A'), ['9', '1', 'W', 'TT_LOE', 'TK_NotStart', 'L', 'Supervision', '80', '80', '', '', '', ''], T('2', 'B')],
      [['2', '1', '1', '1', 'PR_FS', '0'], ['9', '1', '1', '1', 'PR_SS', '0'], ['2', '77', '1', '2', 'PR_FS', '0']]));
    expect(data.activities.map((a) => a.id)).toEqual(['A', 'B']);
    expect(report.skippedSummary).toBe(1);
    expect(report.droppedRelationships).toBe(2);
    expect(report.notes.some((n) => n.en.includes('level-of-effort'))).toBe(true);
  });

  it('uses the scheduled finish as contract date when P6 has no must-finish-by, and accepts an override', () => {
    const a = run(xer([T('1', 'A'), T('2', 'B')], [['2', '1', '1', '1', 'PR_FS', '0']]));
    expect(a.report.contractSource).toBe('scheduled-finish');
    expect(a.report.contractDate).toBe('2026-06-30');
    const b = run(xer([T('1', 'A'), T('2', 'B')], [['2', '1', '1', '1', 'PR_FS', '0']]), '2026-03-05');
    expect(b.report.contractDate).toBe('2026-03-05');
    expect(b.ws.overview.vsContract).toBeGreaterThan(0);
  });

  it('refuses files it cannot use, with a clear reason', () => {
    expect(() => importXer('hello')).toThrow(ImportError);
    expect(() => importXer('hello')).toThrow(/not a Primavera P6/);
    expect(() => importXer(xer([T('1', 'A'), T('2', 'B')], [['2', '1', '1', '1', 'PR_FS', '0'], ['1', '2', '1', '1', 'PR_FS', '0']]))).toThrow(/loop/);
    expect(() => importXer(xer([T('1', 'A')], [], ['1', 'P1', 'C1', '', '2026-01-04 08:00', '', '']))).toThrow(/data date/);
  });
});
