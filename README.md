# BEFORE THE DELAY
### Predictive Railway Project Intelligence — *See the delay before it happens.*

**Independent Professional Case Study** · Prepared by **Abdulaziz Alotaibi**
Focus: railway project planning, scheduling, project controls and systems integration.

> This application is an independent demonstration built using fictional railway project data. It is not affiliated with SYSTRA or any railway operator, and its outputs are illustrative rather than validated forecasts.

---

## What it shows

Traditional reporting tells management what has already happened. This application shows the conditions that will affect delivery **before** they appear as schedule delay. It keeps three measures separate:

| Measure | Source | Fictional demo value at data date |
|---|---|---|
| **Reported progress** | Contractor monthly report | 69.3 % |
| **Physical progress** | Independently verified quantities | 67.6 % |
| **Execution Readiness Index** | Prerequisites for work due in the next 90 working days | 60 % |

The contractor's statused programme finishes **11 Apr 2028**, inside the contractual date (30 Apr 2028). When verified progress and the procurement, interface and site constraints are linked into the network, completion moves to **24 May 2028**: 28 working days of hidden slippage. The driving path also changes, from signalling Lot 2 supply to **NE2 fit-out → NE2 handover → signalling installation**.

All of these figures are calculated by the engine. None of them are typed into the interface.

## Quick start

Requirements: Node.js 18.18+ (tested on Node 22) and npm.

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # 29 unit tests for the calculation engine
npm run typecheck    # TypeScript, strict mode
npm run build && npm start      # production build
STATIC_EXPORT=1 npm run build   # static site in ./out (any static web host)
```

There is no database, no paid API and no AI service. The scenario state is kept in the browser's `localStorage`.

## Pages

| # | Page | What it does |
|---|---|---|
| 01 | **Executive Intelligence** | KPIs (planned, reported, physical, readiness, open constraints, critical activities and interfaces, hidden slippage, next milestone), S-curve, progress vs readiness, the "two versions of the truth" completion comparison, milestone timeline, discipline breakdown, top 5 risks, management attention. |
| 02 | **Schedule Intelligence** | All 60 activities with the full column set. Interactive Gantt (baseline vs forecast, float, data date, contract line, zoom). Filters for discipline, phase, status, criticality, schedule and text search. Clicking an activity opens a panel with dates for each schedule, readiness conditions, logic, constraints, the engine's audit trail and downstream impact. |
| 03 | **Hidden Risk Detector** | Ten deterministic rules. Each risk gives its ID, description, activity, root cause, downstream impact, severity, action, responsible discipline, resolve-by date (the activity's late start), evidence values and source references. |
| 04 | **Dependency Intelligence** | Layered, pannable and zoomable network. Highlights predecessors and successors, the critical-path links and nodes with unmet readiness. Side panels show the driving chain, affected milestones and blocking constraints. |
| 05 | **Future Impact Simulator** | Levers for civil handover delay, engineering approval delay, procurement delay and resource availability, plus resequencing, parallel working and recovery measures. Compares four scenarios: baseline, reported, unmitigated and recovery. Lists the affected activities and states the assumptions and limitations. Includes a full audit trail. |
| 06 | **Recovery Planning** | Four recovery strategies, each recalculated through CPM. Nine measures, each with intervention, affected activities, impact (standalone and marginal), dependencies, assumptions, introduced risks and prerequisites checked against the data. |
| 07 | **Interface & Procurement Control** | Interface register showing the schedule consequence of each item. Procurement register with required-on-site date, margin and delivery risk based on float, and a procurement-to-installation timeline. |
| 08 | **Executive Report** | An eight-section management report generated from the scenario currently selected. **Export to PDF** uses the browser's print engine with an A4 print stylesheet; choose "Save as PDF". |
| — | **Demo Mode** | Button in the top bar. Guided eight-step storyline (below) whose narration is computed live. |
| — | **Presentation mode** | Hides the navigation chrome for screen sharing. |
| — | **Portfolio Presentation** | `/presentation`. Ten slides covering the problem, solution, methodology, scheduling logic, demonstration scenario, results and management value. Arrow keys navigate. |
| — | **About** | Case-study credentials and disclaimer. |

### Demo Mode storyline
1. The project looks healthy on reported progress and the reported programme.
2. Mismatch: execution readiness of 60 % against reported progress of 69 %. The constraint-aware forecast passes the contractual date.
3. The Hidden Risk Detector opens (27 risks, 10 critical).
4. The NE2 civil handover constraint is selected. Fit-out is reported at 92 % but verified at 70 %; the roof rework and HVAC interface are open.
5. Dependency Intelligence traces 18 downstream activities and 4 milestones.
6. The simulator adds a further 20 wd to the NE2 handover. Revenue Service moves to 21 Jun 2028 (35 wd beyond contract).
7. A recovery strategy is applied: RM-01, RM-03, RM-08 and RM-05. RM-07 is refused because IF-002 has not been agreed.
8. Recalculated: Revenue Service on 19 Mar 2028, 65 wd recovered and back inside the contractual date. The report reflects this scenario.

## Calculation engine (`src/modules`)

The engine is plain TypeScript with no dependency on React. It is separated from the UI and unit-tested.

**Calendar** (`scheduling/calendar.ts`). A configurable working-day calendar. The default is the KSA working week (Sunday–Thursday) with public-holiday exceptions. All arithmetic uses integer working-day indices, with activities occupying `[ES, EF)`, so durations, lags and float never include non-working days.

**CPM** (`scheduling/cpm.ts`)
- *Topological sort* (Kahn's algorithm) with detection of logic loops and unknown predecessors.
- *Forward pass*: `ES = max(data date, relationship-driven start, SNET constraint)`, `EF = ES + duration`. Supports **FS** (primary) and **SS, FF, SF** with lags and leads.
- *Progress (retained logic)*: completed work is fixed at its actual dates. In-progress work keeps its actual start, and its remaining work is scheduled from the data date after any unfinished predecessors. Work not yet started cannot begin before the data date.
- *Backward pass*: `LF = min` over successor constraints, measured from the calculated project finish, and `LS = LF − duration`.
- *Float*: `TF = LF − EF`. Free float is the slack to the earliest successor.
- *Critical path*: activities with `TF ≤ tolerance` (configurable), plus the explicit **driving chain** traced back from completion.
- Each activity records which predecessor or constraint drove its start, which makes the results explainable.

**Constraint-aware forecast** (`simulation/engine.ts`). Starts from the contractor's statused network and makes the hidden conditions explicit:
1. Remaining duration = `max(statused remaining, ⌈OD × (1 − verified physical %)⌉)`.
2. Procurement: equipment is available at delivery + remaining acceptance + staging. This becomes an SNET on the installation activities.
3. Blocking interfaces that are not Agreed or Closed become an SNET at their forecast resolution date.
4. Site access, permit and approval constraints become an SNET at their forecast release date.
5. Scenario levers and recovery measures. Every change is written to an audit trail.

Constraints on activities that are already in progress are **flagged, not applied**, because the engine cannot tell which remaining scope they affect.

**Progress** (`scheduling/progress.ts`). Budget-weighted planned, reported and physical progress. The S-curve uses linear distribution between dates; these rules are documented in the code.

**Readiness** (`readiness/readiness.ts`). Scores logic, materials, interfaces and site conditions for each open activity as met (1), partial (0.5) or unmet (0). The Execution Readiness Index is the mean readiness of work fronts in the look-ahead window. It is never derived from reported progress.

**Risk rules** (`risk/rules.ts`). R01 progress without readiness · R02 late civil handover · R03 pending engineering approval · R04 procurement late · R05 delivered but not accepted · R06 site access or permit · R07 testing that depends on incomplete installation · R08 interface blocking · R09 float erosion · R10 milestone exposure. Severity comes from scenario float and the position against the contract. Resolve-by is the late start of the affected activity.

**Recovery** (`recovery/catalog.ts`). Each measure declares prerequisites that are evaluated against the data. A measure is applied only if all of them pass. Only *preferential* logic can be removed; trying to remove *mandatory* logic throws an error. Impact is calculated by re-running CPM, never asserted.

**Baseline immutability.** The baseline is a separate CPM run without progress, so scenarios never change it. A unit test checks that neither the dataset nor the baseline changes across scenarios.

### Tests (`tests/engine.test.ts`)
The tests cover:
- the calendar (weekends, holidays, the KSA week);
- forward and backward pass values;
- total and free float;
- the critical path and the tolerance setting;
- SS, FF and SF logic;
- loop and unknown-reference detection;
- delays on the critical path versus delays absorbed by float, including the critical path switching;
- SNET drivers;
- retained-logic progress;
- weighted progress;
- immutability of the dataset and baseline;
- dependency-based propagation, checked as `slip = max(0, delay − TF)`, not as a multiplier;
- the scope of resource scaling;
- refusal of infeasible recovery measures;
- refusal to delete mandatory logic;
- the gain from recovery and agreement of standalone gains with independent recalculation;
- traceability of every risk source.

## Dataset (`src/data`) — fictional
**Riyadh Metro – Northern Extension (simulated):** fictional stations NE1 Qasr Al-Nada, NE2 Rawdat Al-Sahra and NE3 Al-Fursan Interchange, plus a 6.2 km guideway.
- **60 activities** across 14 phases and 11 disciplines, with WBS codes, budget weights and logic marked as mandatory or preferential.
- **7 procurement packages**, **6 interfaces**, **6 site constraints**, and the facts used by the recovery prerequisite checks.
- Project start 3 Mar 2024 · data date 29 Nov 2026 · baseline completion 15 Mar 2028 · contract 30 Apr 2028.

## Project structure
```
src/
  app/                 Next.js pages (/, schedule, risks, dependencies, simulator, recovery, control, report, about, presentation)
  components/          Shell, UI primitives, charts, Gantt, activity drawer, demo controller
  data/                Fictional schedule + registers
  modules/
    scheduling/        calendar, CPM, progress
    readiness/         execution readiness model
    risk/              rule-based hidden-risk engine
    dependencies/      graph traversal + layered layout
    simulation/        constraint-aware network builder, scenario runner, analysis orchestrator
    recovery/          recovery measure catalogue with prerequisites
    reporting/         discipline breakdown, health, report content
  state/               React context + localStorage persistence
  types/               domain types
  utils/               formatting, colour tokens
tests/                 Vitest unit tests for the engine
```

## Technology decisions
- **Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS 3, Recharts, lucide-react icons.**
- **Gantt and dependency network are custom SVG** rather than third-party libraries. A Gantt here must overlay baseline and forecast bars, float, the data date and the contract line, and must use the engine's own working-day calendar. The network needs control over critical-path and upstream/downstream styling with a deterministic topological layout. Off-the-shelf libraries would have meant converting calendars and adding a layout engine for no gain.
- **PDF export uses the browser's print engine** with a dedicated A4 print stylesheet. This gives selectable text, real typography and no rasterisation, and needs no PDF library.
- Chart colours are a categorical palette checked against the dark surface for colour-vision separation and contrast. Each entity keeps one colour everywhere: baseline blue, reported teal, forecast/unmitigated orange, recovery/physical magenta. Status colours always appear with an icon and label.

## Assumptions and limitations
- Deterministic single-point forecasts: no Monte Carlo and no probability of meeting dates.
- Resources are not levelled; crew constraints are modelled as preferential logic.
- Resource availability scales only resource-driven installation and fit-out durations, inversely.
- Cost of recovery is not quantified.
- All data is fictional and outputs are illustrative.
