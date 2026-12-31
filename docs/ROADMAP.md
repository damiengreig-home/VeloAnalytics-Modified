# Roadmap

**Status:** VA-HIS-011 initial metric curves and VA-ATH-027 Reference Critical Power are integrated. VA-ACT-006 Activity page corrections are accepted and integrated within the assigned desktop scope.

Authoritative allocator for work-package IDs, sequence, lifecycle status and exit criteria. Recording an ID is not authority to implement or merge. Owner decisions are in `DECISIONS.md`, architecture in `DESIGN.md`, history in `../CHANGES.md` and current resumption state in `../HANDOFF.md`.

## Conventions

- **ID:** `VA-<STREAM>-<NNN>` (documented short override of the AOS repository prefix). Numbering is global, increasing and never reused. Streams: GOV governance, UI presentation, ATH athlete, CHT charting, ACT activity, DYN dynamics, ANA analytical modules, HIS history, QA acceptance, SEC dependency security, FUT future.
- **Status vocabulary:** Proposed, Authorised, In progress, Blocked, Implemented, Accepted, Deferred. Implemented means built and technically validated, not integrated. Accepted requires recorded owner acceptance. Integration (PR merge), release and deployment are separate milestones recorded in Git and `CHANGES.md`. Temporary PR status stays in PR metadata.
- **Order:** delivery sequence by dependency. Dependencies must be Accepted before a package starts.

## Work-package status

| Seq | ID | Workstream | Intended outcome | Depends on | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | VA-GOV-001 | GOV | Application licence identity and release safeguards | None | Accepted |
| 2 | VA-SEC-023 | SEC | Dependency security audit and remediation | 001 | Accepted |
| 3 | VA-UI-002 | UI | Decommission specified UI surfaces | 001 | Accepted |
| 4 | VA-UI-003 | UI | Three-page navigation and shared state | 002 | Accepted |
| 5 | VA-ATH-004 | ATH | Effective-dated athlete configurations and summary | 003 | Accepted |
| 6 | VA-UI-024 | UI | Performance navigation, shared date range and Activity catalogue pane | 003, 004 | Accepted |
| 7 | VA-UI-025 | UI | Restore Velo Coach with explicit provider and disclosure controls (no Apple or Siri) | 002, 023, 024 | Accepted |
| 8 | VA-SEC-026 | SEC | Remediate yanked native pin-project-lite dependency | 023, 025 | Accepted |
| 9 | VA-CHT-005 | CHT | Custom chart, metric curves and analytical reference overlays | 003 | Accepted |
| 10 | VA-HIS-011 | HIS | Persistent, incremental, effective-dated historical metric curves; historical zones tranche remains, gated by 009 and 010 | 004, 005, 024 | Accepted |
| 11 | VA-ATH-027 | ATH | Single effective-dated Reference Critical Power | 004, VA-HIS-011 initial tranche | Accepted |
| 12 | VA-ACT-006 | ACT | Activity page, details and retained functionality | 003, 005, 024 | Accepted |
| 13 | VA-DYN-007 | DYN | Cycling dynamics provenance and visibility | 005, 006 | Accepted |
| 14 | VA-ANA-008 | ANA | Dense-duration metric engine | 004, 006 | Accepted |
| 15 | VA-ANA-009 | ANA | Zone timeline and cadence zones | 004, 005, 006 | Accepted |
| 16 | VA-HIS-010 | HIS | Period-aware overview and catalogue analytics | 003, 004, 024 | In progress |
| 17 | VA-HIS-012 | HIS | PMC trend lines | 010 | Proposed |
| 18 | VA-HIS-013 | HIS | Period-on-period training load and volume | 010 | Proposed |
| 19 | VA-QA-014 | QA | Integrated acceptance and release qualification | 001–013, 023–027 | Proposed |

- **VA-HIS-011:** The owner accepted the initial metric-curve tranche, integrated in [PR #11](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/11) on 2026-12-17 AWST. The remaining historical zones scope is gated by VA-ANA-009 and VA-HIS-010.
- **VA-ATH-027:** The owner assigned this package ahead of VA-ACT-006 on 2026-12-17 and approved D1–D7 Option A. The ordinary schema-4 startup and restore policy passed owner-local synthetic qualification under D9 and was integrated in [PR #12](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/12) on 2026-12-18 AWST. The owner confirmed package acceptance in the 2026-12-18 handover. [PR #13](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/13) integrated the documentation reconciliation. Private migration and release require separate owner authority.
- **VA-ACT-006:** Retained the five existing Activity tabs, selected-recording views and sport-specific fallbacks. Corrected draft and asynchronous result ownership, zero-coordinate routes and missing lap readings. Focused isolated desktop checks and Node regression ran against synthetic data. The owner confirmed both map providers in Codex, Edge and Chrome Incognito, the Indoor Cycling filter and the cycling-only PMC on 2026-12-19 AWST. [PR #14](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/14) integrated those corrections.
- **VA-DYN-007:** The owner accepted the cycling dynamics provenance and visibility package. [PR #15](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/15) integrated it on 2026-12-19 AWST. Verification of downloaded CSV and PNG contents remains an integrated QA follow-up.
- **VA-ANA-008:** The owner confirmed acceptance and [PR #16](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/16) integrated the selected-activity engine on 2026-12-22. Dense historical comparison remains deferred.
- **VA-ANA-009:** Owner acceptance and [PR #17](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/17) integration were recorded on 2026-12-28. Cycling Training Zones uses elapsed coverage and user-configured cadence ranges. Historical zone aggregation remains in the later tranche.
- **VA-HIS-010:** Performance shows the applied cycling period, contribution counts and a newest-first activity table. Chart summaries share the catalogue totals. Desktop acceptance and the dependency audit remain open.
- **VA-QA-014:** Accessibility, Tauri import and Recharts measurement follow-ups remain in scope.

## Package scope and exit criteria

| Package | Scope and source seams | Exit criteria and principal risk |
| --- | --- | --- |
| VA-GOV-001 | Header, AboutModal, `index.html`, metadata, Tauri and release templates | Modified title and About text, README and binaries identified consistently; original licence and credits retained; no upstream release targets. Risk: misleading branding |
| VA-SEC-023 | Frontend, build and native dependencies; manifests, lockfiles, lifecycle scripts, workflow supply chain | Resolved versions, reachability and risk documented; material findings remediated or dispositioned; reproducible frozen install; no automatic script trust. Risk: vulnerable dependency execution |
| VA-UI-002 | App, Header, SettingsModal, SummaryCards, FAQ | No reachable retired Siri, Intelligence or wellness UI; existing data and exports intact. Risk: hidden dependencies |
| VA-UI-003 | `App.tsx`, `useDashboardState`, page modules | Navigate Athlete, Activity and Performance in empty and loaded states; selection, theme, upload and sync preserved. Risk: state loss |
| VA-ATH-004 | `useSharedSettings`, settings UI, types, storage, recalculation | Effective-date resolution, overlap rejection, migration without invented dates, correct historical settings, archive round-trip. Risk: retrospective contamination |
| VA-UI-024 | Navigation shell, Performance page, shared period selector, Activity catalogue pane | One shared date range for every Performance chart; selection and comparison retained; period totals reconcile. Risk: inconsistent period scope |
| VA-UI-025 | Intelligence settings, Velo Coach drawer, provider adapters | Seven non-Apple providers; explicit opt-in context and preview; no credentials in exports; no live-provider claim beyond evidence. Risk: unintended data disclosure |
| VA-SEC-026 | Native `Cargo.lock` only | Yanked `pin-project-lite` replaced with 0.2.19; D7 chrono conditions retained; no native execution. Risk: unrelated lock drift |
| VA-CHT-005 | Custom chart, Metric Analysis, Details, shared Metric Curve, Best Splits, By Gradient | One X and multiple Y metrics with labelled units; average references; conditional zones; covered-duration curves; retained exports. Risk: misleading axes or stale comparisons |
| VA-HIS-011 | Versioned activity-curve store, incremental historical bests, worker, coordinator, query adapters | No historical telemetry scans on selection, metric or period change; no future leakage; resumable backfill; qualified at 1,500 or more synthetic activities with warm lookup at or below 100 ms and period at or below 250 ms. Later tranche: historical zone coverage. Risk: stale aggregates, destructive migration, partial publication |
| VA-ATH-027 | Profile resolution, power model, refresh, charts and zones, coach context, legacy restore and export | One effective-dated Reference CP replaces Manual CP Override; activity estimates and W' capacity stay separate; conflicting legacy histories archived, not rewritten; boundary, same-day, conflict and round-trip tests. Risk: silent history rewrite |
| VA-ACT-006 | ActivityOverview, ActivityDetails, ActivityMap, LapBreakdown | All Activity modules retained; switching activity refreshes every view; non-cycling and no-GPS behaviour retained. Risk: regression |
| VA-DYN-007 | `fitParserUtils`, `activityProcessor`, dynamics components and settings | Independent Auto, Show and Hide settings for PCO and rider position; missing differs from `0 MM`; no false seated classification; synthetic FIT event and invalid-field cases. Risk: fabricated telemetry |
| VA-ANA-008 | Selected-activity Metric Curve, Best Splits, duration worker and session cache | Exact one-second durations to the shorter of 3600 seconds or qualified coverage, checked against an overlap oracle. Existing 13-duration history. Detached stale work, bounded resources and explicit omissions |
| VA-ANA-009 | ZonesAnalysis, profile resolver, metrics, telemetry charts | Zone bands and distribution for power, HR and cadence; configurable cadence thresholds; unknown coverage reported. Risk: inconsistent zone versions |
| VA-HIS-010 | `useActivityHistory`, catalogue analytics, Performance overview | Period-aware overview extending the UI-024 scope; independent grain; totals reconcile; row opens the exact activity. Risk: date leakage |
| VA-HIS-012 | PmcAnalysis, history worker | Owner-approved descriptive trend method and window; labelled toggles; pre-range state preserved. Risk: forecast misinterpretation |
| VA-HIS-013 | TrainingLoadAnalysis, VolumeTrendsAnalysis, history aggregation | Period and grain independent; aligned previous period; totals reconcile; zero denominators safe. Risk: unequal exposure |
| VA-QA-014 | Integrated web and desktop workflow, documentation, attribution | Synthetic end-to-end import, selection, migration, charts and exports; both themes and mobile; no retired UI; licence check; owner private-file acceptance. Risk: cross-module regression |

## Deferred

| ID | Workstream | Objective and acceptance boundary | Status |
| --- | --- | --- | --- |
| VA-FUT-015 | FUT | Route planning: evaluate routing, privacy and licensing; explicit provider approval required | Deferred |
| VA-FUT-016 | FUT | Workout library: versioned schema, intervals and targets, validation, export | Deferred |
| VA-FUT-017 | FUT | Training plans: calendar, workout references, progression, editable scheduling | Deferred |
| VA-FUT-018 | FUT | Plan recommendations: explainable, qualified profile and load; no unsupported prescription | Deferred |
| VA-FUT-019 | FUT | Wahoo DTL: investigate published method; qualify or withhold; no equivalence claim | Deferred |
| VA-FUT-020 | FUT | Wahoo 4DP: effective-dated NM, AC, MAP and FTP with measured versus estimated provenance | Deferred |
| VA-FUT-021 | FUT | Expanded analytics: metric contract, evidence and test vectors before implementation | Deferred |
| VA-FUT-022 | FUT | Categorisation: purpose, race format and environment with provenance | Deferred |
