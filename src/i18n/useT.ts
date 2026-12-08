'use client';
import { useApp } from '@/state/AppState';
import { CATEGORY_AR, DISCIPLINE_AR, PHASE_AR, enumLabel, translate } from './dict';
import { fmtDateL, fmtMonthL, type Bi } from './text';
import { partyLabel } from '@/data/parties';
import type { Activity, Discipline, Phase, ReadinessCategory } from '@/types';
import { SEV_AR, type Severity } from '@/modules/risk/rules';

/** Language helpers bound to the current language. */
export function useT() {
  const { lang } = useApp();
  const ar = lang === 'ar';
  return {
    lang, ar,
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
