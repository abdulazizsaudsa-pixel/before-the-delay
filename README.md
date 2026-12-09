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
npm test                        # 47 unit tests (engine, readiness, actions, warnings)
npm run typecheck               # TypeScript strict
STATIC_EXPORT=1 npm run build   # static site in ./out, for any static host
npm run build:standalone        # single self-contained HTML file in ./dist-standalone
```

There is no backend, database, paid API or AI service. All state (edits, register changes, levers, actions and language) is saved in the browser's `localStorage` under `before-the-delay.v2`. **Reset demo data** in the top bar restores the original dataset.

## Modules

| | Page | What it does |
|---|---|---|
| A | **Executive Overview** | Calculated KPIs. Planned vs reported vs verified progress, with the variance in points. Forecast vs baseline and contract completion. Critical-path status and change. Open constraints. High-priority warnings. Upcoming milestones. S-curve. Discipline breakdown. A plain-language management summary generated from the results. |
| B | **Project Schedule** | All 60 activities in table and Gantt views. Columns: ID, WBS, name, discipline, planned, actual and forecast dates, original and remaining duration, reported and verified progress, total float, critical flag and responsible party. Filters for discipline, status, criticality, displayed schedule and search. **Inline editing** of actual dates, reported and verified progress and remaining duration triggers a full recalculation. A toast shows how each programme's finish moved. |
| C | **Readiness & Constraints** | A matrix of 7 categories for each upcoming activity, each Ready, Pending or Blocked, plus a score and what blocks the start. An editable **constraint register** (status, owner, due date, comments, and add/delete). A non-Ready register item becomes a start-no-earlier-than constraint on its activities. |
| D | **Dependency Intelligence** | Network built with **@xyflow/react** from the real relationships. Critical path, predecessor and successor tracing, preferential vs mandatory links, float per node and blocked-prerequisite markers. The side panel shows the driving chain, affected milestones and blockers. |
| E | **Risk & Early Warning** | Ten transparent rules (R01–R10, listed on the page). Each warning states **what happened, the evidence, affected activities and milestones, why it matters, the recommended action, the owner** and a resolve-by date. Its severity basis is shown. |
| F | **Impact Simulator** | Levers: civil handover delay (default A4110, used as +14), signalling material delay (+10), design approval delay (+7), resource availability, and a test for added crew. Compares **Baseline, Current forecast, Without intervention and With recovery** for completion, milestones and float changes. |
| G | **Recovery Planning** | Action plan CRUD: description, kind, responsible, target date, related constraint/option, expected benefit and status. The **calculated** benefit is shown standalone and within the plan, next to the owner's estimate. A library of 9 technical options, each with prerequisites checked against the data. |
| H | **Procurement & Interfaces** | Editable procurement packages (approval, delivery, acceptance) and interface items. Both are linked to the activities they hold, with the schedule consequence shown. |
| I | **Management Report** | Eight sections: status, progress, forecast completion, critical path, top risks, open constraints, milestone impacts and recommended actions. **Export PDF** uses the browser's print engine with an A4 stylesheet, in English or Arabic. |
| — | **Guided demo** | The top-bar **Demo** button runs a 9-step story with live narration: status → readiness warning → the NE2 handover activity → readiness matrix → dependency trace → critical path → +14 handover scenario → recovery plan → report. |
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

### Tests (`tests/engine.test.ts`, 47)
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

## Dataset (`src/data`) — fictional
- Fictional stations NE1, NE2 and NE3, plus a guideway.
- **60 activities** across 14 phases and 11 disciplines, with WBS codes and budget weights.
- **7 procurement packages**, **6 interfaces**, **12 readiness register items** and **4 seeded recovery actions**.
- Project start 3 Mar 2024 · data date 29 Nov 2026 · baseline finish 15 Mar 2028 · contract 30 Apr 2028.

## Structure
```
src/
  app/          pages: overview, schedule, readiness, dependencies, risks, simulator, recovery, control, report, about
  components/   shell, UI primitives, Gantt (SVG), charts (Recharts), activity drawer, demo controller, recalculation toast
  data/         fictional schedule, registers, readiness items, actions, parties
  i18n/         bilingual text helpers, Arabic dictionary, useT hook
  modules/      scheduling · readiness · risk · dependencies · simulation · recovery · reporting · editing (business logic, no React)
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
