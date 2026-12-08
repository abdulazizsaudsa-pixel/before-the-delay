import type { InterfaceItem, ProcurementPackage, ReadinessItem } from '@/types';

/**
 * ILLUSTRATIVE, FICTIONAL constraint registers for the demonstration project.
 * These registers are where "hidden" schedule risk usually lives: they are kept
 * outside the programme, so the programme can look healthy while the conditions
 * needed to execute it are not in place. Here they are linked to the activities
 * they affect and fed into the forecast network.
 */


export const PROCUREMENT: ProcurementPackage[] = [
  {
    id: 'PRC-SIG-01', package: 'Signalling Lot 1', packageAr: 'الإشارات — الدفعة 1',
    description: 'CBTC wayside equipment, axle counters, NE1 interlocking cabinets', descriptionAr: 'معدات CBTC على المسار، عدّادات المحاور، خزائن التشابك لمحطة NE1',
    discipline: 'Signalling', supplyActivity: 'A5000', installActivities: ['A6000', 'A6010'],
    plannedDelivery: '2026-05-10', forecastDelivery: '2026-06-25', actualDelivery: '2026-06-25',
    inspection: 'Passed', acceptance: 'Accepted', approvalStatus: 'Approved', owner: 'PROC', stagingDays: 5, acceptanceDaysRemaining: 0,
    notes: 'Delivered six weeks late after the Rev C design approval; absorbed by float.', notesAr: 'وصلت متأخرة ستة أسابيع بعد اعتماد التصميم (المراجعة C)، وامتصّ الفائض الزمني التأخير.',
  },
  {
    id: 'PRC-SIG-02', package: 'Signalling Lot 2', packageAr: 'الإشارات — الدفعة 2',
    description: 'NE2/NE3 interlocking cabinets, object controllers, equipment-room racks', descriptionAr: 'خزائن التشابك ووحدات التحكم وحوامل غرف المعدات لمحطتي NE2 وNE3',
    discipline: 'Signalling', supplyActivity: 'A5005', installActivities: ['A6020', 'A6030'],
    plannedDelivery: '2026-07-02', forecastDelivery: '2027-02-04',
    inspection: 'Inspection Scheduled', acceptance: 'Not Delivered', approvalStatus: 'Approved', owner: 'PROC', stagingDays: 5, acceptanceDaysRemaining: 10,
    notes: 'Factory acceptance test rescheduled twice; manufacturer reports 85% complete, verified 83%.', notesAr: 'أُعيدت جدولة اختبار القبول في المصنع مرتين؛ يفيد المصنّع بإنجاز 85% والمتحقق منه 83%.',
  },
  {
    id: 'PRC-TEL-01', package: 'Telecom Systems', packageAr: 'أنظمة الاتصالات',
    description: 'Fibre backbone, TETRA radio, CCTV, PA/PIS, access control hardware', descriptionAr: 'الألياف البصرية، راديو TETRA، الكاميرات، الإعلانات ومعلومات الركاب، التحكم بالدخول',
    discipline: 'Telecommunications', supplyActivity: 'A5010', installActivities: ['A7000', 'A7010', 'A7020', 'A7030'],
    plannedDelivery: '2025-10-20', forecastDelivery: '2025-10-30', actualDelivery: '2025-10-30',
    inspection: 'Passed', acceptance: 'Accepted', approvalStatus: 'Approved', owner: 'PROC', stagingDays: 5, acceptanceDaysRemaining: 0,
    notes: 'Held in bonded warehouse; storage period extended.', notesAr: 'مخزّنة في مستودع جمركي؛ مُدّدت فترة التخزين.',
  },
  {
    id: 'PRC-SCD-01', package: 'SCADA Hardware', packageAr: 'أجهزة سكادا',
    description: 'OCC servers, HMI workstations, station RTUs and field devices', descriptionAr: 'خوادم مركز التحكم، محطات التشغيل، الوحدات الطرفية والأجهزة الميدانية',
    discipline: 'SCADA', supplyActivity: 'A5020', installActivities: ['A8000', 'A8010'],
    plannedDelivery: '2025-06-29', forecastDelivery: '2025-07-10', actualDelivery: '2025-07-10',
    inspection: 'Passed', acceptance: 'Accepted', approvalStatus: 'Approved', owner: 'PROC', stagingDays: 5, acceptanceDaysRemaining: 0,
    notes: '', notesAr: '',
  },
  {
    id: 'PRC-PSD-01', package: 'Platform Screen Doors', packageAr: 'أبواب الأرصفة',
    description: 'PSD panels, door control units and PSD central interface panels', descriptionAr: 'ألواح أبواب الأرصفة ووحدات التحكم بالأبواب ولوحات الواجهة المركزية',
    discipline: 'PSD', supplyActivity: 'A5030', installActivities: ['A9000', 'A9010', 'A9020'],
    plannedDelivery: '2026-01-12', forecastDelivery: '2026-02-12', actualDelivery: '2026-02-12',
    inspection: 'NCR Raised', acceptance: 'Pending Acceptance', approvalStatus: 'Approved with comments', owner: 'PSD', stagingDays: 5, acceptanceDaysRemaining: 30,
    notes: 'NCR-PSD-031: door control unit failed EMC test. Supplier has identified the root cause (filter board); replacement boards in production.',
    notesAr: 'تقرير عدم المطابقة NCR-PSD-031: فشل وحدة التحكم بالأبواب في اختبار التوافق الكهرومغناطيسي. حدّد المورّد السبب (لوحة الفلتر) واللوحات البديلة قيد التصنيع.',
  },
  {
    id: 'PRC-PWR-01', package: 'Traction Power Equipment', packageAr: 'معدات طاقة الجر',
    description: 'Transformer-rectifier units, 33 kV and 750 V DC switchgear', descriptionAr: 'وحدات المحولات والمقوّمات، ومفاتيح 33 ك.ف و750 ف تيار مستمر',
    discipline: 'Power Supply', supplyActivity: 'A5040', installActivities: ['A10000', 'A10010'],
    plannedDelivery: '2025-12-01', forecastDelivery: '2026-01-20', actualDelivery: '2026-01-20',
    inspection: 'Passed', acceptance: 'Accepted', approvalStatus: 'Approved', owner: 'PROC', stagingDays: 5, acceptanceDaysRemaining: 0,
    notes: '', notesAr: '',
  },
  {
    id: 'PRC-PWR-02', package: 'Protection & Energization Kit', packageAr: 'معدات الحماية والتشغيل',
    description: 'Protection relays, power SCADA gateways and energization test sets', descriptionAr: 'مرحّلات الحماية وبوابات سكادا الطاقة وأجهزة اختبار التشغيل',
    discipline: 'Power Supply', supplyActivity: 'A5040', installActivities: ['A10020'],
    plannedDelivery: '2026-12-01', forecastDelivery: '2027-01-31',
    inspection: 'Not Inspected', acceptance: 'Not Delivered', approvalStatus: 'Under review', owner: 'PWR', stagingDays: 5, acceptanceDaysRemaining: 5,
    notes: 'Supplier capacity constraint; slip currently within float.', notesAr: 'قيود في طاقة المورّد الإنتاجية؛ التأخير حالياً ضمن الفائض الزمني.',
  },
];

/** Supporting facts used by recovery-option prerequisite checks (traceable flags). */
export const FACTS = {
  ncrRootCauseIdentified: true, // NCR-PSD-031 root cause confirmed by supplier report
  staticTestProceduresApproved: true, // signalling static test procedures approved (Rev 1)
  lot2FatPassed: false, // PRC-SIG-02 factory acceptance test not yet passed
  ne2TemporaryProtectionAvailable: true, // dust screens and temporary cooling units available from NE1
};

export const INTERFACES: InterfaceItem[] = [
  {
    id: 'IF-001', description: 'NE2 equipment rooms — HVAC commissioned and dust-free certification', descriptionAr: 'غرف معدات NE2 — تشغيل التكييف وشهادة خلو الغرف من الغبار',
    disciplines: ['Architectural', 'Signalling', 'Telecommunications'], owner: 'CIVIL',
    providingParty: 'CIVIL', receivingParty: 'SYS',
    requiredInformation: 'Room condition certificates: dust-free, HVAC running, secure access, permanent power', requiredInformationAr: 'شهادات حالة الغرف: خالية من الغبار، التكييف يعمل، دخول آمن، طاقة دائمة',
    status: 'Open', requiredBy: '2026-12-20', forecastResolution: '2027-02-04',
    affectedActivities: ['A4110'], blocksStart: true,
    notes: 'Linked to RI-01 roof rework above the signalling and telecom rooms.', notesAr: 'مرتبط بالبند RI-01 لإعادة أعمال السقف فوق غرف الإشارات والاتصالات.',
  },
  {
    id: 'IF-002', description: 'PSD ↔ signalling door-control interface (ICD-PSD-SIG Rev B)', descriptionAr: 'واجهة التحكم بالأبواب بين أبواب الأرصفة والإشارات (ICD-PSD-SIG المراجعة B)',
    disciplines: ['PSD', 'Signalling', 'Systems'], owner: 'SYS',
    providingParty: 'PSD', receivingParty: 'SIG',
    requiredInformation: 'Door open/close command timing, closed-and-locked proving, failure modes', requiredInformationAr: 'توقيت أوامر فتح وإغلاق الأبواب، إثبات الإغلاق والقفل، أنماط الأعطال',
    status: 'In Review', requiredBy: '2027-03-01', forecastResolution: '2027-04-15',
    affectedActivities: ['A2080', 'A11020'], blocksStart: true,
    notes: 'Third comment cycle; depends on timing of the PSD replacement boards.', notesAr: 'الدورة الثالثة من الملاحظات؛ تعتمد على توقيت لوحات أبواب الأرصفة البديلة.',
  },
  {
    id: 'IF-003', description: 'OCC SCADA ↔ telecom data network IP addressing and VLAN plan', descriptionAr: 'عناوين الشبكة وخطة VLAN بين سكادا مركز التحكم وشبكة الاتصالات',
    disciplines: ['SCADA', 'Telecommunications'], owner: 'SYS',
    providingParty: 'TEL', receivingParty: 'SCADA',
    requiredInformation: 'IP schema, VLAN plan, firewall rules', requiredInformationAr: 'مخطط العناوين، خطة VLAN، قواعد الجدار الناري',
    status: 'Agreed', requiredBy: '2027-03-15', forecastResolution: '2026-12-15',
    affectedActivities: ['A11010'], blocksStart: true, notes: '', notesAr: '',
  },
  {
    id: 'IF-004', description: 'Traction power ↔ SCADA points list and protocol mapping (IEC 61850)', descriptionAr: 'قائمة نقاط وربط بروتوكول طاقة الجر مع سكادا (IEC 61850)',
    disciplines: ['Power Supply', 'SCADA'], owner: 'PWR',
    providingParty: 'PWR', receivingParty: 'SCADA',
    requiredInformation: 'Signal list, protection relay data model, alarm priorities', requiredInformationAr: 'قائمة الإشارات، نموذج بيانات مرحّلات الحماية، أولويات الإنذارات',
    status: 'Open', requiredBy: '2027-02-15', forecastResolution: '2027-03-30',
    affectedActivities: ['A10020'], blocksStart: true,
    notes: 'Energization cannot be witnessed without remote monitoring.', notesAr: 'لا يمكن شهادة التشغيل دون المراقبة عن بُعد.',
  },
  {
    id: 'IF-005', description: 'NE3 platform-edge as-built survey for PSD setting-out', descriptionAr: 'مسح حافة الرصيف كما نُفّذ في NE3 لتوقيع أبواب الأرصفة',
    disciplines: ['Civil', 'PSD'], owner: 'CIVIL',
    providingParty: 'CIVIL', receivingParty: 'PSD',
    requiredInformation: 'As-built platform-edge levels and offsets', requiredInformationAr: 'مناسيب وإزاحات حافة الرصيف كما نُفّذت',
    status: 'Open', requiredBy: '2027-01-31', forecastResolution: '2027-01-20',
    affectedActivities: ['A9020'], blocksStart: true, notes: '', notesAr: '',
  },
  {
    id: 'IF-006', description: 'Wayside CBTC ↔ on-board CBTC data exchange (test train availability)', descriptionAr: 'تبادل البيانات بين CBTC على المسار وعلى القطار (توفر قطار الاختبار)',
    disciplines: ['Signalling', 'Testing and Commissioning'], owner: 'SIG',
    providingParty: 'TC', receivingParty: 'SIG',
    requiredInformation: 'On-board configuration data, test train allocation plan', requiredInformationAr: 'بيانات إعداد المعدات على القطار وخطة تخصيص قطار الاختبار',
    status: 'Agreed', requiredBy: '2027-05-01', forecastResolution: '2027-04-20',
    affectedActivities: ['A12000'], blocksStart: true, notes: '', notesAr: '',
  },
];

/**
 * Register items for the four categories maintained directly by the planning team.
 * status: Ready (cleared) · Pending (open, expected to clear) · Blocked (cannot proceed).
 * dueDate = forecast date the constraint is cleared. Open items become
 * start-no-earlier-than constraints on the activities they affect.
 */
export const READINESS_ITEMS: ReadinessItem[] = [
  {
    id: 'RI-01', category: 'Site handover', activityIds: ['A4110', 'A6020', 'A7020', 'A9010'], location: 'NE2',
    description: 'NE2 roof waterproofing rework above the signalling and telecom rooms — rooms not dust-free', descriptionAr: 'إعادة عزل سقف NE2 فوق غرف الإشارات والاتصالات — الغرف غير خالية من الغبار',
    status: 'Blocked', owner: 'CIVIL', dueDate: '2027-01-28', comments: 'Water ingress found during MEP first fix; 3 of 7 roof bays reworked.',
  },
  {
    id: 'RI-02', category: 'Permits and access', activityIds: ['A9020'], location: 'NE3',
    description: 'NE3 municipal road-diversion permit for crane access to platform level', descriptionAr: 'تصريح تحويل الطريق من الأمانة لوصول الرافعة إلى منسوب الرصيف في NE3',
    status: 'Pending', owner: 'MUNI', dueDate: '2027-02-10', comments: 'Resubmitted with revised traffic management plan.',
  },
  {
    id: 'RI-03', category: 'Approved drawings', activityIds: ['A9020'], location: 'NE3',
    description: 'NE3 platform-edge modification for PSD (design change notice DCN-014) awaiting Engineer approval', descriptionAr: 'تعديل حافة الرصيف في NE3 لأبواب الأرصفة (إشعار تغيير التصميم DCN-014) بانتظار اعتماد المهندس',
    status: 'Blocked', owner: 'ENG', dueDate: '2027-03-15', comments: 'As-built edge outside PSD tolerance at 4 bays.',
  },
  {
    id: 'RI-04', category: 'Approved drawings', activityIds: ['A10020'], location: 'Guideway',
    description: 'TSS-N2 earthing and bonding design revision', descriptionAr: 'مراجعة تصميم التأريض والربط لمحطة TSS-N2',
    status: 'Pending', owner: 'ENG', dueDate: '2027-01-15', comments: '',
  },
  {
    id: 'RI-05', category: 'Site handover', activityIds: ['A4100'], location: 'NE1',
    description: 'NE1 handover snag list (34 items) close-out', descriptionAr: 'إغلاق قائمة ملاحظات تسليم NE1 (34 بنداً)',
    status: 'Ready', owner: 'CIVIL', dueDate: '2026-11-19', comments: 'Closed at joint inspection on 19 Nov 2026.',
  },
  {
    id: 'RI-06', category: 'Permits and access', activityIds: ['A6000', 'A10010'], location: 'Guideway',
    description: 'Guideway km 4.1–5.3 shared with viaduct parapet remedial works (night possessions only)', descriptionAr: 'المسار من كم 4.1 إلى 5.3 مشترك مع أعمال إصلاح حواجز الجسر (العمل ليلاً فقط)',
    status: 'Pending', owner: 'CIVIL', dueDate: '2026-12-24', comments: 'Systems crews limited to night possessions in this zone.',
  },
  {
    id: 'RI-07', category: 'Approved drawings', activityIds: ['A6020'], location: 'NE2',
    description: 'NE2 signalling equipment-room layout shop drawings (Rev 2)', descriptionAr: 'المخططات التنفيذية لتوزيع غرفة معدات الإشارات في NE2 (المراجعة 2)',
    status: 'Pending', owner: 'SIG', dueDate: '2027-01-10', comments: 'Resubmitted 22 Nov 2026.',
  },
  {
    id: 'RI-08', category: 'Resource availability', activityIds: ['A6030'], location: 'NE3',
    description: 'Second signalling installation crew — committed elsewhere until mid-February', descriptionAr: 'فريق تركيب الإشارات الثاني — مرتبط بعمل آخر حتى منتصف فبراير',
    status: 'Pending', owner: 'SIG', dueDate: '2027-02-15', comments: 'Needed only if NE2 and NE3 rooms are installed in parallel.',
  },
  {
    id: 'RI-09', category: 'Resource availability', activityIds: ['A9010'], location: 'NE2',
    description: 'PSD installation team — single team mobilised for NE1, second team not yet contracted', descriptionAr: 'فريق تركيب أبواب الأرصفة — فريق واحد معبّأ لمحطة NE1 والفريق الثاني لم يُتعاقد معه بعد',
    status: 'Pending', owner: 'PSD', dueDate: '2027-01-20', comments: '',
  },
  {
    id: 'RI-10', category: 'Permits and access', activityIds: ['A11010'], location: 'OCC',
    description: 'OCC security clearance and access permits for integration staff', descriptionAr: 'التصاريح الأمنية والدخول لفريق التكامل في مركز التحكم',
    status: 'Ready', owner: 'SYS', dueDate: '2026-11-10', comments: '',
  },
  {
    id: 'RI-11', category: 'Approved drawings', activityIds: ['A12010'], location: 'OCC',
    description: 'Integrated systems test procedures — Engineer approval', descriptionAr: 'إجراءات اختبار تكامل الأنظمة — اعتماد المهندس',
    status: 'Pending', owner: 'TC', dueDate: '2027-08-30', comments: '',
  },
  {
    id: 'RI-12', category: 'Resource availability', activityIds: ['A12000'], location: 'Guideway',
    description: 'Test train and driver allocation for CBTC dynamic testing', descriptionAr: 'تخصيص قطار الاختبار والسائقين للاختبار الديناميكي لنظام CBTC',
    status: 'Pending', owner: 'TC', dueDate: '2027-06-01', comments: '',
  },
];
