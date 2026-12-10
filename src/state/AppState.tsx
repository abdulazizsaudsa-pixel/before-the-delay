'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { InterfaceItem, ProcurementPackage, ReadinessItem, RecoveryAction } from '@/types';
import { CALENDAR, defaultInputs, seedData } from '@/data';
import { analyze, type Analysis } from '@/modules/simulation/analysis';
import { DEFAULT_LEVERS, type ProjectData, type ScenarioInputs } from '@/modules/simulation/engine';
import { detectRisks, type Warning } from '@/modules/risk/rules';
import { applyActivityPatch, applyInterfacePatch, applyItemPatch, applyProcurementPatch, type ActivityPatch } from '@/modules/editing/edits';
import { nextActionId } from '@/modules/recovery/actions';
import type { Bi, Lang } from '@/i18n/text';

export interface Toast { id: number; title: Bi; lines: { label: string; from: number; to: number }[] }

interface AppState {
  data: ProjectData;
  inputs: ScenarioInputs;
  lang: Lang;
  setLang: (l: Lang) => void;
  analysis: Analysis | null;
  warnings: Warning[];
  error: string | null;
  updateActivity: (id: string, patch: ActivityPatch) => Bi[];
  updateItem: (id: string, patch: Partial<ReadinessItem>) => Bi[];
  deleteItem: (id: string) => void;
  updateProcurement: (id: string, patch: Partial<ProcurementPackage>) => Bi[];
  updateInterface: (id: string, patch: Partial<InterfaceItem>) => Bi[];
  setLevers: (f: (prev: ScenarioInputs) => ScenarioInputs, label: Bi) => void;
  saveAction: (a: RecoveryAction) => void;
  deleteAction: (id: string) => void;
  newActionId: () => string;
  resetDemo: () => void;
  /** Replace the project with an imported schedule (e.g. a P6 .xer file). */
  loadProject: (d: ProjectData) => void;
  selectedActivity: string | null;
  openActivity: (id: string | null) => void;
  focusNode: string | null;
  setFocusNode: (id: string | null) => void;
  toast: Toast | null;
  dismissToast: () => void;
  hydrated: boolean;
}

const Ctx = createContext<AppState | null>(null);
const KEY = 'before-the-delay.v2';

function loadSaved(): { data?: ProjectData; inputs?: ScenarioInputs; lang?: Lang } {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const s = JSON.parse(raw);
    const okData = s.data && Array.isArray(s.data.activities) && Array.isArray(s.data.items) && Array.isArray(s.data.procurement) && s.data.activities.every((a: { nameAr?: string }) => typeof a.nameAr === 'string');
    const okInputs = s.inputs && Array.isArray(s.inputs.actions) && s.inputs.handoverDelay;
    return { data: okData ? s.data : undefined, inputs: okData && okInputs ? s.inputs : undefined, lang: s.lang === 'ar' ? 'ar' : s.lang === 'en' ? 'en' : undefined };
  } catch {
    return {};
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ProjectData>(seedData);
  const [inputs, setInputs] = useState<ScenarioInputs>(defaultInputs);
  const [lang, setLangRaw] = useState<Lang>('en');
  const [selectedActivity, openActivity] = useState<string | null>(null);
  const [focusNode, setFocusNode] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const pending = useRef<Bi | null>(null);
  const prev = useRef<Record<string, number> | null>(null);

  useEffect(() => {
    const s = loadSaved();
    if (s.data) setData(s.data);
    if (s.inputs) setInputs(s.inputs);
    if (s.lang) setLangRaw(s.lang);
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ data, inputs, lang }));
    } catch {
      /* storage unavailable (e.g. sandboxed viewer) — the session still works */
    }
  }, [data, inputs, lang, hydrated]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const { analysis, warnings, error } = useMemo(() => {
    try {
      const an = analyze(data, data.calendar ?? CALENDAR, inputs);
      return { analysis: an, warnings: detectRisks(an), error: null };
    } catch (e) {
      return { analysis: null, warnings: [], error: (e as Error).message };
    }
  }, [data, inputs]);

  // After each user change, report what moved (before → after) so the effect of the edit is visible.
  useEffect(() => {
    if (!analysis) return;
    const now = { forecast: analysis.finishIdx.forecast, unmitigated: analysis.finishIdx.unmitigated, recovery: analysis.finishIdx.recovery };
    if (pending.current && prev.current) {
      const lines = (['forecast', 'unmitigated', 'recovery'] as const).map((k) => ({ label: k, from: prev.current![k], to: now[k] }));
      setToast({ id: Date.now(), title: pending.current, lines });
    }
    pending.current = null;
    prev.current = now;
  }, [analysis]);

  const mark = (label: Bi) => { pending.current = label; };

  const updateActivity = useCallback((id: string, patch: ActivityPatch) => {
    const r = applyActivityPatch(data, id, patch);
    if (!r.errors.length) { mark({ en: `${id} progress updated`, ar: `تم تحديث تقدم ${id}` }); setData(r.data); }
    return r.errors;
  }, [data]);
  const updateItem = useCallback((id: string, patch: Partial<ReadinessItem>) => {
    const r = applyItemPatch(data, id, patch);
    if (!r.errors.length) { mark({ en: `${id} updated`, ar: `تم تحديث ${id}` }); setData(r.data); }
    return r.errors;
  }, [data]);
  const deleteItem = useCallback((id: string) => {
    mark({ en: `${id} removed`, ar: `تم حذف ${id}` });
    setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== id) }));
  }, []);
  const updateProcurement = useCallback((id: string, patch: Partial<ProcurementPackage>) => {
    const r = applyProcurementPatch(data, id, patch);
    if (!r.errors.length) { mark({ en: `${id} updated`, ar: `تم تحديث ${id}` }); setData(r.data); }
    return r.errors;
  }, [data]);
  const updateInterface = useCallback((id: string, patch: Partial<InterfaceItem>) => {
    const r = applyInterfacePatch(data, id, patch);
    if (!r.errors.length) { mark({ en: `${id} updated`, ar: `تم تحديث ${id}` }); setData(r.data); }
    return r.errors;
  }, [data]);
  const setLevers = useCallback((f: (p: ScenarioInputs) => ScenarioInputs, label: Bi) => { mark(label); setInputs(f); }, []);
  const saveAction = useCallback((a: RecoveryAction) => {
    mark({ en: `${a.id} saved`, ar: `تم حفظ ${a.id}` });
    setInputs((p) => ({ ...p, actions: p.actions.some((x) => x.id === a.id) ? p.actions.map((x) => (x.id === a.id ? a : x)) : [...p.actions, a] }));
  }, []);
  const deleteAction = useCallback((id: string) => {
    mark({ en: `${id} deleted`, ar: `تم حذف ${id}` });
    setInputs((p) => ({ ...p, actions: p.actions.filter((x) => x.id !== id) }));
  }, []);
  const newActionId = useCallback(() => nextActionId(inputs.actions), [inputs.actions]);
  const resetDemo = useCallback(() => {
    mark({ en: 'Demo data reset', ar: 'تمت إعادة ضبط بيانات العرض' });
    setData(seedData());
    setInputs(defaultInputs());
    openActivity(null);
    setFocusNode(null);
  }, []);
  const loadProject = useCallback((d: ProjectData) => {
    pending.current = null;
    prev.current = null;
    setData(d);
    setInputs({ ...structuredClone(DEFAULT_LEVERS), actions: [] });
    openActivity(null);
    setFocusNode(null);
  }, []);
  const setLang = useCallback((l: Lang) => setLangRaw(l), []);

  const value: AppState = {
    data, inputs, lang, setLang, analysis, warnings, error,
    updateActivity, updateItem, deleteItem, updateProcurement, updateInterface, setLevers, saveAction, deleteAction, newActionId, resetDemo, loadProject,
    selectedActivity, openActivity, focusNode, setFocusNode,
    toast, dismissToast: () => setToast(null), hydrated,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp must be used inside AppStateProvider');
  return c;
}

/** Analysis is always available after the first render (computation is synchronous). */
export function useAnalysis(): Analysis {
  const { analysis, error } = useApp();
  if (!analysis) throw new Error(error ?? 'Schedule calculation failed');
  return analysis;
}
