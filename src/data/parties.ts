/** Fictional responsible parties. Stored as keys so the interface can show them in English or Arabic. */
export const PARTIES: Record<string, { en: string; ar: string }> = {
  PMC: { en: 'Project Management Consultant', ar: 'استشاري إدارة المشروع' },
  ENG: { en: 'The Engineer (client representative)', ar: 'المهندس (ممثل المالك)' },
  CIVIL: { en: 'Civil & Stations Contractor', ar: 'مقاول الأعمال المدنية والمحطات' },
  ARCH: { en: 'Architectural Fit-out Contractor', ar: 'مقاول التشطيبات المعمارية' },
  SYS: { en: 'Systems Integration Contractor', ar: 'مقاول تكامل الأنظمة' },
  SIG: { en: 'Signalling Subcontractor', ar: 'مقاول الإشارات' },
  TEL: { en: 'Telecom Subcontractor', ar: 'مقاول الاتصالات' },
  SCADA: { en: 'SCADA Subcontractor', ar: 'مقاول نظام سكادا' },
  PSD: { en: 'PSD Supplier', ar: 'مورّد أبواب الأرصفة' },
  PWR: { en: 'Power Supply Subcontractor', ar: 'مقاول إمدادات الطاقة' },
  PROC: { en: 'Systems Procurement Team', ar: 'فريق مشتريات الأنظمة' },
  TC: { en: 'Testing & Commissioning Team', ar: 'فريق الاختبار والتشغيل' },
  OPS: { en: 'Operations Readiness Team', ar: 'فريق جاهزية التشغيل' },
  MUNI: { en: 'Municipality (permits)', ar: 'الأمانة (التصاريح)' },
};
export function partyLabel(key: string | undefined, lang: 'en' | 'ar'): string {
  if (!key) return '—';
  return PARTIES[key]?.[lang] ?? key;
}
