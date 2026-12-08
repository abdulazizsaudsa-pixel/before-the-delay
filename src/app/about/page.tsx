'use client';

import { useAnalysis } from '@/state/AppState';
import { useT } from '@/i18n/useT';
import { Card, PageHeader } from '@/components/ui';

export default function AboutPage() {
  const an = useAnalysis();
  const T = useT();
  const { t, d } = T;
  const meta = an.data.meta;
  const ar = T.ar;
  return (
    <div className="space-y-4">
      <PageHeader title={t('About')} subtitle={<span dir="ltr">BEFORE THE DELAY — {t('Predictive Railway Project Intelligence')}. {t('See the delay before it happens.')}</span>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title={ar ? 'دراسة حالة مهنية مستقلة' : 'Independent professional case study'}>
          <dl className="grid grid-cols-[130px_1fr] gap-y-2.5 text-[13px]">
            <dt className="text-slate-500">{ar ? 'إعداد' : 'Prepared by'}</dt><dd className="font-semibold text-slate-900">{ar ? 'عبدالعزيز العتيبي' : 'Abdulaziz Alotaibi'}</dd>
            <dt className="text-slate-500">{ar ? 'المجال' : 'Focus'}</dt><dd>{ar ? 'تخطيط وجدولة مشاريع السكك الحديدية، ضبط المشاريع، وتكامل الأنظمة.' : 'Railway project planning, scheduling, project controls and systems integration.'}</dd>
            <dt className="text-slate-500">{ar ? 'الغرض' : 'Purpose'}</dt><dd>{ar ? 'عرض عملي لكيفية ربط البرنامج الزمني بالجاهزية والواجهات والمشتريات والمخاطر لرؤية مشكلات التسليم قبل أن تظهر كتأخير مُبلغ.' : 'A working demonstration of how a planner links the programme to readiness, interfaces, procurement and risk, to see delivery problems before they show up as reported delay.'}</dd>
            <dt className="text-slate-500">{ar ? 'المشروع' : 'Project'}</dt><dd>{ar ? 'مترو الرياض – الامتداد الشمالي (دراسة حالة توضيحية)' : meta.name}: {an.data.activities.length} {ar ? 'نشاطاً' : 'activities'}, {an.data.procurement.length} {ar ? 'حزم توريد' : 'procurement packages'}, {an.data.interfaces.length} {ar ? 'واجهات' : 'interfaces'}, {an.data.items.length} {ar ? 'بنود في سجل القيود' : 'constraint register items'}. {t('Data date')} {d(meta.dataDate)}.</dd>
            <dt className="text-slate-500">{ar ? 'النطاق' : 'Scope'}</dt><dd>{ar ? 'الأعمال المدنية، المحطات، الطاقة، الإشارات، الاتصالات، سكادا، أبواب الأرصفة، التكامل، الاختبار والتشغيل، التشغيل التجريبي.' : 'Civil, stations, power, signalling, telecom, SCADA, platform screen doors, integration, testing & commissioning, trial running.'}</dd>
          </dl>
          <div className="mt-5 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] leading-relaxed text-amber-950" data-testid="disclaimer">
            <div className="mb-1 font-semibold">{t('Disclaimer')}</div>
            <p dir="ltr" className="text-start">“This application is an independent demonstration built using fictional railway project data. It is not affiliated with SYSTRA or any railway operator, and its outputs are illustrative rather than validated forecasts.”</p>
            {ar && <p className="mt-2">هذا التطبيق عرض مستقل مبني على بيانات افتراضية لمشروع سكك حديدية. لا يرتبط بشركة SYSTRA أو بأي مشغل سكك حديدية، ونتائجه توضيحية وليست توقعات معتمدة.</p>}
          </div>
          <p className="mt-3 text-[12px] text-slate-500">{ar ? 'أسماء المحطات والجهات والكميات والقيم والتواريخ كلها افتراضية. لا يُستخدم أي شعار أو معلومة سرية، وليس نظاماً مطبقاً رسمياً، ولا يمثل مشروع مترو الرياض الفعلي أو أي جهة مشغلة.' : 'Station names, parties, quantities, values and dates are invented. No logos or confidential information are used. This is not an officially deployed system and does not represent the actual Riyadh Metro or any operator.'}</p>
        </Card>
        <Card title={ar ? 'المنهجية والتقنية' : 'Method and technology'}>
          <ul className="space-y-1.5 text-[12.5px] text-slate-700">
            {(ar ? [
              'محرك المسار الحرج بلغة TypeScript: تمرير أمامي وخلفي، فائض كلي وحر، علاقات FS/SS/FF/SF، المنطق المحتفظ به للتقدم.',
              'تقويم عمل الأحد–الخميس مع العطل الرسمية؛ جميع الحسابات بأيام العمل.',
              'خط أساس ثابت وتوقع حالي منفصل؛ كل تعديل يعيد الحساب ويعرض الفرق.',
              'جاهزية بسبع فئات، وقواعد إنذار شفافة، وخطة تعافٍ تُحسب فائدتها بإعادة التشغيل.',
              'React وTypeScript وTailwind وRecharts وReact Flow (@xyflow/react). التخزين محلي في المتصفح، دون خوادم أو واجهات مدفوعة.',
            ] : [
              'TypeScript CPM engine: forward and backward pass, total and free float, FS/SS/FF/SF logic, retained-logic progress.',
              'Sunday–Thursday working calendar with public holidays; all arithmetic in working days.',
              'Immutable baseline and a separate current forecast; every edit recalculates and shows what changed.',
              'Seven-category readiness, transparent warning rules, and a recovery plan whose benefit is calculated by re-running the network.',
              'React, TypeScript, Tailwind, Recharts and React Flow (@xyflow/react). Data stays in the browser; no server or paid API.',
            ]).map((x) => <li key={x}>• {x}</li>)}
          </ul>
        </Card>
      </div>
    </div>
  );
}
