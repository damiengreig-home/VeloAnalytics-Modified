# Project handoff

> Template version: 2.5

## Project context

- **Purpose / current capabilities:** VeloAnalytics Modified is a public, independent, non-commercial Modified Version of VeloAnalytics (original copyright Bruce H. Kraus). It provides local-first cycling analysis: effective-dated athlete configuration, Activity analysis (Metric Analysis, Metric Curve, Best Splits, By Gradient, Details, Cycling Dynamics, Custom chart), Performance history (historical metric curves, PMC, dose and volume), Velo Coach (text-only, explicit opt-in) and persistent historical curves in IndexedDB schema 2.
- **Architecture / operating model:** React, TypeScript, Vite, Recharts and Tauri; localStorage and IndexedDB. Original `.FIT` and CSV sources, storage keys and import/export contracts are preserved; derived curves are rebuildable. Native identifier `com.damiengreig.veloanalytics.modified`.
- **Current maturity / consequential constraints:** web desktop scope owner-qualified; no native build, release, independent review or scientific accuracy qualification. Toolchain pins Node 24.23.0, Bun 1.4.5, Rust 1.100.1 with frozen Bun lock and blocked lifecycle scripts. Accepted D7: inactive `chrono` 0.4.45 (RUSTSEC-2026-0543), reassess by 2027-03-02 or before release qualification.
- **Source of context:** `AGENTS.md`, `CONTEXT.md`, `docs/DESIGN.md`, `docs/DEPENDENCY_SECURITY.md`.

## Current execution state

- **Repository:** `damiengreig-home/VeloAnalytics-Modified`
- **Observed at:** 2026-12-30. The revision below identifies the dated integrated baseline.
- **Observed integrated baseline:** `17ffbe331eadfa25c7b9fdf344177f29746fbf83` on `main`, following the [VA-ANA-009 integration](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/17).
- **Current or last completed work package:** VA-HIS-010 | Period-aware overview and catalogue analytics
- **Status:** blocked
- **Last contributing agent/session:** Codex on behalf of the owner
- **Scope and exclusions:** Selected cycling activities have elapsed zone timelines and distributions for power, HR and cadence. The established one-second Metric Curve, its winning-offset CSV and the 13-duration historical comparison keep their existing methods. Private source processing, native builds, release and scientific acceptance require separate authority.

## Completed and verified

- **VA-HIS-010:** The applied cycling period supplies the overview, exact-ID table and chart summaries. Synthetic tests cover metric availability, calendar boundaries and catalogue-only aggregation. Isolated Chrome exercised both themes, custom dates, focus and restore, same-name activity selection and scrolling through 1,500 rows.
- **VA-ANA-009:** One selected-activity result supplies both the zone timeline and distribution. A synthetic 601-record ride classifies exactly 600 seconds with its final record excluded. Configured cadence survives guarded save and optional bundle restore. Power and HR retain the activity's attributable thresholds and stale-receipt safeguards. No backfill is required.
- **VA-ANA-009 automated checks:** Node 24.23.0 passed 306 tests across 46 modules. TypeScript lint, the scripts-disabled frozen Bun 1.4.5 install, Bun audit, the production web build and app and dense-worker HTTP checks passed.
- **VA-ANA-009 Coach context:** The selected activity uses shared elapsed zone calculations. Incomplete metric coverage withholds that metric from the numbered zone fields. The 601-record regression confirmed 600 seconds and independent metric withholding.
- **VA-ANA-009 synthetic desktop:** Isolated Chrome exercised configured and unconfigured cadence, invalid boundary feedback, saved-range reload, both themes, earlier and later thresholds, all-missing HR, non-cycling zone presentation and display smoothing. The 600-second cadence case reconciled to 60 seconds Coasting, 480 in the configured band and 60 Unknown. Both downloaded PNGs and the downloaded cadence settings JSON were verified.

- **VA-ANA-008 synthetic web qualification:** The overlap oracle and isolated Chrome fixture passed. All 3,600 points returned for the selected metric in the one-, four- and eight-hour workloads. The longest measured worker response was 997 ms. Chrome exercised metric and activity switching, active worker termination, exact CSV rows and the Performance sparse label.
- **Historical compatibility:** The 120-, 500- and 1,500-activity fixtures passed, with no jobs on reopen and one calculation on append. The 1,500-activity warm maxima were 5.9 ms for Activity and 74.9 ms for period queries. IndexedDB schema and compact method version remain unchanged.

- **VA-DYN-007:** Platform Centre Offset (PCO) and rider position have independent Auto, Show and Hide settings with backward-compatible backup and restore. PCO preserves signed recorded values and marks short per-pedal carry. Rider position is timed with a verified running timer and reports transitions, unknown position and unqualified intervals. Earlier cached values remain withheld when provenance is missing.
- **Synthetic verification:** The pinned FIT decoder and normaliser were exercised with signed and zero PCO, invalid fields, position codes, timer events, conflicting data and irregular windows. The isolated desktop fixture exercised available and missing metrics, settings persistence, and angular labels in light and dark themes at 1120 and 1440 pixel widths. Downloaded CSV and PNG contents and real-device data were outside this browser check.

- **Delivered outcome:** The five Activity tabs, catalogue selection and sport-specific views are retained. Activity changes clear the previous rename draft and discard obsolete weather. Original-file fallback exports stay local to their source recording. Valid zero-axis coordinates and measured-zero lap readings are retained. VA-ATH-027 and the VA-HIS-011 initial curves remain accepted and integrated.
- **VA-ACT-006 technical validation:** Node 24.23.0 ran 287 tests across 43 explicitly selected modules. TypeScript lint, frozen scripts-disabled Bun install, Bun audit and production build with loopback HTML and asset HTTP checks passed. Isolated desktop checks exercised switching, late mocked weather, route availability and partial lap output. On 2026-12-19 AWST, the owner confirmed OpenStreetMap and Google Maps on the synthetic Equator and Meridian rides in Codex, Edge and Chrome Incognito, and confirmed the Indoor Cycling filter and cycling-only PMC.
- **Prior validation:** Historical owner-local ordinary-build qualification at `433fce972db911e4f5e36006b6d3c7f067c2bcec` on 2026-12-18 passed 283 Node tests, TypeScript, build and 12 browser fixtures, including both 1,500-activity scale workloads and targeted original-FIT recovery. Earlier D8 independent static review and synthetic V01–V21 acceptance retain their own revision scope. See [archived evidence](docs/archive/WORK-PACKAGES.md) and [DECISIONS](docs/DECISIONS.md).

## Remaining work and dependencies

- **Remaining in authorised scope:** VA-HIS-010 owner desktop acceptance and resolution of the ws audit findings. See the [zone method](docs/METHODOLOGY.md#cycling-training-zone-coverage-va-ana-009) and [design contract](docs/DESIGN.md#selected-activity-elapsed-zones-va-ana-009).
- **Blockers / waiting conditions:** The approved es-toolkit 1.53.1 update cleared GHSA-mc5p-3gj7-h877. Bun audit still reports four high-severity ws 8.23.1 advisories on both the original and updated lockfiles. A separate ws update requires owner authority.
- **Other roadmap work:** VA-QA-014 retains wider accessibility, Tauri import and Recharts measurement follow-ups.
- **Deferred work:** historical zones tranche (gated by VA-ANA-009 and VA-HIS-010) and dense historical comparison. VA-DYN-007 downloaded CSV and PNG contents remain integrated QA follow-ups.

## Consequential decisions and authority

- **Constraints and rationale affecting resumption:** IndexedDB schema 2 and athlete profile schema 4 are forward-only relative to the preceding builds. Close older tabs and keep a verified source and configuration backup before any private activation. Never open a synthetic qualification database with another build or private origin. Use one writing tab: catalogue localStorage and IndexedDB are separate transactions.
- **Owner questions / approvals:** Original-source recovery of private activities, scientific acceptance and the historical zones tranche remain separate owner decisions.
- **Current permission boundaries:** this file grants no authority. Owner alone merges, releases, deploys and accepts scientific methods.

## Git, PR and acceptance state

- **Working tree and branch visibility:** Reverify the active checkout and branch on resumption.
- **PR / CI / review:** [PR #12](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/12) and [PR #13](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/13) merged on 2026-12-18 AWST. The repository workflow is manual, main-only native build.
- **Merge / deployment:** VA-ATH-027, VA-ACT-006, VA-DYN-007 and VA-ANA-008 are integrated at the dated baseline above. Private deployment has no recorded qualification.
- **Evidence limitations:** The Activity weather race used controlled responses. Desktop checks used disposable synthetic data. The ordinary-build 1,500-activity historical workload reached 208.7 ms maximum period query time against a 250 ms target. Sampled main-thread lag was 275.5 ms. Physical quota exhaustion, worker peak memory, private-scale import and adversarial multi-tab catalogue edits remain unqualified.

## Resumption instructions

- **Next authorised action:** Recheck VA-HIS-010 validation following resolution of the ws findings.
- **Minimum verification:** Confirm Git state, audit outcome and VA-HIS-010 desktop acceptance.
- **When to consult deeper sources:** See [Design](docs/DESIGN.md) sections 6–7 for contracts and [Decisions](docs/DECISIONS.md) for authority.
- **Session and model:** Use engineering reasoning for the scoped technical qualification. Escalate unexplained numerical or worker lifecycle failures.
- **Closure condition if no active work:** the authorised implementation has completed its technical checks. Further implementation requires owner assignment.

## Authoritative references

- **AGENTS:** `./AGENTS.md`
- **ROADMAP:** `./docs/ROADMAP.md`
- **DECISIONS:** `./docs/DECISIONS.md`
- **CHANGELOG:** `./CHANGES.md` (root; required by `LICENSE`)
- **Design / specifications / evidence:** `./docs/DESIGN.md`, `./CONTEXT.md`
