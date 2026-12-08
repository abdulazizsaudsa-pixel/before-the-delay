import { ACTIVITIES, CALENDAR, PROJECT } from './project';
import { FACTS, INTERFACES, PROCUREMENT, SITE_CONSTRAINTS } from './registers';
import type { ProjectData } from '@/modules/simulation/engine';

export { CALENDAR };

/** The complete (fictional) project dataset used by the application. */
export const PROJECT_DATA: ProjectData = Object.freeze({
  meta: PROJECT,
  activities: ACTIVITIES,
  procurement: PROCUREMENT,
  interfaces: INTERFACES,
  constraints: SITE_CONSTRAINTS,
  facts: FACTS,
}) as ProjectData;
