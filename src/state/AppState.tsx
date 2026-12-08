'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PROJECT_DATA, CALENDAR } from '@/data';
import { analyze, type Analysis } from '@/modules/simulation/analysis';
import { DEFAULT_INPUTS, type ScenarioInputs } from '@/modules/simulation/engine';
import { detectRisks, type Risk } from '@/modules/risk/rules';

interface AppState {
  inputs: ScenarioInputs;
  setInputs: (f: (prev: ScenarioInputs) => ScenarioInputs) => void;
  resetInputs: () => void;
  analysis: Analysis | null;
  risks: Risk[];
  error: string | null;
  selectedActivity: string | null;
  openActivity: (id: string | null) => void;
  focusRisk: string | null;
  setFocusRisk: (id: string | null) => void;
  focusNode: string | null;
  setFocusNode: (id: string | null) => void;
  presentation: boolean;
  setPresentation: (v: boolean) => void;
  demo: { active: boolean; step: number };
  setDemo: (d: { active: boolean; step: number }) => void;
  hydrated: boolean;
}

const Ctx = createContext<AppState | null>(null);
const KEY = 'before-the-delay.v1';

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [inputs, setInputsRaw] = useState<ScenarioInputs>(DEFAULT_INPUTS);
  const [selectedActivity, setSelected] = useState<string | null>(null);
  const [focusRisk, setFocusRisk] = useState<string | null>(null);
  const [focusNode, setFocusNode] = useState<string | null>(null);
  const [presentation, setPresentation] = useState(false);
  const [demo, setDemo] = useState({ active: false, step: 0 });
  const [hydrated, setHydrated] = useState(false);

  // Local persistence of the scenario (no database needed)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.inputs) setInputsRaw({ ...DEFAULT_INPUTS, ...saved.inputs });
        if (typeof saved.presentation === 'boolean') setPresentation(saved.presentation);
      }
    } catch {
      /* ignore corrupt storage */
    }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ inputs, presentation }));
    } catch {
      /* storage unavailable (e.g. sandboxed viewer) — the session still works */
    }
  }, [inputs, presentation, hydrated]);

  const { analysis, risks, error } = useMemo(() => {
    try {
      const an = analyze(PROJECT_DATA, CALENDAR, inputs);
      return { analysis: an, risks: detectRisks(an), error: null };
    } catch (e) {
      return { analysis: null, risks: [], error: (e as Error).message };
    }
  }, [inputs]);

  const setInputs = useCallback((f: (p: ScenarioInputs) => ScenarioInputs) => setInputsRaw((p) => f(p)), []);
  const resetInputs = useCallback(() => setInputsRaw(DEFAULT_INPUTS), []);

  const value: AppState = {
    inputs, setInputs, resetInputs, analysis, risks, error,
    selectedActivity, openActivity: setSelected,
    focusRisk, setFocusRisk, focusNode, setFocusNode,
    presentation, setPresentation, demo, setDemo, hydrated,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp must be used inside AppStateProvider');
  return c;
}

/** Convenience: analysis is always available after the first render (computation is synchronous). */
export function useAnalysis(): Analysis {
  const { analysis, error } = useApp();
  if (!analysis) throw new Error(error ?? 'Schedule calculation failed');
  return analysis;
}
