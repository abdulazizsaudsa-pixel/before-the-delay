import type { Activity, CalendarDef, ProjectMeta, Relationship } from '@/types';

/**
 * FICTIONAL DATASET — Riyadh Metro – Northern Extension (simulated demonstration).
 * Station names, parties, dates, quantities and values are invented for this case
 * study and do not represent any real project, operator or contractor.
 */

export const PROJECT: ProjectMeta = {
  name: 'Riyadh Metro – Northern Extension (Illustrative Case Study)',
  code: 'RMNE-DEMO',
  type: 'Metro Extension',
  scope: 'Integrated Railway Project — civil, stations, systems, T&C and operational readiness',
  client: 'Fictional Metro Authority (demo)',
  contractor: 'Fictional Integrated Systems JV (demo)',
  startDate: '2024-03-03',
  dataDate: '2026-11-29',
  contractCompletion: '2028-04-30',
  currency: 'SAR M',
  criticalTolerance: 0,
  nearCriticalThreshold: 15,
  lookAheadDays: 90,
};

/**
 * Project calendar: KSA 5-day working week (Sunday–Thursday) with public holiday
 * exceptions. Holiday dates are approximate and illustrative.
 */
export const CALENDAR: CalendarDef = {
  name: 'KSA 5-day (Sun–Thu) with public holidays',
  workDays: [0, 1, 2, 3, 4],
  holidays: [
    // 2024
    '2024-04-09', '2024-04-10', '2024-04-11', '2024-04-14', '2024-06-16', '2024-06-17', '2024-06-18', '2024-09-23',
    // 2025
    '2025-02-23', '2025-03-30', '2025-03-31', '2025-04-01', '2025-04-02', '2025-06-05', '2025-06-08', '2025-06-09', '2025-09-23',
    // 2026
    '2026-02-22', '2026-03-19', '2026-03-22', '2026-03-23', '2026-05-26', '2026-05-27', '2026-05-28', '2026-05-31', '2026-09-23',
    // 2027
    '2027-02-22', '2027-03-09', '2027-03-10', '2027-03-11', '2027-05-16', '2027-05-17', '2027-05-18', '2027-09-23',
    // 2028
    '2028-02-22', '2028-02-27', '2028-02-28', '2028-02-29', '2028-05-04', '2028-05-07', '2028-05-08', '2028-09-24',
  ],
};

const fs = (pred: string, lag = 0, nature: Relationship['nature'] = 'mandatory', note?: string): Relationship => ({
  pred, type: 'FS', lag, nature, note,
});
const ss = (pred: string, lag = 0, nature: Relationship['nature'] = 'mandatory', note?: string): Relationship => ({
  pred, type: 'SS', lag, nature, note,
});

type Seed = Omit<Activity, 'reportedPct' | 'physicalPct' | 'remainingDuration'> &
  Partial<Pick<Activity, 'reportedPct' | 'physicalPct' | 'remainingDuration'>>;

const seed: Seed[] = [
  /* 1 — PROJECT MOBILIZATION */
  { id: 'M1000', name: 'Notice to Proceed', nameAr: 'أمر المباشرة', responsible: 'PMC', wbs: 'RMNE.01', phase: 'Project Mobilization', discipline: 'Project Management', type: 'milestone', originalDuration: 0, predecessors: [], weight: 0, keyMilestone: true },
  { id: 'A1010', name: 'Site establishment & contractor mobilization', nameAr: 'تجهيز الموقع وتعبئة المقاول', responsible: 'CIVIL', wbs: 'RMNE.01', phase: 'Project Mobilization', discipline: 'Civil', type: 'task', originalDuration: 40, predecessors: [fs('M1000')], weight: 18 },
  { id: 'A1020', name: 'Project management plan & baseline programme approval', nameAr: 'اعتماد خطة إدارة المشروع والبرنامج الأساسي', responsible: 'PMC', wbs: 'RMNE.01', phase: 'Project Mobilization', discipline: 'Project Management', type: 'task', originalDuration: 30, predecessors: [fs('M1000')], weight: 4 },

  /* 2 — ENGINEERING AND DESIGN */
  { id: 'A2000', name: 'Civil & structural detailed design — stations & viaduct', nameAr: 'التصميم التفصيلي المدني والإنشائي — المحطات والجسر', responsible: 'CIVIL', wbs: 'RMNE.02.CIV', phase: 'Engineering and Design', discipline: 'Civil', type: 'task', originalDuration: 150, predecessors: [fs('A1020')], weight: 22 },
  { id: 'A2010', name: 'Systems preliminary design & system architecture', nameAr: 'التصميم الأولي للأنظمة وبنية النظام', responsible: 'SYS', wbs: 'RMNE.02.SYS', phase: 'Engineering and Design', discipline: 'Systems', type: 'task', originalDuration: 80, predecessors: [fs('A1020')], weight: 8 },
  { id: 'A2020', name: 'Signalling (CBTC) detailed design', nameAr: 'التصميم التفصيلي لنظام الإشارات (CBTC)', responsible: 'SIG', wbs: 'RMNE.02.SIG', phase: 'Engineering and Design', discipline: 'Signalling', type: 'task', originalDuration: 160, predecessors: [fs('A2010')], weight: 12 },
  { id: 'A2030', name: 'Signalling design review & Engineer approval (Rev C)', nameAr: 'مراجعة تصميم الإشارات واعتماد المهندس (المراجعة C)', responsible: 'ENG', wbs: 'RMNE.02.SIG', phase: 'Engineering and Design', discipline: 'Signalling', type: 'task', originalDuration: 40, predecessors: [fs('A2020')], weight: 3, notes: 'Approval is a hold point for release of wayside equipment manufacture.' },
  { id: 'A2040', name: 'Telecommunications detailed design & approval', nameAr: 'التصميم التفصيلي للاتصالات واعتماده', responsible: 'TEL', wbs: 'RMNE.02.TEL', phase: 'Engineering and Design', discipline: 'Telecommunications', type: 'task', originalDuration: 120, predecessors: [fs('A2010')], weight: 7 },
  { id: 'A2050', name: 'SCADA detailed design & approval', nameAr: 'التصميم التفصيلي لنظام سكادا واعتماده', responsible: 'SCADA', wbs: 'RMNE.02.SCD', phase: 'Engineering and Design', discipline: 'SCADA', type: 'task', originalDuration: 80, predecessors: [fs('A2010')], weight: 6 },
  { id: 'A2060', name: 'Platform Screen Doors detailed design & approval', nameAr: 'التصميم التفصيلي لأبواب الأرصفة واعتماده', responsible: 'PSD', wbs: 'RMNE.02.PSD', phase: 'Engineering and Design', discipline: 'PSD', type: 'task', originalDuration: 70, predecessors: [fs('A2000'), fs('A2010')], weight: 5, notes: 'Requires platform-edge structural design (civil) as input.' },
  { id: 'A2070', name: 'Traction & auxiliary power design & approval', nameAr: 'تصميم طاقة الجر والطاقة المساعدة واعتماده', responsible: 'PWR', wbs: 'RMNE.02.PWR', phase: 'Engineering and Design', discipline: 'Power Supply', type: 'task', originalDuration: 90, predecessors: [fs('A2010')], weight: 7 },
  { id: 'A2080', name: 'Systems interface control documents (ICD) freeze', nameAr: 'تجميد وثائق التحكم بالواجهات (ICD) للأنظمة', responsible: 'SYS', wbs: 'RMNE.02.SYS', phase: 'Engineering and Design', discipline: 'Systems', type: 'task', originalDuration: 40, predecessors: [fs('A2020'), fs('A2040'), fs('A2050')], weight: 4 },

  /* 3 — CIVIL AND STRUCTURAL WORKS */
  { id: 'A3000', name: 'Viaduct & guideway structure — NE section (6.2 km)', nameAr: 'الجسر والمسار العلوي — القطاع الشمالي (6.2 كم)', responsible: 'CIVIL', wbs: 'RMNE.03.VIA', phase: 'Civil and Structural Works', discipline: 'Civil', type: 'task', originalDuration: 380, predecessors: [ss('A2000', 60, 'mandatory', 'Foundations start once the first design package (piling) is approved'), fs('A1010')], weight: 100, location: 'Guideway' },
  { id: 'A3010', name: 'Station NE1 Qasr Al-Nada — structure', nameAr: 'محطة NE1 قصر الندى — الهيكل الإنشائي', responsible: 'CIVIL', wbs: 'RMNE.03.STN', phase: 'Civil and Structural Works', discipline: 'Civil', type: 'task', originalDuration: 300, predecessors: [fs('A2000')], weight: 45, location: 'NE1' },
  { id: 'A3020', name: 'Station NE2 Rawdat Al-Sahra — structure', nameAr: 'محطة NE2 روضة الصحراء — الهيكل الإنشائي', responsible: 'CIVIL', wbs: 'RMNE.03.STN', phase: 'Civil and Structural Works', discipline: 'Civil', type: 'task', originalDuration: 320, predecessors: [fs('A2000')], weight: 50, location: 'NE2' },
  { id: 'A3030', name: 'Station NE3 Al-Fursan Interchange — structure', nameAr: 'محطة NE3 تقاطع الفرسان — الهيكل الإنشائي', responsible: 'CIVIL', wbs: 'RMNE.03.STN', phase: 'Civil and Structural Works', discipline: 'Civil', type: 'task', originalDuration: 330, predecessors: [fs('A2000')], weight: 55, location: 'NE3' },
  { id: 'A3040', name: 'Trackwork installation — NE section', nameAr: 'تركيب السكة — القطاع الشمالي', responsible: 'CIVIL', wbs: 'RMNE.03.TRK', phase: 'Civil and Structural Works', discipline: 'Civil', type: 'task', originalDuration: 180, predecessors: [ss('A3000', 200, 'mandatory', 'Track laying follows the completed deck sections'), fs('A3000', 20)], weight: 40, location: 'Guideway' },

  /* 4 — STATION CONSTRUCTION AND HANDOVER */
  { id: 'A4000', name: 'NE1 architectural fit-out & MEP first fix', nameAr: 'التشطيبات المعمارية والتمديدات الأولى — NE1', responsible: 'ARCH', wbs: 'RMNE.04.ARC', phase: 'Station Construction and Handover', discipline: 'Architectural', type: 'task', originalDuration: 180, predecessors: [fs('A3010')], weight: 30, location: 'NE1' },
  { id: 'A4010', name: 'NE2 architectural fit-out & MEP first fix', nameAr: 'التشطيبات المعمارية والتمديدات الأولى — NE2', responsible: 'ARCH', wbs: 'RMNE.04.ARC', phase: 'Station Construction and Handover', discipline: 'Architectural', type: 'task', originalDuration: 190, predecessors: [fs('A3020')], weight: 32, location: 'NE2' },
  { id: 'A4020', name: 'NE3 architectural fit-out & MEP first fix', nameAr: 'التشطيبات المعمارية والتمديدات الأولى — NE3', responsible: 'ARCH', wbs: 'RMNE.04.ARC', phase: 'Station Construction and Handover', discipline: 'Architectural', type: 'task', originalDuration: 190, predecessors: [fs('A3030')], weight: 36, location: 'NE3' },
  { id: 'A4100', name: 'NE1 equipment rooms & platform handover to Systems', nameAr: 'تسليم غرف المعدات والرصيف للأنظمة — NE1', responsible: 'CIVIL', isHandover: true, wbs: 'RMNE.04.HO', phase: 'Station Construction and Handover', discipline: 'Civil', type: 'task', originalDuration: 15, predecessors: [fs('A4000')], weight: 2, location: 'NE1', notes: 'Joint inspection, snagging close-out and dust-free / secure room certification.' },
  { id: 'A4110', name: 'NE2 equipment rooms & platform handover to Systems', nameAr: 'تسليم غرف المعدات والرصيف للأنظمة — NE2', responsible: 'CIVIL', isHandover: true, wbs: 'RMNE.04.HO', phase: 'Station Construction and Handover', discipline: 'Civil', type: 'task', originalDuration: 15, predecessors: [fs('A4010')], weight: 2, location: 'NE2', notes: 'Joint inspection, snagging close-out and dust-free / secure room certification.' },
  { id: 'A4120', name: 'NE3 equipment rooms & platform handover to Systems', nameAr: 'تسليم غرف المعدات والرصيف للأنظمة — NE3', responsible: 'CIVIL', isHandover: true, wbs: 'RMNE.04.HO', phase: 'Station Construction and Handover', discipline: 'Civil', type: 'task', originalDuration: 15, predecessors: [fs('A4020')], weight: 2, location: 'NE3' },
  { id: 'A4130', name: 'Guideway & trackside access handover to Systems', nameAr: 'تسليم المسار والمناطق الجانبية للأنظمة', responsible: 'CIVIL', isHandover: true, wbs: 'RMNE.04.HO', phase: 'Station Construction and Handover', discipline: 'Civil', type: 'task', originalDuration: 10, predecessors: [ss('A3040', 80, 'mandatory', 'Sectional trackside access once first track sections are complete')], weight: 1, location: 'Guideway' },
  { id: 'M4900', name: 'All stations handed over to Systems', nameAr: 'تسليم جميع المحطات للأنظمة', responsible: 'CIVIL', wbs: 'RMNE.04.HO', phase: 'Station Construction and Handover', discipline: 'Civil', type: 'milestone', originalDuration: 0, predecessors: [fs('A4100'), fs('A4110'), fs('A4120')], weight: 0, keyMilestone: true },

  /* 5 — SYSTEMS PROCUREMENT */
  { id: 'A5000', name: 'Signalling equipment Lot 1 (wayside & NE1 IXL) — manufacture, FAT, delivery', nameAr: 'معدات الإشارات الدفعة 1 — تصنيع واختبار مصنعي وتوريد', responsible: 'PROC', wbs: 'RMNE.05.PRC', phase: 'Systems Procurement', discipline: 'Procurement', type: 'task', originalDuration: 240, predecessors: [fs('A2030')], weight: 45 },
  { id: 'A5005', name: 'Signalling equipment Lot 2 (NE2/NE3 IXL & room equipment) — manufacture, FAT, delivery', nameAr: 'معدات الإشارات الدفعة 2 — تصنيع واختبار مصنعي وتوريد', responsible: 'PROC', wbs: 'RMNE.05.PRC', phase: 'Systems Procurement', discipline: 'Procurement', type: 'task', originalDuration: 260, predecessors: [fs('A2030')], weight: 40 },
  { id: 'A5010', name: 'Telecom equipment supply & delivery', nameAr: 'توريد معدات الاتصالات', responsible: 'PROC', wbs: 'RMNE.05.PRC', phase: 'Systems Procurement', discipline: 'Procurement', type: 'task', originalDuration: 180, predecessors: [fs('A2040')], weight: 38 },
  { id: 'A5020', name: 'SCADA hardware supply & delivery', nameAr: 'توريد أجهزة نظام سكادا', responsible: 'PROC', wbs: 'RMNE.05.PRC', phase: 'Systems Procurement', discipline: 'Procurement', type: 'task', originalDuration: 140, predecessors: [fs('A2050')], weight: 22 },
  { id: 'A5030', name: 'PSD panels & door controllers manufacture & delivery', nameAr: 'تصنيع وتوريد ألواح أبواب الأرصفة ووحدات التحكم', responsible: 'PSD', wbs: 'RMNE.05.PRC', phase: 'Systems Procurement', discipline: 'Procurement', type: 'task', originalDuration: 220, predecessors: [fs('A2060')], weight: 40 },
  { id: 'A5040', name: 'Traction power equipment supply (TRUs, switchgear)', nameAr: 'توريد معدات طاقة الجر (المقوّمات والمفاتيح)', responsible: 'PROC', wbs: 'RMNE.05.PRC', phase: 'Systems Procurement', discipline: 'Procurement', type: 'task', originalDuration: 240, predecessors: [fs('A2070')], weight: 70 },

  /* 6 — SIGNALLING INSTALLATION */
  { id: 'A6000', name: 'Trackside signalling installation (CBTC wayside, axle counters)', nameAr: 'تركيب الإشارات على المسار (معدات CBTC وعدّادات المحاور)', responsible: 'SIG', wbs: 'RMNE.06.SIG', phase: 'Signalling Installation', discipline: 'Signalling', type: 'task', originalDuration: 110, predecessors: [fs('A4130'), fs('A5000')], weight: 60, location: 'Guideway' },
  { id: 'A6010', name: 'Signalling equipment room installation — NE1', nameAr: 'تركيب غرفة معدات الإشارات — NE1', responsible: 'SIG', wbs: 'RMNE.06.SIG', phase: 'Signalling Installation', discipline: 'Signalling', type: 'task', originalDuration: 40, predecessors: [fs('A4100'), fs('A5000')], weight: 18, location: 'NE1' },
  { id: 'A6020', name: 'Signalling equipment room installation — NE2', nameAr: 'تركيب غرفة معدات الإشارات — NE2', responsible: 'SIG', wbs: 'RMNE.06.SIG', phase: 'Signalling Installation', discipline: 'Signalling', type: 'task', originalDuration: 40, predecessors: [fs('A4110'), fs('A5005'), fs('A6010', 0, 'preferential', 'Same installation crew moves NE1 → NE2')], weight: 18, location: 'NE2' },
  { id: 'A6030', name: 'Signalling equipment room installation — NE3', nameAr: 'تركيب غرفة معدات الإشارات — NE3', responsible: 'SIG', wbs: 'RMNE.06.SIG', phase: 'Signalling Installation', discipline: 'Signalling', type: 'task', originalDuration: 40, predecessors: [fs('A4120'), fs('A5005'), fs('A6020', 0, 'preferential', 'Same installation crew moves NE2 → NE3')], weight: 18, location: 'NE3' },

  /* 7 — TELECOMMUNICATIONS INSTALLATION */
  { id: 'A7000', name: 'Telecom fibre backbone & radio along guideway', nameAr: 'شبكة الألياف البصرية والراديو على امتداد المسار', responsible: 'TEL', wbs: 'RMNE.07.TEL', phase: 'Telecommunications Installation', discipline: 'Telecommunications', type: 'task', originalDuration: 80, predecessors: [fs('A4130'), fs('A5010')], weight: 20, location: 'Guideway' },
  { id: 'A7010', name: 'Station telecom (CCTV, PA/PIS, access control) — NE1', nameAr: 'اتصالات المحطة (CCTV والإعلانات والتحكم بالدخول) — NE1', responsible: 'TEL', wbs: 'RMNE.07.TEL', phase: 'Telecommunications Installation', discipline: 'Telecommunications', type: 'task', originalDuration: 50, predecessors: [fs('A4100'), fs('A5010')], weight: 12, location: 'NE1' },
  { id: 'A7020', name: 'Station telecom (CCTV, PA/PIS, access control) — NE2', nameAr: 'اتصالات المحطة (CCTV والإعلانات والتحكم بالدخول) — NE2', responsible: 'TEL', wbs: 'RMNE.07.TEL', phase: 'Telecommunications Installation', discipline: 'Telecommunications', type: 'task', originalDuration: 50, predecessors: [fs('A4110'), fs('A5010')], weight: 12, location: 'NE2' },
  { id: 'A7030', name: 'Station telecom (CCTV, PA/PIS, access control) — NE3', nameAr: 'اتصالات المحطة (CCTV والإعلانات والتحكم بالدخول) — NE3', responsible: 'TEL', wbs: 'RMNE.07.TEL', phase: 'Telecommunications Installation', discipline: 'Telecommunications', type: 'task', originalDuration: 50, predecessors: [fs('A4120'), fs('A5010')], weight: 14, location: 'NE3' },

  /* 8 — SCADA INSTALLATION */
  { id: 'A8000', name: 'SCADA RTUs & field devices — all stations', nameAr: 'وحدات سكادا الطرفية والأجهزة الميدانية — جميع المحطات', responsible: 'SCADA', wbs: 'RMNE.08.SCD', phase: 'SCADA Installation', discipline: 'SCADA', type: 'task', originalDuration: 70, predecessors: [fs('A4100'), fs('A4110'), fs('A4120'), fs('A5020')], weight: 15 },
  { id: 'A8010', name: 'OCC SCADA servers & HMI installation', nameAr: 'تركيب خوادم سكادا وشاشات التشغيل في مركز التحكم', responsible: 'SCADA', wbs: 'RMNE.08.SCD', phase: 'SCADA Installation', discipline: 'SCADA', type: 'task', originalDuration: 40, predecessors: [fs('A5020')], weight: 8, location: 'OCC' },

  /* 9 — PSD INSTALLATION */
  { id: 'A9000', name: 'PSD installation — NE1 platforms', nameAr: 'تركيب أبواب الأرصفة — NE1', responsible: 'PSD', wbs: 'RMNE.09.PSD', phase: 'PSD Installation', discipline: 'PSD', type: 'task', originalDuration: 60, predecessors: [fs('A4100'), fs('A5030')], weight: 20, location: 'NE1' },
  { id: 'A9010', name: 'PSD installation — NE2 platforms', nameAr: 'تركيب أبواب الأرصفة — NE2', responsible: 'PSD', wbs: 'RMNE.09.PSD', phase: 'PSD Installation', discipline: 'PSD', type: 'task', originalDuration: 60, predecessors: [fs('A4110'), fs('A5030')], weight: 20, location: 'NE2' },
  { id: 'A9020', name: 'PSD installation — NE3 platforms', nameAr: 'تركيب أبواب الأرصفة — NE3', responsible: 'PSD', wbs: 'RMNE.09.PSD', phase: 'PSD Installation', discipline: 'PSD', type: 'task', originalDuration: 60, predecessors: [fs('A4120'), fs('A5030'), fs('A9000', 0, 'preferential', 'Single PSD installation team: NE1 then NE3')], weight: 22, location: 'NE3' },

  /* 10 — POWER SUPPLY INTEGRATION */
  { id: 'A10000', name: 'Traction substations installation (TSS-N1, TSS-N2)', nameAr: 'تركيب محطات طاقة الجر الفرعية (TSS-N1 وTSS-N2)', responsible: 'PWR', wbs: 'RMNE.10.PWR', phase: 'Power Supply Integration', discipline: 'Power Supply', type: 'task', originalDuration: 100, predecessors: [fs('A4130'), fs('A5040')], weight: 40 },
  { id: 'A10010', name: 'Third rail & traction cabling', nameAr: 'السكة الثالثة وكابلات الجر', responsible: 'PWR', wbs: 'RMNE.10.PWR', phase: 'Power Supply Integration', discipline: 'Power Supply', type: 'task', originalDuration: 90, predecessors: [fs('A3040'), fs('A5040')], weight: 35, location: 'Guideway' },
  { id: 'A10020', name: 'Traction power energization & testing', nameAr: 'تشغيل واختبار طاقة الجر', responsible: 'PWR', wbs: 'RMNE.10.PWR', phase: 'Power Supply Integration', discipline: 'Power Supply', type: 'task', originalDuration: 20, predecessors: [fs('A10000'), fs('A10010')], weight: 10 },
  { id: 'A10030', name: 'Station auxiliary power energization', nameAr: 'تشغيل الطاقة المساعدة للمحطات', responsible: 'PWR', wbs: 'RMNE.10.PWR', phase: 'Power Supply Integration', discipline: 'Power Supply', type: 'task', originalDuration: 20, predecessors: [fs('A10000'), fs('M4900')], weight: 8 },
  { id: 'M10900', name: 'Power-On: traction system energized', nameAr: 'تشغيل الطاقة: تغذية نظام الجر', responsible: 'PWR', wbs: 'RMNE.10.PWR', phase: 'Power Supply Integration', discipline: 'Power Supply', type: 'milestone', originalDuration: 0, predecessors: [fs('A10020')], weight: 0, keyMilestone: true },

  /* 11 — SYSTEMS INTEGRATION */
  { id: 'A11000', name: 'Signalling post-installation static tests', nameAr: 'الاختبارات الساكنة للإشارات بعد التركيب', responsible: 'SIG', wbs: 'RMNE.11.INT', phase: 'Systems Integration', discipline: 'Signalling', type: 'task', originalDuration: 40, predecessors: [fs('A6000'), fs('A6010'), fs('A6020'), fs('A6030')], weight: 15 },
  { id: 'A11010', name: 'Telecom & SCADA integration with OCC', nameAr: 'تكامل الاتصالات وسكادا مع مركز التحكم', responsible: 'SYS', wbs: 'RMNE.11.INT', phase: 'Systems Integration', discipline: 'Systems', type: 'task', originalDuration: 45, predecessors: [fs('A7000'), fs('A7010'), fs('A7020'), fs('A7030'), fs('A8000'), fs('A8010'), fs('A2080')], weight: 15 },
  { id: 'A11020', name: 'PSD–signalling door-control interface integration', nameAr: 'تكامل واجهة التحكم بين أبواب الأرصفة والإشارات', responsible: 'SYS', wbs: 'RMNE.11.INT', phase: 'Systems Integration', discipline: 'Systems', type: 'task', originalDuration: 30, predecessors: [fs('A9000'), fs('A9010'), fs('A9020'), fs('A11000')], weight: 12 },

  /* 12 — TESTING AND COMMISSIONING */
  { id: 'A12000', name: 'CBTC dynamic testing on the NE section', nameAr: 'الاختبار الديناميكي لنظام CBTC على القطاع الشمالي', responsible: 'TC', wbs: 'RMNE.12.TC', phase: 'Testing and Commissioning', discipline: 'Testing and Commissioning', type: 'task', originalDuration: 60, predecessors: [fs('A11000'), fs('M10900')], weight: 25 },
  { id: 'A12010', name: 'Integrated systems testing (IST)', nameAr: 'اختبار تكامل الأنظمة (IST)', responsible: 'TC', wbs: 'RMNE.12.TC', phase: 'Testing and Commissioning', discipline: 'Testing and Commissioning', type: 'task', originalDuration: 50, predecessors: [fs('A12000'), fs('A11010'), fs('A11020'), fs('A10030')], weight: 30 },
  { id: 'M12900', name: 'Integrated systems testing complete', nameAr: 'اكتمال اختبار تكامل الأنظمة', responsible: 'TC', wbs: 'RMNE.12.TC', phase: 'Testing and Commissioning', discipline: 'Testing and Commissioning', type: 'milestone', originalDuration: 0, predecessors: [fs('A12010')], weight: 0, keyMilestone: true },

  /* 13 — TRIAL RUNNING */
  { id: 'A13000', name: 'Trial running (timetable operation, no passengers)', nameAr: 'التشغيل التجريبي (جدول تشغيل بدون ركاب)', responsible: 'TC', wbs: 'RMNE.13.TR', phase: 'Trial Running', discipline: 'Testing and Commissioning', type: 'task', originalDuration: 60, predecessors: [fs('M12900')], weight: 18 },
  { id: 'M13010', name: 'Trial running complete', nameAr: 'اكتمال التشغيل التجريبي', responsible: 'TC', wbs: 'RMNE.13.TR', phase: 'Trial Running', discipline: 'Testing and Commissioning', type: 'milestone', originalDuration: 0, predecessors: [fs('A13000')], weight: 0, keyMilestone: true },

  /* 14 — OPERATIONAL READINESS */
  { id: 'A14000', name: 'Operations & maintenance staff training', nameAr: 'تدريب طاقم التشغيل والصيانة', responsible: 'OPS', wbs: 'RMNE.14.OR', phase: 'Operational Readiness', discipline: 'Systems', type: 'task', originalDuration: 60, predecessors: [fs('A11010')], weight: 8 },
  { id: 'A14010', name: 'Safety case submission & regulatory approval', nameAr: 'تقديم حالة السلامة والحصول على الموافقة التنظيمية', responsible: 'OPS', wbs: 'RMNE.14.OR', phase: 'Operational Readiness', discipline: 'Systems', type: 'task', originalDuration: 40, predecessors: [ss('A13000', 30), fs('A14000')], weight: 8 },
  { id: 'M14020', name: 'Revenue Service Readiness (project completion)', nameAr: 'جاهزية الخدمة التجارية (اكتمال المشروع)', responsible: 'PMC', wbs: 'RMNE.14.OR', phase: 'Operational Readiness', discipline: 'Project Management', type: 'milestone', originalDuration: 0, predecessors: [fs('M13010'), fs('A14010')], weight: 0, keyMilestone: true },
];

/**
 * Progress status as at the data date (29 Nov 2026).
 * reportedPct  — contractor-reported percent complete (monthly progress report)
 * physicalPct  — independently verified physical percent (measured & inspected)
 * remaining    — planner's remaining duration (working days) in the statused schedule
 */
const PROGRESS: Record<string, { as?: string; af?: string; rep: number; phy: number; rem?: number }> = {
  M1000: { as: '2024-03-03', af: '2024-03-03', rep: 100, phy: 100 },
  A1010: { as: '2024-03-03', af: '2024-05-12', rep: 100, phy: 100 },
  A1020: { as: '2024-03-03', af: '2024-04-25', rep: 100, phy: 100 },
  A2000: { as: '2024-04-28', af: '2024-12-05', rep: 100, phy: 100 },
  A2010: { as: '2024-04-28', af: '2024-08-22', rep: 100, phy: 100 },
  A2020: { as: '2024-08-25', af: '2025-05-14', rep: 100, phy: 100 },
  A2030: { as: '2025-05-15', af: '2025-09-11', rep: 100, phy: 100 }, // 3 review cycles — approved at Rev C
  A2040: { as: '2024-08-25', af: '2025-02-20', rep: 100, phy: 100 },
  A2050: { as: '2024-08-25', af: '2024-12-19', rep: 100, phy: 100 },
  A2060: { as: '2024-12-08', af: '2025-03-20', rep: 100, phy: 100 },
  A2070: { as: '2024-08-25', af: '2025-01-08', rep: 100, phy: 100 },
  A2080: { as: '2025-05-15', rep: 85, phy: 70, rem: 15 }, // ICD freeze held open by PSD–signalling door-control interface
  A3000: { as: '2024-08-04', af: '2026-02-15', rep: 100, phy: 100 },
  A3010: { as: '2024-12-08', af: '2026-02-05', rep: 100, phy: 100 },
  A3020: { as: '2024-12-15', af: '2026-04-02', rep: 100, phy: 100 },
  A3030: { as: '2024-12-08', af: '2026-03-19', rep: 100, phy: 100 },
  A3040: { as: '2026-03-10', af: '2026-11-12', rep: 100, phy: 100 },
  A4000: { as: '2026-02-08', af: '2026-10-27', rep: 100, phy: 100 },
  A4010: { as: '2026-04-05', rep: 92, phy: 70, rem: 12 }, // NE2: roof waterproofing rework, MEP first fix incomplete in equipment rooms
  A4020: { as: '2026-03-22', rep: 90, phy: 86, rem: 22 },
  A4100: { as: '2026-10-28', af: '2026-11-19', rep: 100, phy: 100 },
  A4130: { as: '2026-07-05', af: '2026-07-16', rep: 100, phy: 100 },
  A5000: { as: '2025-09-14', af: '2026-06-25', rep: 100, phy: 100 },
  A5005: { as: '2025-09-21', rep: 85, phy: 83, rem: 45 }, // FAT for NE2/NE3 interlocking not yet passed
  A5010: { as: '2025-02-23', af: '2025-10-30', rep: 100, phy: 100 },
  A5020: { as: '2024-12-22', af: '2025-07-10', rep: 100, phy: 100 },
  A5030: { as: '2025-03-30', af: '2026-02-12', rep: 100, phy: 100 }, // delivered — acceptance held by NCR
  A5040: { as: '2024-12-29', af: '2026-01-20', rep: 100, phy: 100 },
  A6000: { as: '2026-07-12', rep: 85, phy: 76, rem: 25 },
  A6010: { as: '2026-11-22', rep: 10, phy: 5, rem: 38 },
  A7000: { as: '2026-07-12', af: '2026-11-05', rep: 100, phy: 100 },
  A7010: { as: '2026-11-23', rep: 8, phy: 6, rem: 46 },
  A8010: { as: '2025-08-03', af: '2025-10-02', rep: 100, phy: 100 },
  A10000: { as: '2026-07-19', rep: 88, phy: 80, rem: 20 },
  A10010: { as: '2026-11-15', rep: 12, phy: 9, rem: 80 },
};

export const ACTIVITIES: Activity[] = seed.map((s) => {
  const p = PROGRESS[s.id];
  return {
    ...s,
    actualStart: p?.as,
    actualFinish: p?.af,
    reportedPct: p?.rep ?? 0,
    physicalPct: p?.phy ?? 0,
    remainingDuration: p?.af ? 0 : (p?.rem ?? s.originalDuration),
  };
});

export const KEY_MILESTONES = ACTIVITIES.filter((a) => a.keyMilestone).map((a) => a.id);
