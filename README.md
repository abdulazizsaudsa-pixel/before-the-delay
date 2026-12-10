# BEFORE THE DELAY
### Predictive Railway Project Intelligence — *See the delay before it happens.*

**Independent Professional Case Study** · Prepared by **Abdulaziz Alotaibi**
Focus: railway project planning, scheduling, project controls and systems integration.

> **Riyadh Metro – Northern Extension (Illustrative Case Study).** All data is illustrative and fictional. This application is an independent demonstration. It is not affiliated with SYSTRA, any Riyadh Metro operator or any real project, and its outputs are illustrative calculations, not validated forecasts.

The interface is fully bilingual: **English** and **Arabic (RTL)**. Switch language from the top bar.

---

## What it shows

A programme can look healthy on reported progress while the conditions needed to start the next work are not in place. This application keeps three measures apart and links the missing conditions into the CPM network, so their effect shows up as dates rather than as comments.

| Measure | Source | Demo value at data date (29 Nov 2026) |
|---|---|---|
| Planned progress | Baseline, budget-weighted | 72.4 % |
| Reported progress | Contractor's monthly report | 69.3 % (−3.1 points) |
| Verified progress | Independently measured quantities | 67.6 % |
| Execution Readiness Index | 7 readiness categories for work due in the next 90 working days | 58 % |

**The demo story.** The contractor's statused programme finishes on **11 Apr 2028**, inside the contractual date of 30 Apr 2028. The NE2 civil handover, however, depends on fit-out work that is verified at 70 % (reported 92 %), plus an open roof rework and an HVAC interface. Once those conditions are part of the network, the current forecast moves to **24 May 2028**, 15 working days late. The critical path now runs NE2 fit-out → NE2 handover → signalling installation → testing → revenue service. The seeded recovery plan brings completion back to 24 Apr 2028. One proposed action is **not** applied, because its interface prerequisite (IF-002) is not agreed.

Every figure on screen is calculated by the engine. None are typed into the interface.

## Quick start

Requirements: Node.js 18.18+ (tested on Node 22) and npm.

```bash
npm install
npm run dev                     # http://localhost:3000
npm test                        # 65 unit tests (engine, readiness, actions, warnings, daily workspace, P6 import)
npm run typecheck               # TypeScript strict
STATIC_EXPORT=1 npm run build   # static site in ./out, for any static host
npm run build:standalone        # single self-contained HTML file in ./dist-standalone
```

There is no backend, database, paid API or AI service. All state (edits, register changes, levers, actions and language) is saved in the browser's `localStorage` under `before-the-delay.v2`. **Reset demo data** in the top bar restores the original dataset.

## The daily planning workspace

The application opens straight into one working screen, built for a planner preparing the daily coordination meeting. It answers three questions: **what is at risk, why, and what to do before the meeting.** There is no mode selection, welcome screen or guided tour.

1. **Project overview**: schedule status (with the rule that sets it), forecast vs contract completion, activities requiring attention, critical and near-critical counts, the next key milestone and the reporting date.
2. **Schedule risk analysis**: six checks run on every update, each with the number it measured:
   - negative or low float (against the contract date);
   - delayed predecessors;
   - missing dependencies (open starts and ends in the logic);
   - upcoming milestones later than reported;
   - deteriorating progress (verified behind reported);
   - interface and readiness constraints.

   Selecting a check filters the action list.
3. **Priority action list**: one line per activity. Each line has the ID and name, the risk, the schedule impact (float to contract and finish shift against the reported programme), the priority, the recommended planner action and the responsible discipline. **Causes are listed before consequences**: a late test or milestone is shown as the result of the activity that drives it, so the action goes where it can work.
4. **Impact analysis** for the selected line:
   - why it is at risk;
   - forecast dates and both float measures;
   - the dependency chain (driving predecessors → activity → the work it drives), clickable;
   - affected successors;
   - downstream milestones, with a **slip test** (+5 / +10 / +20 wd) that re-runs the whole network;
   - suggested mitigation, with the recovery actions and library options linked to it and their calculated gain.
5. **Planner's daily brief**, generated from the same results:
   - the top three threats;
   - the parties that need to coordinate;
   - decisions needed (approve a recovery action with its calculated gain, re-status progress, whether the plan is enough);
   - actions for today.

   **Copy as text** puts it in the clipboard for an email or the minutes.

The other tabs (schedule, readiness, network, warnings, simulator, recovery, procurement and interfaces, report) are the detailed records behind the workspace. **Activity record & progress** in the impact panel edits progress in place, and the whole workspace recalculates. If a what-if scenario is set in the simulator, the workspace says so and offers **Clear scenario**.

**Two float measures.** *Total float* is measured to the forecast completion (0 = critical path). *Float to contract* is measured to the contractual completion date, as a schedule with a finish-by constraint would report it, so it is negative when the work is already late against the contract. In the demo data the critical path is at −15 wd.

`npm run build:standalone` produces one self-contained file, `dist-standalone/index.html`.

## Import from Primavera P6 (.xer)

The **Import P6 (.xer)** button in the top bar loads a real schedule into the workspace. Export it from P6 with **File → Export → Primavera PM (XER)**. The file is read in the browser only and is not uploaded anywhere.

**What is read**
- **PROJECT:** name, data date (`last_recalc_date`), start, and the *must finish by* date, used as the contract date. If the project has none, P6's scheduled finish is used and can be changed in the dialog.
- **CALENDAR:** the project calendar's work week (P6 days 1–7 = Sunday–Saturday), holidays (non-working exceptions) and hours per day.
- **TASK:** activities and milestones.
  - Durations are converted from hours to working days.
  - Actual dates are read as they are.
  - Progress follows the P6 percent-complete type: physical %, or duration % from the hours.
- **TASKPRED:** FS/SS/FF/SF relationships, with lag converted to working days.
- **PROJWBS:** WBS names, used for the WBS column and the responsible party.

**What is assumed or not read** (the dialog lists this for each file)
- Verified progress starts equal to P6 progress. Enter measured values in an activity record to separate them.
- Discipline and phase are inferred from activity and WBS names, because P6 activity codes are not read.
- P6 baselines, resources, costs, date constraints and activity-specific calendars are not read. The baseline here is the imported original durations from the project start.
- Level-of-effort and WBS-summary activities, and links to other projects, are skipped and counted.
- The procurement, interface and readiness registers stay empty, and the recovery library is offered only for the demo network.
- Files with a logic loop, no data date or no activities are refused with the reason.

On imported schedules the workspace also flags **negative float in the look-ahead window** (activities in progress or starting within 90 working days whose path finishes after the contract date). The logic check reports open starts and open ends.

**Testing**
- **Sample file:** "Use the sample file" loads a fictional depot project written in the XER format. It contains two deliberate logic gaps, which the logic check finds.
- **Third-party file:** a small P6-format sample from a public repository was imported. Its calculated finish (28 May 2027) matched the scheduled finish stored in the file.
- **Limit:** a large production schedule from a real project has not been tested yet.

**Back to demo data** in the top bar restores the demonstration project.

## Modules

| | Page | What it does |
|---|---|---|
| A | **Daily Workspace** | The main screen (see above): overview, six risk checks, priority action list, impact analysis with slip test, and the generated daily brief. Logic in `src/modules/daily/workspace.ts`. |
| B | **Project Schedule** | All 60 activities in table and Gantt views. Columns: ID, WBS, name, discipline, planned, actual and forecast dates, original and remaining duration, reported and verified progress, total float, critical flag and responsible party. Filters for discipline, status, criticality, displayed schedule and search. **Inline editing** of actual dates, reported and verified progress and remaining duration triggers a full recalculation. A toast shows how each programme's finish moved. |
| C | **Readiness & Constraints** | A matrix of 7 categories for each upcoming activity, each Ready, Pending or Blocked, plus a score and what blocks the start. An editable **constraint register** (status, owner, due date, comments, and add/delete). A non-Ready register item becomes a start-no-earlier-than constraint on its activities. |
| D | **Dependency Intelligence** | Network built with **@xyflow/react** from the real relationships. Critical path, predecessor and successor tracing, preferential vs mandatory links, float per node and blocked-prerequisite markers. The side panel shows the driving chain, affected milestones and blockers. |
| E | **Risk & Early Warning** | Ten transparent rules (R01–R10, listed on the page). Each warning states **what happened, the evidence, affected activities and milestones, why it matters, the recommended action, the owner** and a resolve-by date. Its severity basis is shown. |
| F | **Impact Simulator** | Levers: civil handover delay (default A4110, used as +14), signalling material delay (+10), design approval delay (+7), resource availability, and a test for added crew. Compares **Baseline, Current forecast, Without intervention and With recovery** for completion, milestones and float changes. |
| G | **Recovery Planning** | Action plan CRUD: description, kind, responsible, target date, related constraint/option, expected benefit and status. The **calculated** benefit is shown standalone and within the plan, next to the owner's estimate. A library of 9 technical options, each with prerequisites checked against the data. |
| H | **Procurement & Interfaces** | Editable procurement packages (approval, delivery, acceptance) and interface items. Both are linked to the activities they hold, with the schedule consequence shown. |
| I | **Management Report** | Eight sections: status, progress, forecast completion, critical path, top risks, open constraints, milestone impacts and recommended actions. **Export PDF** uses the browser's print engine with an A4 stylesheet, in English or Arabic. |
| — | **About** | Disclaimer, data scope and assumptions. |

## Calculation engine (`src/modules`)

The engine is plain TypeScript with no React imports. The UI only renders its output.

**Calendar** (`scheduling/calendar.ts`). KSA working week, Sunday–Thursday, plus public holidays; the calendar is shown on the About page. Calculations use integer working-day indices, with activities occupying `[ES, EF)`.

**CPM** (`scheduling/cpm.ts`)
- Topological sort with loop and unknown-reference detection.
- Forward pass and backward pass.
- **FS** relationships, plus **SS, FF and SF** with lags.
- Start-no-earlier-than constraints.
- Retained-logic progress.
- Total and free float.
- Critical path.
- Each activity records the predecessor or constraint that drove its start.

**Programmes**
- **Baseline**: no progress. It is never modified.
- **Reported**: the contractor's statused network.
- **Current forecast**: built by `simulation/engine.ts` as follows:
  1. In-progress remaining duration = `max(statused, ⌈OD × (1 − verified %)⌉)`. This is why lowering the statused RD of A4010 does not move the forecast, and the edit form explains why.
  2. Procurement availability becomes an SNET on installation work.
  3. Interfaces that are not agreed become an SNET at their forecast resolution date.
  4. Register items that are not Ready become an SNET at their due date.
- **Without intervention**: the forecast plus the scenario levers.
- **With recovery**: the scenario plus every action whose prerequisites pass and which is not Rejected.

Every adjustment is recorded in the activity's audit trail.

**Readiness** (`readiness/readiness.ts`). Seven categories:
- predecessor completion
- design approval
- material availability
- site handover
- resource availability
- permits & access
- interface clearance

Each is scored Ready = 1, Pending = 0.5 or Blocked = 0. A Pending item due after the planned start counts as Blocked. The Execution Readiness Index is the unweighted mean over the 90-working-day look-ahead.

**Recovery** (`recovery/catalog.ts`, `recovery/actions.ts`)
- Action kinds:
  - clear a constraint (by a target date);
  - add resources to an activity (duration reduction capped at 30 %);
  - apply a technical option.
- Prerequisites are re-checked on every recalculation. If one fails, for example after a progress update, the action is reported as *not applied*, with the reason.
- Only *preferential* logic can be removed.
- The benefit always comes from re-running CPM, never from the owner's estimate.

**Warnings** (`risk/rules.ts`). R01 progress without readiness · R02 late handover · R03 approval pending · R04 procurement late · R05 delivered but not accepted · R06 access/permit · R07 testing before installation complete · R08 interface blocking · R09 float erosion · R10 milestone exposure.

Severity:
- **Critical**: no float and late against the contract.
- **High**: float ≤ 15 wd.
- **Medium**: float ≤ 40 wd.
- **Low**: otherwise.

### Tests (`tests/engine.test.ts` 47, `tests/workspace.test.ts` 11, `tests/import.test.ts` 7)
The specification scenarios:
- linear chain
- parallel activities
- float
- delayed predecessor
- milestone moved by a critical activity
- recovery scenario

Also covered:
- the calendar
- forward and backward pass values
- SS/FF/SF logic
- loops
- SNET drivers
- retained logic
- weighted progress
- baseline immutability
- slip computed as `max(0, delay − TF)`
- the scope of resource scaling
- the seven readiness categories and register → SNET
- validation of progress edits
- refusal of infeasible options and of removing mandatory logic
- honest action benefits
- a recovery withdrawn when its prerequisite breaks
- completeness of each warning
- workspace: overview agrees with the CPM result, float-to-contract arithmetic, issue ranking (causes before consequences), every consequence traced to a cause, category counts, the logic check catching a removed predecessor, the dependency chain, the slip test (critical work moves completion day for day, float absorbs the rest), linked recovery options, and the brief recalculating after a progress edit

## Dataset (`src/data`) — fictional
- Fictional stations NE1, NE2 and NE3, plus a guideway.
- **60 activities** across 14 phases and 11 disciplines, with WBS codes and budget weights.
- **7 procurement packages**, **6 interfaces**, **12 readiness register items** and **4 seeded recovery actions**.
- Project start 3 Mar 2024 · data date 29 Nov 2026 · baseline finish 15 Mar 2028 · contract 30 Apr 2028.

## Structure
```
src/
  app/          pages: daily workspace, schedule, readiness, dependencies, risks, simulator, recovery, control, report, about
  components/   shell, UI primitives, Gantt (SVG), charts (Recharts), activity drawer, recalculation toast
  data/         fictional schedule, registers, readiness items, actions, parties
  i18n/         bilingual text helpers, Arabic dictionary, useT hook
  modules/      daily · import · scheduling · readiness · risk · dependencies · simulation · recovery · reporting · editing (business logic, no React)
  state/        React context + localStorage persistence
  types/        domain types
standalone/     esbuild bundle into one HTML file
tests/          Vitest
```

## Technology
- Next.js 15 (App Router, static export), React 19, TypeScript strict, Tailwind CSS 3 (logical properties for RTL).
- Recharts for the S-curve and discipline charts.
- **@xyflow/react** for the dependency network.
- Custom SVG for the Gantt, which must use the engine's own calendar and overlay several programmes.
- IBM Plex Sans Arabic, which covers both scripts.
- Colours. Each programme keeps one colour everywhere:
  - baseline grey
  - reported slate (dashed)
  - forecast blue
  - without intervention orange
  - with recovery green

  Status uses amber (warning), red (critical) and green (ready), always with a label. The palette was checked for colour-vision separation on white.
- Charts in Arabic mirror their time axes.

## Engineering assumptions
- Forecasts are deterministic single-point dates. There is no Monte Carlo analysis and no probability of meeting dates.
- Remaining work proceeds at the planned production rate. The verified-progress remaining duration is used when it exceeds the statused one.
- Resource availability scales only resource-driven installation and fit-out durations, inversely. Added crew applies after its mobilisation date, with the reduction capped at 30 %. There is no resource levelling.
- Register items, interfaces and procurement on activities already in progress are flagged but not applied as SNET constraints, because the affected share of the remaining scope is unknown.
- Every readiness category has the same weight in the index.
- Recovery cost is not quantified.
- All data is fictional and outputs are illustrative.Built by Abdulaziz Alotaibi — Planning & Project Controls Engineer
- 
