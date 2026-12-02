# Work packages

Proposed bounded outcomes; [ROADMAP](ROADMAP.md) owns allocation, dependencies and status. Before each authorised package, inspect exact current source and define test seams and acceptance; use synthetic fixtures by default. Establish baseline with existing `npm run lint` (TypeScript) and `npm run build`; neither was executed for this documentation-only change. Determine suitable test harness in package scope, not by silently introducing dependencies. Each package requires focused tests, exact-revision evidence, self-review, owner review, updated CHANGES and checkpoint as applicable. Owner approval remains separate.

## Immediate packages

| Package | Scope and likely source seams | Exit criteria and principal risk |
| --- | --- | --- |
| VA-GOV-001 | Header, AboutModal, index.html, metadata and Tauri/release templates; verify identity/notice and licence retention | Visible modified title and mandatory About text, README and binaries consistently identified; original licence and research credits retained; no upstream release targets. Risk: misleading branding |
| VA-UI-002 | App, Header, SettingsModal, SummaryCards, FAQ; remove specified Siri/Intelligence and wellness entry points | No reachable retired UI; no coach calls from removed surfaces; import/export existing data intact; audit help/native paths. Risk: hidden dependencies |
| VA-UI-003 | App.tsx, useDashboardState, layout and new page modules | Navigate Athlete/Activity/Activity History, empty and loaded states; preserve selected activity and theme, global controls, upload/sync and responsive layout. Risk: state loss |
| VA-ATH-004 | useSharedSettings, settings UI, types, storage and recalculation | Effective-date resolution, overlap rejection, migration no invented dates, correct older/newer activity settings, summary and export round-trip. Risk: retrospective contamination |
| VA-CHT-005 | MetricAnalysis, MetricLane, CyclingDynamicsCharts, WPrimeAnalysis, new chart composition module | Shared compatible units and independent labelled axes, multiple series per axis, cursor sync, smoothing, exports, responsive themes; reject incompatible units. Risk: misleading axes |
| VA-ACT-006 | ActivityOverview, ActivityDetails, ActivityMap, LapBreakdown and activity page | All named Activity modules retained; coherent details groups; switching activity refreshes all views; noncycling and no-GPS behaviour retained. Risk: regression |
| VA-DYN-007 | fitParserUtils, activityProcessor, dynamics timeline/section and settings | Independent Auto/Show/Hide settings; missing vs 0 MM, partial side coverage, hold expiry independent of balance, no false seated classification, transition/unknown, irregular time duration; synthetic FIT event and invalid field cases; retain TE/PS. Risk: fabricated telemetry |
| VA-ANA-008 | metrics, worker interfaces, PowerCurveAnalysis, activity processing/cache | Reference exact means at every 1-second duration for eligible metrics; compare brute-force oracle, pause/gap/zero/missing, cancellation, bounded resource use; never fake dense points. Risk: quadratic cost |
| VA-ANA-009 | ZonesAnalysis, profile resolver, metrics, telemetry charts | Time-series zone bands and distribution for power/HR/cadence; configurable thresholds, edge boundary cases and unknown coverage; duration reconciliation. Risk: inconsistent zone versions |
| VA-HIS-010 | useActivityHistory, HistorySidebar/catalogue, history page | Custom/preset dates and period-independent grain; selected subset totals reconcile, timezone boundary, empty results and history available without active ride; row opens exact activity. Risk: date leakage |
| VA-HIS-011 | History curve and zones modules, worker/cache and activity repository | Period/metric filters; best duration across qualifying activities, provenance and no cross-activity windows; zone coverage and version compatibility; cache invalidation. Risk: stale aggregate |
| VA-HIS-012 | PmcAnalysis, history worker | Owner-approved descriptive trend method/window, labelled toggles, missing days and pre-range state preserved; reference fixture with known values. Risk: forecast misinterpretation |
| VA-HIS-013 | TrainingLoadAnalysis, VolumeTrendsAnalysis, history aggregation | Period and grain independent, prior period aligned, additive totals reconcile, partial periods and zero denominator safe; current/previous/delta shown. Risk: unequal exposure |
| VA-SEC-023 | Direct/transitive frontend, build and native dependencies; package manifests/lockfiles, lifecycle scripts, advisory inventory and workflow supply chain | Document resolved versions, reachability and risk; remediate or explicitly disposition all material findings; reproducible frozen installation and regression/build tests; no automatic script trust or broad upgrades. Risk: vulnerable or compromised dependency execution |
| VA-QA-014 | Integrated web/desktop workflow, documentation, source attribution | End-to-end synthetic import, historical selection, configuration migration, charts and exports, dark/light/mobile, no retired UI, licence check; owner-private real-file validation and acceptance; no release without authority. Risk: hidden cross-module regression |

---

## VA-SEC-023 | Dependency security audit and remediation

**Trigger:** owner requested a security work package after VA-GOV-001 validation. Baseline and candidate Bun lockfiles resolve `protobufjs@7.5.4` via `@google/genai@2.32.0`. Initial evidence includes [CVE-2026-41242](https://github.com/advisories/GHSA-xq3m-2v4x-88gg) and [CVE-2026-44290](https://github.com/advisories/GHSA-jvwf-75h9-cwgg); affected version verified, application exploitability not established. The owner validation also reported blocked Google GenAI preinstall and protobufjs postinstall scripts, duplicate Vite declarations and inherited npm/Bun lockfile drift. No package upgrade, script trust or risk acceptance is authorised by allocation.

**Scope and exit criteria:**

- Inventory exact direct/transitive production, development and native dependencies (including Cargo and build actions); document actual lockfile/toolchain coverage, dependency provenance and advisory source/date. Identify unsupported, stale and vulnerable resolved versions; recheck all current advisories, not only the two initial findings.
- Trace reachable inputs and runtime/build boundaries for material findings, including AI provider schema handling, FIT/import paths where relevant, native packaging and installation scripts. Distinguish affected dependency from demonstrated application exploitability. Do not exercise attacks against live systems or transmit private data.
- Propose the smallest supported upgrades, overrides or removals; reconcile a reproducible dependency/lockfile policy, duplicate declarations and necessary lifecycle scripts. No blanket trust, forced upgrades or unreviewed lockfile regeneration. Assess licence and compatibility effects; obtain authority for consequential dependency changes and any new automation, service or expenditure.
- Execute frozen-install, relevant regression, type and build checks against the exact remediation revision; validate supported native dependency/packaging paths where feasible. Record before/after resolved versions, advisories, remaining exposure and qualified platforms. Verify no unrelated analytical or UI changes.
- Require documented disposition for each material finding, with owner-approved exceptions, rationale, compensating controls and expiry/review date where needed. Establish a proportionate repeatable dependency-review process without enabling unattended updates or new CI triggers by default. Release qualification VA-QA-014 depends on security closure; no distribution or affected integration use before the applicable security disposition.

Separate feature branch and owner assignment required. No remediation implementation in VA-GOV-001.

---

## Future packages

| Package | Objective and acceptance boundary |
| --- | --- |
| VA-FUT-015 | Route planning: evaluate local/remote routing, privacy, licensing and route export; require explicit provider approval |
| VA-FUT-016 | Pre-built individual workout library: versioned workout schema, intervals/targets, validation and export |
| VA-FUT-017 | Pre-built training plans: calendar, workout references, progression and editable scheduling |
| VA-FUT-018 | Training plan recommendations: explainable recommendations using qualified profile/load, safety and uncertainty; no unsupported prescription |
| VA-FUT-019 | Wahoo DTL: investigate published method and reference evidence, qualify or withhold; do not claim proprietary equivalence |
| VA-FUT-020 | Wahoo 4DP: effective-dated NM, AC, MAP and FTP, measured versus estimated provenance and qualification |
| VA-FUT-021 | Expanded analytics: define each metric contract, evidence, test vectors and limitations before implementation |
| VA-FUT-022 | Categorisation: purpose Race/Training/Free Ride, race format Criterium/Scratch/Handicap, environment Outdoor/Indoor/Virtual, classification provenance and editable metadata; avoid mutually exclusive virtual/race categories |

Future scopes are deferred, not authorised. No timeline or resource estimates are represented as measured.
