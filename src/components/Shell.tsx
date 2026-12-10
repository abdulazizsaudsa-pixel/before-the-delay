'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { FileUp, Languages, RotateCcw, TrainFront } from 'lucide-react';
import { useApp } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { cx } from '@/utils/format';
import { ActivityDrawer } from './ActivityDrawer';
import { RecalcToast } from './RecalcToast';
import { ImportDialog } from './ImportDialog';

/** The workspace is the application; the other tabs are the detailed records behind it. */
export const NAV = [
  { href: '/', label: 'Daily Workspace' },
  { href: '/schedule/', label: 'Project Schedule' },
  { href: '/readiness/', label: 'Readiness & Constraints' },
  { href: '/dependencies/', label: 'Dependency Network' },
  { href: '/risks/', label: 'Early Warnings' },
  { href: '/simulator/', label: 'What-if Simulator' },
  { href: '/recovery/', label: 'Recovery Planning' },
  { href: '/control/', label: 'Procurement & Interfaces' },
  { href: '/report/', label: 'Management Report' },
  { href: '/about/', label: 'About' },
];

const norm = (p: string) => (p.endsWith('/') ? p : p + '/');

export function Shell({ children }: { children: ReactNode }) {
  const path = norm(usePathname() || '/');
  const { analysis, error, hydrated, resetDemo, setLang } = useApp();
  const { t, d, lang, ar, imported, projectName } = useT();
  const [importOpen, setImportOpen] = useState(false);

  const doReset = () => {
    const q = imported
      ? (ar ? 'هل تريد إزالة البرنامج المستورد والعودة إلى بيانات العرض؟' : 'Remove the imported schedule and go back to the demonstration data?')
      : t('Reset all edits, register changes, scenario levers and recovery actions to the original demonstration data?');
    if (window.confirm(q)) resetDemo();
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-30 bg-navy-900 text-white">
        <div className="flex h-11 items-center gap-3 px-3 md:px-5">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded bg-blue-600"><TrainFront size={14} strokeWidth={2.3} /></span>
            <span className="text-[12.5px] font-bold tracking-[0.08em]" dir="ltr">BEFORE THE DELAY</span>
          </Link>
          <span className="hidden h-4 w-px bg-white/15 md:block" />
          <div className="hidden min-w-0 items-center gap-2 text-[12.5px] md:flex">
            <span className="truncate font-medium" dir="auto">{projectName}</span>
            <span className="text-navy-400">·</span>
            <span className="whitespace-nowrap text-navy-300">{t('Data date')} <span className="text-white">{d(analysis?.data.meta.dataDate)}</span></span>
          </div>
          {imported ? (
            <span className="hidden whitespace-nowrap rounded border border-sky-300/40 px-1.5 py-0.5 text-[11px] text-sky-200 lg:inline" data-testid="imported-badge" title={analysis?.data.meta.scope}>
              {ar ? 'مستورد من P6' : 'Imported from P6'}{analysis?.data.meta.scope ? ` · ${analysis.data.meta.scope}` : ''}
            </span>
          ) : (
            <span className="hidden whitespace-nowrap rounded border border-amber-300/40 px-1.5 py-0.5 text-[11px] text-amber-200 lg:inline" data-testid="fictional-badge">
              {ar ? 'بيانات افتراضية للعرض' : 'Fictional demonstration data'}
            </span>
          )}
          <div className="ms-auto flex items-center gap-1">
            <button className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[12.5px] text-navy-300 hover:bg-white/10 hover:text-white" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} aria-label={t('Language')}>
              <Languages size={14} /> {lang === 'en' ? 'العربية' : 'English'}
            </button>
            <button className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-2.5 py-1 text-[12.5px] font-medium text-white hover:bg-blue-500" onClick={() => setImportOpen(true)} data-testid="import-p6">
              <FileUp size={14} /> {ar ? 'استيراد من P6' : 'Import P6 (.xer)'}
            </button>
            <button className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[12.5px] text-navy-300 hover:bg-white/10 hover:text-white" onClick={doReset} data-testid="reset">
              <RotateCcw size={14} /> <span className="hidden sm:inline">{imported ? (ar ? 'العودة لبيانات العرض' : 'Back to demo data') : t('Reset demo data')}</span>
            </button>
          </div>
        </div>
        <nav className="flex gap-0.5 overflow-x-auto border-t border-white/10 bg-navy-850 px-2 md:px-4" aria-label="Views">
          {NAV.map((n) => {
            const active = path === norm(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined}
                className={cx('whitespace-nowrap border-b-2 px-2.5 py-1.5 text-[12.5px] transition',
                  active ? 'border-blue-400 font-medium text-white' : 'border-transparent text-navy-300 hover:text-white')}>
                {t(n.label)}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="print-root mx-auto w-full max-w-[1600px] flex-1 px-3 py-4 md:px-5">
        {error ? (
          <div className="card card-pad border-red-300">
            <div className="font-semibold text-red-700">{t('Calculation error')}</div>
            <p className="mt-2 text-sm text-slate-700"><span className="mono">{error}</span></p>
          </div>
        ) : !hydrated || !analysis ? (
          <div className="space-y-4" aria-busy="true">
            <div className="h-7 w-72 animate-pulse rounded bg-slate-200" />
            <div className="h-40 animate-pulse rounded-lg bg-slate-200/70" />
          </div>
        ) : (
          children
        )}
      </main>
      <ActivityDrawer />
      <RecalcToast />
      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} />}
    </div>
  );
}
