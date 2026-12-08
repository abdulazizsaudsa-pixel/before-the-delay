import { ACTIVITIES, CALENDAR, PROJECT } from './project';
import { FACTS, INTERFACES, PROCUREMENT, READINESS_ITEMS } from './registers';
import type { ProjectData } from '@/modules/simulation/engine';

export { CALENDAR };

/** Fresh deep copy of the (fictional) demonstration dataset — used for "Reset demo data". */
export function seedData(): ProjectData {
  return structuredClone({
    meta: PROJECT,
    activities: ACTIVITIES,
    procurement: PROCUREMENT,
    interfaces: INTERFACES,
    items: READINESS_ITEMS,
    facts: FACTS,
  }) as ProjectData;
}

/** Immutable reference copy of the seed dataset. */
export const PROJECT_DATA: ProjectData = Object.freeze(seedData());

import { DEMO_ACTIONS } from './actions';
import { DEFAULT_LEVERS, type ScenarioInputs } from '@/modules/simulation/engine';
/** Scenario levers at zero plus the example recovery action plan. */
export function defaultInputs(): ScenarioInputs {
  return structuredClone({ ...DEFAULT_LEVERS, actions: DEMO_ACTIONS });
}
