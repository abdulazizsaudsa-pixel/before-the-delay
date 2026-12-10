'use client';
import { useApp } from '@/state/AppState';
import { CATEGORY_AR, DISCIPLINE_AR, PHASE_AR, enumLabel, translate } from './dict';
import { fmtDateL, fmtMonthL, type Bi } from './text';
import { partyLabel } from '@/data/parties';
import type { Activity, Discipline, Phase, ReadinessCategory } from '@/types';
import { SEV_AR, type Severity } from '@/modules/risk/rules';

/** Language helpers bound to the current language. */
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** "Sunday–Thursday" for a contiguous work week, otherwise the list of days. */
export function workWeekLabel(days: number[], lang: 'en' | 'ar'): string {
  const n = lang === 'ar' ? DAY_AR : DAY_EN;
  const s = [...days].sort((a, b) => a - b);
  if (!s.length) return '—';
  const contiguous = s.every((d, i) => i === 0 || d === s[i - 1] + 1);
  return contiguous && s.length > 2 ? `${n[s[0]]}–${n[s[s.length - 1]]}` : s.map((d) => n[d]).join(lang === 'ar' ? '، ' : ', ');
}

const DEMO_NAME_AR = 'مترو الرياض – الامتداد الشمالي (دراسة حالة توضيحية)';

export function useT() {
  const { lang, data } = useApp();
  const ar = lang === 'ar';
  const imported = data.source === 'p6';
  return {
    lang, ar,
    /** True when the project was imported from a P6 file (not the fictional demo). */
    imported,
    projectName: imported || !ar ? data.meta.name : DEMO_NAME_AR,
    workWeek: workWeekLabel(data.calendar?.workDays ?? [0, 1, 2, 3, 4], lang),
    t: (s: string) => translate(lang, s),
    L: (b: Bi | undefined | null) => (b ? b[lang] : ''),
    d: (iso?: string | null) => fmtDateL(iso, lang),
    m: (iso: string) => fmtMonthL(iso, lang),
    e: (v: string) => enumLabel(lang, v),
    disc: (x: Discipline) => (ar ? DISCIPLINE_AR[x] : x),
    phase: (x: Phase) => (ar ? PHASE_AR[x] : x),
    cat: (x: ReadinessCategory) => (ar ? CATEGORY_AR[x] : x),
    sev: (x: Severity) => (ar ? SEV_AR[x] : x),
    party: (k?: string) => partyLabel(k, lang),
    name: (a: Activity | undefined) => (a ? (ar ? a.nameAr : a.name) : ''),
    wd: (n: number) => `${n} ${ar ? 'يوم عمل' : 'wd'}`,
    signedWd: (n: number) => (n === 0 ? (ar ? '0 يوم عمل' : '0 wd') : `${n > 0 ? '+' : '−'}${Math.abs(n)} ${ar ? 'يوم عمل' : 'wd'}`),
    pct: (x: number, dp = 1) => `${x.toFixed(dp)}%`,
  };
}
export type T = ReturnType<typeof useT>;
