'use client';

import { useEffect } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useApp } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { DeltaWd } from './ui';

/** Shown after every edit: what the recalculation changed. */
export function RecalcToast() {
  const { toast, dismissToast, analysis } = useApp();
  const { t, L, d } = useT();
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(dismissToast, 7000);
    return () => clearTimeout(h);
  }, [toast, dismissToast]);
  if (!toast || !analysis) return null;
  const label = { forecast: t('Current forecast'), unmitigated: t('Scenario without intervention'), recovery: t('Scenario with recovery') } as Record<string, string>;
  return (
    <div className="no-print fixed bottom-4 end-4 z-[70] w-[340px] rounded-lg border border-line bg-white p-3 shadow-lg fade-in" role="status" data-testid="recalc-toast">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
        <RefreshCw size={14} className="text-blue-600" /> {t('Recalculated')} — {L(toast.title)}
        <button className="ms-auto text-slate-400 hover:text-slate-700" onClick={dismissToast} aria-label={t('Close')}><X size={14} /></button>
      </div>
      <table className="mt-2 w-full text-[12px]">
        <tbody>
          {toast.lines.map((l) => (
            <tr key={l.label}>
              <td className="py-0.5 text-slate-600">{label[l.label]}</td>
              <td className="py-0.5 text-end num">{l.from === l.to ? <span className="text-slate-500">{d(analysis.cal.dateOf(l.to))} · {t('no change')}</span> : <span>{d(analysis.cal.dateOf(l.to))} <DeltaWd n={l.to - l.from} /></span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
