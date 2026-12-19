# Project handoff

> Template version: 2.5

## Project context

- **Purpose / current capabilities:** VeloAnalytics Modified is a public, independent, non-commercial Modified Version of VeloAnalytics (original copyright Bruce H. Kraus). It provides local-first cycling analysis: effective-dated athlete configuration, Activity analysis (Metric Analysis, Metric Curve, Best Splits, By Gradient, Details, Cycling Dynamics, Custom chart), Performance history (historical metric curves, PMC, dose and volume), Velo Coach (text-only, explicit opt-in) and persistent historical curves in IndexedDB schema 2.
- **Architecture / operating model:** React, TypeScript, Vite, Recharts and Tauri; localStorage and IndexedDB. Original `.FIT` and CSV sources, storage keys and import/export contracts are preserved; derived curves are rebuildable. Native identifier `com.damiengreig.veloanalytics.modified`.
- **Current maturity / consequential constraints:** web desktop scope owner-qualified; no native build, release, independent review or scientific accuracy qualification. Toolchain pins Node 24.23.0, Bun 1.4.5, Rust 1.100.1 with frozen Bun lock and blocked lifecycle scripts. Accepted D7: inactive `chrono` 0.4.45 (RUSTSEC-2026-0543), reassess by 2027-03-02 or before release qualification.
- **Source of context:** `AGENTS.md`, `CONTEXT.md`, `docs/DESIGN.md`, `docs/DEPENDENCY_SECURITY.md`.

## Current execution state

- **Repository:** `damiengreig-home/VeloAnalytics-Modified`
- **Observed at:** 2026-12-19 AWST. The revision below identifies the dated integrated baseline.
- **Observed integrated baseline:** `13d59a4a08f47c74874bb297934f08197106a357` on `main`, following the [VA-ACT-006 integration](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/14).
- **Current or last completed work package:** VA-DYN-007 | Cycling dynamics provenance and visibility
- **Status:** no-active-work
- **Last contributing agent/session:** Codex on behalf of the owner
- **Scope and exclusions:** FIT and CSV cycling dynamics evidence, scoped preferences, Cycling Dynamics charts and exports, and isolated synthetic desktop checks. Private source processing, native builds, release and scientific acceptance require separate authority.

## Completed and verified

- **VA-DYN-007:** Platform Centre Offset (PCO) and rider position have independent Auto, Show and Hide settings with backward-compatible backup and restore. PCO preserves signed recorded values and marks short per-pedal carry. Rider position is timed with a verified running timer and reports transitions, unknown position and unqualified intervals. Earlier cached values remain withheld when provenance is missing.
- **Synthetic verification:** The pinned FIT decoder and normaliser were exercised with signed and zero PCO, invalid fields, position codes, timer events, conflicting data and irregular windows. The isolated desktop fixture exercised available and missing metrics, settings persistence, and angular labels in light and dark themes at 1120 and 1440 pixel widths. Downloaded CSV and PNG contents and real-device data were outside this browser check.

- **Delivered outcome:** The five Activity tabs, catalogue selection and sport-specific views are retained. Activity changes clear the previous rename draft and discard obsolete weather. Original-file fallback exports stay local to their source recording. Valid zero-axis coordinates and measured-zero lap readings are retained. VA-ATH-027 and the VA-HIS-011 initial curves remain accepted and integrated.
- **VA-ACT-006 technical validation:** Node 24.23.0 ran 287 tests across 43 explicitly selected modules. TypeScript lint, frozen scripts-disabled Bun install, Bun audit and production build with loopback HTML and asset HTTP checks passed. Isolated desktop checks exercised switching, late mocked weather, route availability and partial lap output. On 2026-12-19 AWST, the owner confirmed OpenStreetMap and Google Maps on the synthetic Equator and Meridian rides in Codex, Edge and Chrome Incognito, and confirmed the Indoor Cycling filter and cycling-only PMC.
- **Prior validation:** Historical owner-local ordinary-build qualification at `433fce972db911e4f5e36006b6d3c7f067c2bcec` on 2026-12-18 passed 283 Node tests, TypeScript, build and 12 browser fixtures, including both 1,500-activity scale workloads and targeted original-FIT recovery. Earlier D8 independent static review and synthetic V01–V21 acceptance retain their own revision scope. See [archived evidence](docs/archive/WORK-PACKAGES.md) and [DECISIONS](docs/DECISIONS.md).

## Remaining work and dependencies

- **Remaining in authorised scope:** None.
- **Blockers / waiting conditions:** None in the completed implementation scope.
- **Other roadmap work:** VA-QA-014 retains wider accessibility, Tauri import and Recharts measurement follow-ups.
- **Deferred work:** historical zones tranche (gated by VA-ANA-009, VA-HIS-010); dense durations (gated by VA-ANA-008).

## Consequential decisions and authority

- **Constraints and rationale affecting resumption:** IndexedDB schema 2 and athlete profile schema 4 are forward-only relative to the preceding builds. Close older tabs and keep a verified source and configuration backup before any private activation. Never open a synthetic qualification database with another build or private origin. Use one writing tab: catalogue localStorage and IndexedDB are separate transactions.
- **Owner questions / approvals:** Original-source recovery of private activities, scientific acceptance and the historical zones tranche remain separate owner decisions.
- **Current permission boundaries:** this file grants no authority. Owner alone merges, releases, deploys and accepts scientific methods.

## Git, PR and acceptance state

- **Working tree and branch visibility:** Reverify the active checkout and branch on resumption.
- **PR / CI / review:** [PR #12](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/12) and [PR #13](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/13) merged on 2026-12-18 AWST. The repository workflow is manual, main-only native build.
- **Merge / deployment:** VA-ATH-027 and VA-ACT-006 are integrated at the dated baseline above. Private deployment has no recorded qualification.
- **Evidence limitations:** The Activity weather race used controlled responses. Desktop checks used disposable synthetic data. The ordinary-build 1,500-activity historical workload reached 208.7 ms maximum period query time against a 250 ms target. Sampled main-thread lag was 275.5 ms. Physical quota exhaustion, worker peak memory, private-scale import and adversarial multi-tab catalogue edits remain unqualified.

## Resumption instructions

- **Next authorised action:** None for a closed implementation scope; reopening requires owner assignment.
- **Minimum verification:** Confirm Git state and the scope and lifecycle status of the next specifically assigned package.
- **When to consult deeper sources:** See [Design](docs/DESIGN.md) sections 6–7 for contracts and [Decisions](docs/DECISIONS.md) for authority.
- **Session and model:** Choose effort once the owner assigns new work.
- **Closure condition if no active work:** the integrated implementation scope is complete. Further implementation requires owner assignment.

## Authoritative references

- **AGENTS:** `./AGENTS.md`
- **ROADMAP:** `./docs/ROADMAP.md`
- **DECISIONS:** `./docs/DECISIONS.md`
- **CHANGELOG:** `./CHANGES.md` (root; required by `LICENSE`)
- **Design / specifications / evidence:** `./docs/DESIGN.md`, `./CONTEXT.md`
