'use client';

import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, FileUp } from 'lucide-react';
import { useApp } from '@/state/AppState';
import { useT, workWeekLabel } from '@/i18n/useT';
import { Modal } from './ui';
import { importXer, ImportError, type ImportResult } from '@/modules/import/xer';
import { analyze } from '@/modules/simulation/analysis';
import { DEFAULT_LEVERS } from '@/modules/simulation/engine';
import { SAMPLE_XER, SAMPLE_XER_NAME } from '@/data/sampleXer';
import type { Bi } from '@/i18n/text';

/** P6 exports are usually UTF-8; older ones use the Windows code page. */
function decode(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { loadProject } = useApp();
  const T = useT();
  const { ar, d, L } = T;
  const tx = (en: string, a: string) => (ar ? a : en);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [contract, setContract] = useState('');

  const result = useMemo((): { ok: ImportResult; finish: string } | { error: Bi } | null => {
    if (!file) return null;
    try {
      const ok = importXer(file.text, { contractDate: contract || undefined });
      const an = analyze(ok.data, ok.data.calendar!, { ...structuredClone(DEFAULT_LEVERS), actions: [] });
      return { ok, finish: an.finish.forecast };
    } catch (e) {
      return { error: e instanceof ImportError ? e.text : { en: `The file could not be read: ${(e as Error).message}`, ar: `تعذّرت قراءة الملف: ${(e as Error).message}` } };
    }
  }, [file, contract]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setContract('');
    setFile({ name: f.name, text: decode(await f.arrayBuffer()) });
  };
  const load = () => {
    if (!result || !('ok' in result)) return;
    const data = result.ok.data;
    data.meta.scope = file!.name;
    loadProject(data);
    onClose();
  };

  const r = result && 'ok' in result ? result.ok.report : null;

  return (
    <Modal wide title={tx('Import a Primavera P6 schedule (.xer)', 'استيراد برنامج من Primavera P6 ‏(.xer)')} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>{T.t('Cancel')}</button>
        <button className="btn btn-primary" disabled={!r} onClick={load} data-testid="import-load">{tx('Load into workspace', 'تحميل في مساحة العمل')}</button>
      </>}>
      <div className="space-y-3 text-[13px]" data-testid="import-dialog">
        <p className="text-slate-600">{tx('In P6: File → Export → Primavera PM (XER) → select the project. The file is read in your browser only; nothing is uploaded.', 'في P6: ‏File ← Export ← Primavera PM (XER) ← اختر المشروع. يُقرأ الملف داخل المتصفح فقط ولا يُرفع إلى أي مكان.')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={input} type="file" accept=".xer,text/plain" className="hidden" onChange={(e) => pick(e.target.files?.[0])} data-testid="import-file" />
          <button className="btn btn-primary" onClick={() => input.current?.click()}><FileUp size={14} />{tx('Choose .xer file', 'اختر ملف ‎.xer')}</button>
          <button className="btn" onClick={() => { setContract(''); setFile({ name: SAMPLE_XER_NAME, text: SAMPLE_XER }); }} data-testid="import-sample">{tx('Use the sample file', 'استخدم الملف النموذجي')}</button>
          {file && <span className="truncate text-[12px] text-slate-500" dir="ltr">{file.name}</span>}
        </div>
        {file?.name === SAMPLE_XER_NAME && <p className="text-[12px] text-slate-500">{tx('The sample is a fictional depot project written in the XER format, not an export of a real project.', 'الملف النموذجي مشروع مستودع افتراضي مكتوب بصيغة XER، وليس تصديراً لمشروع حقيقي.')}</p>}

        {result && 'error' in result && (
          <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800" data-testid="import-error"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{L(result.error)}</div>
        )}

        {r && result && 'ok' in result && (
          <div className="space-y-3" data-testid="import-summary">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-md border border-line bg-slate-50 p-3 text-[12.5px] md:grid-cols-3">
              <Item k={tx('Project', 'المشروع')} v={<span dir="auto">{r.projectName}</span>} />
              <Item k={tx('Data date', 'تاريخ البيانات')} v={d(r.dataDate)} />
              <Item k={tx('Calculated finish', 'الإنجاز المحسوب')} v={d(result.finish)} />
              <Item k={tx('Activities', 'الأنشطة')} v={ar ? `${r.activities} (منها ${r.milestones} معالم)` : `${r.activities} (${r.milestones} milestones)`} />
              <Item k={tx('Status', 'الحالة')} v={ar ? `${r.completed} مكتمل · ${r.inProgress} جارٍ` : `${r.completed} complete · ${r.inProgress} in progress`} />
              <Item k={tx('Relationships', 'العلاقات')} v={String(r.relationships)} />
              <Item k={tx('Calendar', 'التقويم')} v={<span>{r.calendarName} · {workWeekLabel(r.workDays, T.lang)} · {r.hoursPerDay} h</span>} />
              <Item k={tx('Holidays', 'العطل')} v={String(r.holidays)} />
              <Item k={tx('Start', 'البداية')} v={d(r.startDate)} />
            </dl>
            <label className="block">
              <span className="label">{tx('Contract completion date (float to contract is measured against it)', 'تاريخ الإنجاز التعاقدي (يُقاس الفائض حتى العقد عليه)')}</span>
              <input type="date" className="input" value={contract || r.contractDate} onChange={(e) => setContract(e.target.value)} data-testid="import-contract" />
              <span className="ms-2 text-[12px] text-slate-500">{r.contractSource === 'must-finish-by' ? tx('from P6 “must finish by”', 'من "يجب الانتهاء بحلول" في P6') : tx('P6 scheduled finish — replace with the contract date', 'الانتهاء المجدول في P6 — استبدله بالتاريخ التعاقدي')}</span>
            </label>
            <div>
              <div className="mb-1 text-[12px] font-semibold text-slate-700">{tx('What was read and what was assumed', 'ما تمت قراءته وما تم افتراضه')}</div>
              <ul className="list-disc space-y-1 ps-5 text-[12.5px] text-slate-700 marker:text-slate-400">
                {r.notes.map((n, i) => <li key={i}>{L(n)}</li>)}
              </ul>
            </div>
            <p className="text-[12px] text-slate-500">{tx('Loading replaces the demo project in this browser. “Back to demo data” in the top bar restores it.', 'التحميل يستبدل مشروع العرض في هذا المتصفح. زر "العودة لبيانات العرض" في الشريط العلوي يعيده.')}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Item({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-slate-500">{k}</dt>
      <dd className="truncate font-medium text-slate-900">{v}</dd>
    </div>
  );
}
