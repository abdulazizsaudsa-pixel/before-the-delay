import type { InterfaceItem, ProcurementPackage, SiteConstraint } from '@/types';

/**
 * FICTIONAL constraint registers for the demonstration project.
 * These registers are where "hidden" schedule risk lives: they are normally
 * maintained outside the P6 programme, so the programme can look healthy
 * while the conditions needed to execute it are not in place.
 */

export const PROCUREMENT: ProcurementPackage[] = [
  {
    id: 'PRC-SIG-01', package: 'Signalling Lot 1', description: 'CBTC wayside equipment, axle counters, NE1 interlocking cabinets',
    discipline: 'Signalling', supplyActivity: 'A5000', installActivities: ['A6000', 'A6010'],
    plannedDelivery: '2026-05-10', forecastDelivery: '2026-06-25', actualDelivery: '2026-06-25',
    inspection: 'Passed', acceptance: 'Accepted', stagingDays: 5, acceptanceDaysRemaining: 0,
    notes: 'Delivered 6 weeks late following the Rev C design approval; absorbed by float.',
  },
  {
    id: 'PRC-SIG-02', package: 'Signalling Lot 2', description: 'NE2/NE3 interlocking cabinets, object controllers, equipment-room racks',
    discipline: 'Signalling', supplyActivity: 'A5005', installActivities: ['A6020', 'A6030'],
    plannedDelivery: '2026-07-02', forecastDelivery: '2027-02-04',
    inspection: 'Inspection Scheduled', acceptance: 'Not Delivered', stagingDays: 5, acceptanceDaysRemaining: 10,
    notes: 'Factory acceptance test (FAT) rescheduled twice; manufacturer reports 85% complete, verified 83%.',
  },
  {
    id: 'PRC-TEL-01', package: 'Telecom Systems', description: 'Fibre backbone, TETRA radio, CCTV, PA/PIS, access control hardware',
    discipline: 'Telecommunications', supplyActivity: 'A5010', installActivities: ['A7000', 'A7010', 'A7020', 'A7030'],
    plannedDelivery: '2025-10-20', forecastDelivery: '2025-10-30', actualDelivery: '2025-10-30',
    inspection: 'Passed', acceptance: 'Accepted', stagingDays: 5, acceptanceDaysRemaining: 0,
    notes: 'Stored in bonded warehouse; storage period extended.',
  },
  {
    id: 'PRC-SCD-01', package: 'SCADA Hardware', description: 'OCC servers, HMI workstations, station RTUs and field devices',
    discipline: 'SCADA', supplyActivity: 'A5020', installActivities: ['A8000', 'A8010'],
    plannedDelivery: '2025-06-29', forecastDelivery: '2025-07-10', actualDelivery: '2025-07-10',
    inspection: 'Passed', acceptance: 'Accepted', stagingDays: 5, acceptanceDaysRemaining: 0,
    notes: '',
  },
  {
    id: 'PRC-PSD-01', package: 'Platform Screen Doors', description: 'PSD panels, door controllers (DCU) and PSD central interface panels',
    discipline: 'PSD', supplyActivity: 'A5030', installActivities: ['A9000', 'A9010', 'A9020'],
    plannedDelivery: '2026-01-12', forecastDelivery: '2026-02-12', actualDelivery: '2026-02-12',
    inspection: 'NCR Raised', acceptance: 'Pending Acceptance', stagingDays: 5, acceptanceDaysRemaining: 30,
    notes: 'NCR-PSD-031: door controller EMC test failure. Supplier root cause identified (filter board); replacement boards in production.',
  },
  {
    id: 'PRC-PWR-01', package: 'Traction Power Equipment', description: 'Transformer-rectifier units, 33 kV and 750 V DC switchgear',
    discipline: 'Power Supply', supplyActivity: 'A5040', installActivities: ['A10000', 'A10010'],
    plannedDelivery: '2025-12-01', forecastDelivery: '2026-01-20', actualDelivery: '2026-01-20',
    inspection: 'Passed', acceptance: 'Accepted', stagingDays: 5, acceptanceDaysRemaining: 0,
    notes: '',
  },
  {
    id: 'PRC-PWR-02', package: 'Protection & Energization Kit', description: 'Protection relays, power SCADA gateways and energization test sets',
    discipline: 'Power Supply', supplyActivity: 'A5040', installActivities: ['A10020'],
    plannedDelivery: '2026-12-01', forecastDelivery: '2027-01-31',
    inspection: 'Not Inspected', acceptance: 'Not Delivered', stagingDays: 5, acceptanceDaysRemaining: 5,
    notes: 'Supplier capacity constraint; slip currently within float.',
  },
];

/** Supplementary facts used by recovery-measure prerequisite checks (traceable flags). */
export const FACTS = {
  ncrRootCauseIdentified: true, // NCR-PSD-031 root cause confirmed by supplier report
  staticTestProceduresApproved: true, // signalling static test procedures approved (Rev 1)
  lot2FatPassed: false, // PRC-SIG-02 factory acceptance test not yet passed
  ne2TemporaryProtectionAvailable: true, // dust screens & temporary cooling units available from NE1
};

export const INTERFACES: InterfaceItem[] = [
  {
    id: 'IF-001', description: 'NE2 equipment rooms — HVAC commissioned and dust-free certification',
    disciplines: ['Architectural', 'Signalling', 'Telecommunications'],
    providingParty: 'Civil / Architectural (Station NE2)', receivingParty: 'Systems (Signalling, Telecom, PSD)',
    requiredInformation: 'Room condition certificates: dust-free, HVAC operating, secure access, permanent power',
    status: 'Open', requiredBy: '2026-12-20', forecastResolution: '2027-02-04',
    affectedActivities: ['A4110'], blocksStart: true,
    notes: 'Linked to SC-01 roof waterproofing rework above SER/TER rooms.',
  },
  {
    id: 'IF-002', description: 'PSD ↔ Signalling door-control interface (ICD-PSD-SIG Rev B)',
    disciplines: ['PSD', 'Signalling', 'Systems'],
    providingParty: 'PSD supplier', receivingParty: 'Signalling (CBTC) supplier',
    requiredInformation: 'Door open/close command timing, PSD closed-and-locked proving, failure modes',
    status: 'In Review', requiredBy: '2027-03-01', forecastResolution: '2027-04-15',
    affectedActivities: ['A2080', 'A11020'], blocksStart: true,
    notes: 'Third comment cycle; dependent on PSD DCU replacement board timing.',
  },
  {
    id: 'IF-003', description: 'OCC SCADA ↔ Telecom data network IP addressing & VLAN plan',
    disciplines: ['SCADA', 'Telecommunications'],
    providingParty: 'Telecom', receivingParty: 'SCADA',
    requiredInformation: 'IP schema, VLAN plan, firewall rules',
    status: 'Agreed', requiredBy: '2027-03-15', forecastResolution: '2026-12-15',
    affectedActivities: ['A11010'], blocksStart: true, notes: '',
  },
  {
    id: 'IF-004', description: 'Traction power ↔ SCADA points list & protocol mapping (IEC 61850)',
    disciplines: ['Power Supply', 'SCADA'],
    providingParty: 'Power Supply', receivingParty: 'SCADA',
    requiredInformation: 'Signal list, protection relay data model, alarm priorities',
    status: 'Open', requiredBy: '2027-02-15', forecastResolution: '2027-03-30',
    affectedActivities: ['A10020'], blocksStart: true, notes: 'Energization cannot be witnessed without remote monitoring.',
  },
  {
    id: 'IF-005', description: 'NE3 platform-edge as-built survey for PSD setting-out',
    disciplines: ['Civil', 'PSD'],
    providingParty: 'Civil (Station NE3)', receivingParty: 'PSD supplier',
    requiredInformation: 'As-built platform edge levels and offsets',
    status: 'Open', requiredBy: '2027-01-31', forecastResolution: '2027-01-20',
    affectedActivities: ['A9020'], blocksStart: true, notes: '',
  },
  {
    id: 'IF-006', description: 'Wayside CBTC ↔ on-board CBTC data exchange (test train availability)',
    disciplines: ['Signalling', 'Testing and Commissioning'],
    providingParty: 'Rolling stock supplier', receivingParty: 'Signalling',
    requiredInformation: 'On-board configuration data, test train allocation plan',
    status: 'Agreed', requiredBy: '2027-05-01', forecastResolution: '2027-04-20',
    affectedActivities: ['A12000'], blocksStart: true, notes: '',
  },
];

export const SITE_CONSTRAINTS: SiteConstraint[] = [
  {
    id: 'SC-01', kind: 'Site Access', description: 'NE2 roof waterproofing rework above signalling & telecom equipment rooms — rooms not dust-free',
    location: 'NE2', owner: 'Architectural', status: 'In Progress', affectedActivities: ['A4110', 'A6020', 'A7020', 'A9010'],
    forecastRelease: '2027-01-28', notes: 'Water ingress found during MEP first fix; 3 of 7 roof bays reworked.',
  },
  {
    id: 'SC-02', kind: 'Permit', description: 'NE3 municipal road-diversion permit for crane access to platform level',
    location: 'NE3', owner: 'Civil', status: 'Open', affectedActivities: ['A9020'],
    forecastRelease: '2027-02-10', notes: 'Permit application resubmitted with revised traffic management plan.',
  },
  {
    id: 'SC-03', kind: 'Engineering Approval', description: 'NE3 platform-edge modification for PSD (design change notice DCN-014) awaiting Engineer approval',
    location: 'NE3', owner: 'PSD', status: 'Open', affectedActivities: ['A9020'],
    forecastRelease: '2027-03-15', notes: 'Required because platform edge as-built is outside PSD tolerance at 4 bays.',
  },
  {
    id: 'SC-04', kind: 'Engineering Approval', description: 'TSS-N2 earthing & bonding design revision approval',
    location: 'Guideway', owner: 'Power Supply', status: 'In Progress', affectedActivities: ['A10020'],
    forecastRelease: '2027-01-15', notes: '',
  },
  {
    id: 'SC-05', kind: 'Handover Condition', description: 'NE1 handover snag list (34 items) close-out',
    location: 'NE1', owner: 'Civil', status: 'Resolved', affectedActivities: ['A4100'],
    forecastRelease: '2026-11-19', notes: 'Closed at joint inspection 19 Nov 2026.',
  },
  {
    id: 'SC-06', kind: 'Site Access', description: 'Guideway km 4.1–5.3 shared with viaduct parapet remedial works (restricted possession hours)',
    location: 'Guideway', owner: 'Civil', status: 'In Progress', affectedActivities: ['A6000', 'A10010'],
    forecastRelease: '2026-12-24', notes: 'Systems crews limited to night possessions in this zone.',
  },
];
