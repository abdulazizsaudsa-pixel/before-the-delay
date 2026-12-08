'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight, CalendarRange, ClipboardCheck, FileText, FlaskConical, Info, LayoutDashboard, LifeBuoy,
  Menu, Network, Play, RotateCcw, Siren, TrainFront, X, Languages,
} from 'lucide-react';
import { useApp } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { cx } from '@/utils/format';
import { ActivityDrawer } from './ActivityDrawer';
import { DemoController } from './DemoController';
import { RecalcToast } from './RecalcToast';

export const NAV = [
  { href: '/', label: 'Executive Overview', icon: LayoutDashboard },
  { href: '/schedule/', label: 'Project Schedule', icon: CalendarRange },
  { href: '/readiness/', label: 'Readiness & Constraints', icon: ClipboardCheck },
  { href: '/dependencies/', label: 'Dependency Intelligence', icon: Network },
  { href: '/risks/', label: 'Risk & Early Warning', icon: Siren },
  { href: '/simulator/', label: 'Impact Simulator', icon: FlaskConical },
  { href: '/recovery/', label: 'Recovery Planning', icon: LifeBuoy },
  { href: '/control/', label: 'Procurement & Interfaces', icon: ArrowLeftRight },
  { href: '/report/', label: 'Management Report', icon: FileText },
  { href: '/about/', label: 'About', icon: Info },
];

const norm = (p: string) => (p.endsWith('/') ? p : p + '/');

export function Shell({ children }: { children: ReactNode }) {
  const path = norm(usePathname() || '/');
  const { analysis, error, demo, setDemo, hydrated, resetDemo, setLang, warnings } = useApp();
  const { t, d, lang, ar } = useT();
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => setMobileOpen(false), [path]);
  const critical = warnings.filter((w) => w.severity === 'Critical').length;

  const nav = (
    <nav className="flex flex-col gap-0.5 px-2.5">
      {NAV.map((n) => {
        const active = path === norm(n.href);
        return (
          <Link key={n.href} href={n.href}
            className={cx('group flex items-center gap-3 rounded-md px-2.5 py-2 text-[13.5px] transition',
              active ? 'bg-white/10 text-white' : 'text-navy-300 hover:bg-white/5 hover:text-white')}>
            <n.icon size={16} className={active ? 'text-blue-300' : 'text-navy-400 group-hover:text-navy-300'} />
            <span className="flex-1">{t(n.label)}</span>
            {n.href === '/risks/' && critical > 0 && <span className="rounded bg-red-600 px-1.5 text-[11px] font-semibold text-white num">{critical}</span>}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <Link href="/" className="flex items-center gap-2.5 px-4 py-4">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-blue-600 text-white"><TrainFront size={17} strokeWidth={2.3} /></div>
      <div className="leading-tight">
        <div className="text-[13px] font-bold tracking-[0.08em] text-white" dir="ltr">BEFORE THE DELAY</div>
        <div className="text-[11px] text-navy-400">{t('Predictive Railway Project Intelligence')}</div>
      </div>
    </Link>
  );

  const doReset = () => {
    if (window.confirm(t('Reset all edits, register changes, scenario levers and recovery actions to the original demonstration data?'))) resetDemo();
  };

  return (
    <div className="flex min-h-screen">
      <aside className="no-print sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col bg-navy-900 lg:flex">
        {brand}
        <div className="flex-1 overflow-y-auto pb-4">{nav}</div>
        <div className="border-t border-white/10 px-4 py-3 text-[11px] leading-relaxed text-navy-400">
          {t('Illustrative case study — fictional data')}
        </div>
      </aside>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-full w-[264px] overflow-y-auto bg-navy-900">
            <div className="flex items-center justify-between pe-3">{brand}<button className="text-navy-300" onClick={() => setMobileOpen(false)} aria-label={t('Close')}><X size={18} /></button></div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-12 items-center gap-3 bg-navy-850 px-3 text-white md:px-5">
          <button className="text-navy-300 lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t('Menu')}><Menu size={18} /></button>
          <div className="hidden min-w-0 items-center gap-2 text-[12.5px] md:flex">
            <span className="truncate font-medium">{ar ? 'مترو الرياض – الامتداد الشمالي (دراسة حالة توضيحية)' : analysis?.data.meta.name}</span>
            <span className="text-navy-400">·</span>
            <span className="whitespace-nowrap text-navy-300">{t('Data date')} <span className="text-white">{d(analysis?.data.meta.dataDate)}</span></span>
          </div>
          <div className="ms-auto flex items-center gap-1.5">
            <button className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[12.5px] text-navy-300 hover:bg-white/10 hover:text-white" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} aria-label={t('Language')}>
              <Languages size={14} /> {lang === 'en' ? 'العربية' : 'English'}
            </button>
            <button className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[12.5px] text-navy-300 hover:bg-white/10 hover:text-white" onClick={doReset} title={t('Reset demo data')}>
              <RotateCcw size={14} /> <span className="hidden sm:inline">{t('Reset demo data')}</span>
            </button>
            <button className={cx('inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12.5px] font-medium', demo.active ? 'bg-white text-navy-900' : 'bg-blue-600 text-white hover:bg-blue-500')} onClick={() => setDemo({ active: !demo.active, step: 0 })}>
              <Play size={13} /> {demo.active ? t('Exit demo') : t('Demo')}
            </button>
          </div>
        </header>

        <main className={cx('print-root mx-auto w-full max-w-[1560px] flex-1 px-3 py-5 md:px-6', demo.active && 'pb-56')}>
          {error ? (
            <div className="card card-pad border-red-300">
              <div className="font-semibold text-red-700">{t('Calculation error')}</div>
              <p className="mt-2 text-sm text-slate-700"><span className="mono">{error}</span></p>
            </div>
          ) : !hydrated || !analysis ? (
            <div className="space-y-4" aria-busy="true">
              <div className="h-7 w-72 animate-pulse rounded bg-slate-200" />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-lg bg-slate-200/70" />)}</div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      <ActivityDrawer />
      <DemoController />
      <RecalcToast />
    </div>
  );
}
