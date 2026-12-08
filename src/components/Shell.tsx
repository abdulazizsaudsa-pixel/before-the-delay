'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  ArrowLeftRight, CalendarRange, FileText, FlaskConical, Info, LayoutDashboard, LifeBuoy, Maximize2,
  Menu, Minimize2, Network, Play, Presentation, Radar, TrainFront, X,
} from 'lucide-react';
import { useApp } from '@/state/AppState';
import { cx, fmtDate } from '@/utils/format';
import { ActivityDrawer } from './ActivityDrawer';
import { DemoController } from './DemoController';

export const NAV = [
  { href: '/', label: 'Executive Intelligence', icon: LayoutDashboard, n: '01' },
  { href: '/schedule/', label: 'Schedule Intelligence', icon: CalendarRange, n: '02' },
  { href: '/risks/', label: 'Hidden Risk Detector', icon: Radar, n: '03' },
  { href: '/dependencies/', label: 'Dependency Intelligence', icon: Network, n: '04' },
  { href: '/simulator/', label: 'Future Impact Simulator', icon: FlaskConical, n: '05' },
  { href: '/recovery/', label: 'Recovery Planning', icon: LifeBuoy, n: '06' },
  { href: '/control/', label: 'Interface & Procurement', icon: ArrowLeftRight, n: '07' },
  { href: '/report/', label: 'Executive Report', icon: FileText, n: '08' },
];
const SECONDARY = [
  { href: '/presentation/', label: 'Portfolio Presentation', icon: Presentation },
  { href: '/about/', label: 'About this Case Study', icon: Info },
];

const norm = (p: string) => (p.endsWith('/') ? p : p + '/');

export function Shell({ children }: { children: ReactNode }) {
  const path = norm(usePathname() || '/');
  const { analysis, error, presentation, setPresentation, demo, setDemo, hydrated, inputs } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const scenarioActive =
    inputs.handoverDelay.days || inputs.approvalDelay.days || inputs.procurementDelay.days || inputs.resourceAvailability !== 100 || inputs.recoveryMeasures.length;
  const fullBleed = path === '/presentation/';

  const nav = (
    <nav className="flex flex-col gap-0.5 px-3">
      <div className="h-eyebrow px-2 pb-2 pt-1">Workspace</div>
      {NAV.map((n) => {
        const active = path === norm(n.href);
        return (
          <Link key={n.href} href={n.href} onClick={() => setMobileOpen(false)}
            className={cx('group flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] transition',
              active ? 'bg-teal-500/10 text-teal-100 ring-1 ring-inset ring-teal-500/30' : 'text-slate-400 hover:bg-ink-800 hover:text-slate-200')}>
            <n.icon size={16} className={active ? 'text-teal-300' : 'text-slate-500 group-hover:text-slate-300'} />
            <span className="flex-1">{n.label}</span>
            <span className="num text-[10px] text-slate-600">{n.n}</span>
          </Link>
        );
      })}
      <div className="h-eyebrow px-2 pb-2 pt-5">Case study</div>
      {SECONDARY.map((n) => {
        const active = path === norm(n.href);
        return (
          <Link key={n.href} href={n.href} onClick={() => setMobileOpen(false)}
            className={cx('flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] transition', active ? 'bg-teal-500/10 text-teal-100' : 'text-slate-400 hover:bg-ink-800 hover:text-slate-200')}>
            <n.icon size={16} className="text-slate-500" />
            {n.label}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <Link href="/" className="flex items-center gap-2.5 px-5 py-4">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-teal-400 to-cyan-600 text-ink-950">
        <TrainFront size={17} strokeWidth={2.4} />
      </div>
      <div className="leading-tight">
        <div className="text-[13px] font-bold tracking-[0.12em] text-white">BEFORE THE DELAY</div>
        <div className="text-[10.5px] text-slate-400">Predictive Railway Project Intelligence</div>
      </div>
    </Link>
  );

  if (fullBleed) return <>{children}<ActivityDrawer /></>;

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      {!presentation && (
        <aside className="no-print sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-line bg-ink-950/95 lg:flex">
          {brand}
          <div className="flex-1 overflow-y-auto pb-4">{nav}</div>
          <div className="border-t border-line px-5 py-3 text-[10.5px] leading-relaxed text-slate-500">
            Simulated demonstration · fictional data
            <br />Independent case study — not affiliated with any operator.
          </div>
        </aside>
      )}
      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-full w-[260px] overflow-y-auto border-r border-line bg-ink-950">
            <div className="flex items-center justify-between pr-3">{brand}<button className="btn" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={14} /></button></div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="no-print sticky top-0 z-30 flex h-12 items-center gap-3 border-b border-line bg-ink-950/85 px-3 backdrop-blur md:px-5">
          {!presentation && (
            <button className="btn px-2 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={15} /></button>
          )}
          {presentation && <span className="text-[12px] font-bold tracking-[0.14em] text-teal-200">BEFORE THE DELAY</span>}
          <div className="hidden min-w-0 items-center gap-2 text-[12.5px] md:flex">
            <span className="truncate font-medium text-slate-200">{analysis?.data.meta.name ?? '—'}</span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-400">Data date <span className="num text-slate-200">{fmtDate(analysis?.data.meta.dataDate)}</span></span>
            <span className="chip ml-1 text-amber-200 ring-amber-400/30">SIMULATED DATA</span>
            {scenarioActive ? <span className="chip text-cyan-200 ring-cyan-400/30">Scenario active</span> : null}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button className={cx('btn', demo.active ? 'btn-primary' : '')} onClick={() => setDemo({ active: !demo.active, step: 0 })}>
              <Play size={13} /> {demo.active ? 'Exit demo' : 'Demo mode'}
            </button>
            <button className="btn" onClick={() => setPresentation(!presentation)} title="Presentation mode — hides navigation chrome">
              {presentation ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span className="hidden sm:inline">{presentation ? 'Exit presentation' : 'Presentation'}</span>
            </button>
          </div>
        </header>
        {presentation && (
          <div className="no-print flex gap-1 overflow-x-auto border-b border-line bg-ink-950/60 px-3 py-1.5">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={cx('whitespace-nowrap rounded-md px-2.5 py-1 text-[12px]', path === norm(n.href) ? 'bg-teal-500/15 text-teal-100' : 'text-slate-400 hover:text-slate-200')}>
                <span className="num mr-1 text-slate-600">{n.n}</span>{n.label}
              </Link>
            ))}
          </div>
        )}

        <main className={cx('print-root mx-auto w-full max-w-[1600px] flex-1 px-3 py-5 md:px-6 md:py-6', demo.active && 'pb-44')}>
          {error ? (
            <div className="card card-pad border-rose-500/40">
              <div className="h-eyebrow text-rose-300">Calculation error</div>
              <p className="mt-2 text-sm text-slate-300">The scheduling engine could not compute this scenario: <span className="font-mono">{error}</span></p>
            </div>
          ) : !hydrated || !analysis ? (
            <LoadingState />
          ) : (
            children
          )}
        </main>
      </div>
      <ActivityDrawer />
      <DemoController />
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-72 animate-pulse rounded bg-ink-800" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-ink-900" />)}
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-ink-900" />
      <div className="text-center text-[12px] text-slate-500">Running CPM forward & backward passes…</div>
    </div>
  );
}
