'use client';

import { useAnalysis } from '@/state/AppState';
import { Card, PageHeader } from '@/components/ui';
import { fmtDate } from '@/utils/format';

export default function AboutPage() {
  const an = useAnalysis();
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="About · Project information" title="BEFORE THE DELAY" subtitle="Predictive Railway Project Intelligence" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" eyebrow="Independent Professional Case Study" title="See the delay before it happens.">
          <dl className="grid grid-cols-[140px_1fr] gap-y-2.5 text-[13px]">
            <dt className="text-slate-500">Prepared by</dt><dd className="font-semibold text-white">Abdulaziz Alotaibi</dd>
            <dt className="text-slate-500">Focus</dt><dd className="text-slate-200">Railway Project Planning, Scheduling, Project Controls, and Systems Integration.</dd>
            <dt className="text-slate-500">Purpose</dt><dd className="text-slate-300">A working demonstration of how a planner connects the schedule network, engineering interfaces, procurement, site readiness and risk to see delivery problems before they appear as reported delay.</dd>
            <dt className="text-slate-500">Demo project</dt><dd className="text-slate-300">{an.data.meta.name} (fictional) — {an.data.activities.length} activities, {an.data.procurement.length} procurement packages, {an.data.interfaces.length} interfaces, {an.data.constraints.length} site constraints. Data date {fmtDate(an.data.meta.dataDate)}.</dd>
          </dl>
          <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-[13px] leading-relaxed text-amber-50">
            “This application is an independent demonstration built using fictional railway project data. It is not affiliated with SYSTRA or any railway operator, and its outputs are illustrative rather than validated forecasts.”
          </div>
          <p className="mt-3 text-[12px] text-slate-500">Station names, parties, quantities, values and dates are invented. No confidential project information, client branding or logos are used. This is not an officially deployed railway system.</p>
        </Card>
        <Card eyebrow="How it is built" title="Technology">
          <ul className="space-y-1.5 text-[12.5px] text-slate-300">
            <li>• Next.js, React & TypeScript</li>
            <li>• Tailwind CSS, Recharts</li>
            <li>• Custom SVG Gantt and dependency network</li>
            <li>• Pure-TypeScript CPM engine (forward/backward pass, float, critical path, retained logic, SS/FF/SF support)</li>
            <li>• Rule-based risk engine, readiness model and recovery evaluator</li>
            <li>• Vitest unit tests for the calculation engine</li>
            <li>• No database, no paid API, no AI service — local fictional seed data and browser storage</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
