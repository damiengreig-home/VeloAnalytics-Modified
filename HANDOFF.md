# Execution checkpoint

## Project context

VeloAnalytics Modified is a public, independent non-commercial fork. Original copyright, scientific attribution and licence remain binding. React, TypeScript, Vite, Recharts and Tauri; localStorage and IndexedDB. Native identifier: `com.damiengreig.veloanalytics.modified`. Preserve source files, storage and import/export contracts. Do not distribute unqualified modified binaries.

## Current scope

Status: in-progress.

VA-ATH-004 is owner accepted and integrated (PR #6). VA-UI-024 authorised, desktop design refined and implementation in progress. [ROADMAP](docs/ROADMAP.md) owns lifecycle and sequencing, [DECISIONS](docs/DECISIONS.md) records authority, [DESIGN](docs/DESIGN.md) records architecture, [CHANGES](CHANGES.md) records evolution, and [WORK-PACKAGES](docs/WORK-PACKAGES.md) retains scope, acceptance and review evidence. Prior accepted baseline packages VA-GOV-001, VA-SEC-023, VA-UI-002 and VA-UI-003 are integrated.

## Delivered capability and evidence

- Effective-dated physiological parameters with baseline version 0, same-day history, historical correction and deletion/resequencing; Athlete Summary, today's configuration and Parameter History in that order. Current date uses device-local calendar on render/reload, not the historical fallback timezone.
- Schema 3 global editable power/HR percentage ranges, unbounded final zones, archived schema-1/2 zone evidence. Settings owns zones/equipment and explicit IANA Local Timezone. Zone groups and timezone commit together via Save Settings; unrelated live-save semantics retained. Original source files and unrelated keys preserved. Maintain recoverable private backups.
- Source-attributed activity profile snapshots, separate W' estimate/applied provenance, affected-result withholding and guarded single/batch refresh. Original-source processing required for unattributed legacy caches or changed virtual-power mass. Metric Analysis and general smoothing independently persisted/exported; general range 1–60, existing sample-window algorithm.
- Qualified runtime/test revision `7e17ad803ece071cf483ad43314131988f59cf72`, 2026-12-04 AWST: owner-local 138/138 regression PASS, zero failed/skipped/cancelled, TypeScript lint, production build, repository preservation and preview PASS. Owner browser acceptance through V92; V51/V53 provisional browser evidence supplemented by synthetic numerical cases. Batch screenshot: 8/8 qualified, zero blocked. See [technical receipt](docs/WORK-PACKAGES.md#final-owner-local-technical-receipt-2026-12-04-awst) and [self-review](docs/WORK-PACKAGES.md#final-engineering-self-review-and-qualification-disposition-2026-12-04-awst). Independent review not performed; no native, scientific accuracy, multi-tab/concurrent stress or live provider qualification claimed.
- Security baseline Node 24.23.0, Bun 1.4.5, Rust 1.100.1; frozen Bun lock with lifecycle scripts blocked. Prior dependency audit evidence retained under VA-SEC-023. D7 accepted inactive chrono 0.4.45 (RUSTSEC-2026-0543); reassess dependency/feature/target changes by 2027-03-02 or before release qualification. No new dependency changes or release authority.
- Retained limits: mixed Tauri filesystem import warning and integrated accessibility/release checks VA-QA-014; source/date uncertainty and blocked legacy refresh; current-day reference not updated by background timer; exact duration/coverage semantics not introduced. PCO/rider position VA-DYN-007. Current AOS at `bb7555eacac3c81f35e04939fefd90c19c8b4193` applied by manual retrieval; verify current instructions on resumption.

## Next authorised action

Continue VA-UI-024 on feature/va-ui-024-athlete-performance-navigation. Candidate desktop UI and shared date/cycling scope committed; source review and governance reconciliation performed. Complete exact-head regression, TypeScript lint, build, browser qualification and any necessary corrections, particularly period boundaries, PMC predecessors, identity, empty and blocked states, catalogue scroll/collapse and chart focus. Candidate remains unqualified; keep PR draft. No release or merge authority. Direct container Git failed DNS; Bun unavailable. Repository connector writes available.

Desktop feedback: user reports eight unresolved dates and seven legacy refresh blocks; deleted/reloaded locally. Do not request further deletion. Catalogue and Custom controls revised; date diagnostics added, source repair remains unresolved. Activity Details concepts require owner approval. Restore Velo Coach without Apple/Siri subject to provider/security review. Exact-head runtime validation pending.

Latest UI candidate 62b82fd1e24d0054553a8a832190107925749c59 plus documentation reconciliation: one chart, distinct unit axes, CP labels and tests added. VA-UI-025 allocated as proposed separate restoration package; no provider or Apple/Siri enabled. Retain draft PR #7; do not treat unresolved-date diagnostics as repaired source evidence.

D8–D10 confirmed. Details scorecard and original FIT recovery candidate committed; exact-head runtime and data preservation acceptance pending. VA-UI-025 authorised separately after VA-UI-024. No AI or Apple/Siri integration enabled. Keep PR #7 Draft.

Current VA-UI-024 desktop refinements: Activity statistics and catalogue Refresh All (04def890489e9352af4554bc8aea6ef50f199e50), separate dose/RI and equal chart sizing (d0d0503f3203ef5324c1633311953c1d8e464776), guard and documentation refinement. Standalone W' Balance hidden; calculations and Metric Analysis series retained. Local timezone must be configured for source time; xPower not renamed NP. StdDev deferred recommendation. Owner-local exact-head regression/lint/build, UI acceptance and legacy recovery preservation still outstanding. Direct Git DNS failure reconfirmed and Bun absent. Do not move PR #7 out of Draft before qualification. VA-UI-025 remains separately authorised, not commenced.
