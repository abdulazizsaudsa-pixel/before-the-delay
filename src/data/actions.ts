import type { RecoveryAction } from '@/types';

/**
 * Example recovery action plan for the demonstration (fictional).
 * Users can edit, reject or delete these and add their own. "Expected benefit" is the
 * action owner's estimate; the application calculates the actual schedule benefit.
 */
export const DEMO_ACTIONS: RecoveryAction[] = [
  { id: 'ACT-01', kind: 'technical-measure', relatedRef: 'RM-01', description: 'Agree sectional handover of the NE2 signalling and telecom rooms with the civil contractor', descriptionAr: 'الاتفاق مع مقاول الأعمال المدنية على تسليم جزئي لغرف الإشارات والاتصالات في NE2', responsible: 'CIVIL', targetDate: '2027-01-14', expectedBenefit: 15, status: 'Proposed' },
  { id: 'ACT-02', kind: 'technical-measure', relatedRef: 'RM-03', description: 'Air-freight the NE2/NE3 interlocking cabinets after factory acceptance', descriptionAr: 'شحن خزائن نظام التشابك لمحطتي NE2/NE3 جواً بعد اختبار المصنع', responsible: 'PROC', targetDate: '2027-01-10', expectedBenefit: 10, status: 'Approved' },
  { id: 'ACT-03', kind: 'clear-constraint', relatedRef: 'RI-07', description: 'Fast-track approval of the NE2 equipment-room shop drawings (Rev 2)', descriptionAr: 'تسريع اعتماد المخططات التنفيذية لغرف معدات NE2 (المراجعة 2)', responsible: 'ENG', targetDate: '2026-12-31', expectedBenefit: 5, status: 'In progress' },
  { id: 'ACT-04', kind: 'technical-measure', relatedRef: 'RM-07', description: 'Start IST on NE1–NE2 before NE3 door-control integration is complete', descriptionAr: 'بدء اختبار تكامل الأنظمة على NE1–NE2 قبل اكتمال تكامل التحكم بالأبواب في NE3', responsible: 'TC', targetDate: '2027-09-01', expectedBenefit: 15, status: 'Proposed' },
];
