# Execution checkpoint

## Project context

VeloAnalytics Modified is a public, independent non-commercial fork. Original copyright, scientific attribution and licence remain binding. React, TypeScript, Vite, Recharts and Tauri; localStorage and IndexedDB. Native identifier: `com.damiengreig.veloanalytics.modified`. Preserve source files, storage and import/export contracts. Do not distribute unqualified modified binaries.

## Current scope

Status: in-progress. Active package: VA-HIS-011 initial persistent effective-dated metric curve tranche. VA-CHT-005 owner accepted and integrated via PR #10 at f886edc2f0162486db852d09e52dddd06a7da962 on 2026-12-17 AWST.

VA-ATH-004 is owner accepted and integrated (PR #6). VA-UI-024 owner accepted and integrated via PR #7 at `da7f482a1549ceb12550c3bc3cabc64f0fbab1f8` on 2026-12-04 AWST; preserve the demonstrated desktop-web qualification limits. VA-UI-025 owner accepted and integrated via PR #8 at `7893aecbacda88da695fdb62c43e41bee69bbb7f` on 2026-12-04 AWST within bounded desktop web scope. [ROADMAP](docs/ROADMAP.md) owns lifecycle and sequencing, [DECISIONS](docs/DECISIONS.md) records authority, [DESIGN](docs/DESIGN.md) records architecture, [CHANGES](CHANGES.md) records evolution, and [WORK-PACKAGES](docs/WORK-PACKAGES.md) retains scope, acceptance and review evidence. Prior accepted baseline packages VA-GOV-001, VA-SEC-023, VA-UI-002 and VA-UI-003 are integrated.

## Delivered capability and evidence

- Effective-dated physiological parameters with baseline version 0, same-day history, historical correction and deletion/resequencing; Athlete Summary, today's configuration and Parameter History in that order. Current date uses device-local calendar on render/reload, not the historical fallback timezone.
- Schema 3 global editable power/HR percentage ranges, unbounded final zones, archived schema-1/2 zone evidence. Settings owns zones/equipment and explicit IANA Local Timezone. Zone groups and timezone commit together via Save Settings; unrelated live-save semantics retained. Original source files and unrelated keys preserved. Maintain recoverable private backups.
- Source-attributed activity profile snapshots, separate W' estimate/applied provenance, affected-result withholding and guarded single/batch refresh. Original-source processing required for unattributed legacy caches or changed virtual-power mass. Metric Analysis and general smoothing independently persisted/exported; general range 1–60, existing sample-window algorithm.
- Qualified runtime/test revision `7e17ad803ece071cf483ad43314131988f59cf72`, 2026-12-04 AWST: owner-local 138/138 regression PASS, zero failed/skipped/cancelled, TypeScript lint, production build, repository preservation and preview PASS. Owner browser acceptance through V92; V51/V53 provisional browser evidence supplemented by synthetic numerical cases. Batch screenshot: 8/8 qualified, zero blocked. See [technical receipt](docs/WORK-PACKAGES.md#final-owner-local-technical-receipt-2026-12-04-awst) and [self-review](docs/WORK-PACKAGES.md#final-engineering-self-review-and-qualification-disposition-2026-12-04-awst). Independent review not performed; no native, scientific accuracy, multi-tab/concurrent stress or live provider qualification claimed.
- Security baseline Node 24.23.0, Bun 1.4.5, Rust 1.100.1; frozen Bun lock with lifecycle scripts blocked. Prior dependency audit evidence retained under VA-SEC-023. D7 accepted inactive chrono 0.4.45 (RUSTSEC-2026-0543); reassess dependency/feature/target changes by 2027-03-02 or before release qualification. VA-SEC-026 targets only the native pin-project-lite entry; no release authority.
- Retained limits: mixed Tauri filesystem import warning and integrated accessibility/release checks VA-QA-014; source/date uncertainty and blocked legacy refresh; current-day reference not updated by background timer; exact duration/coverage semantics not introduced. PCO/rider position VA-DYN-007. Current AOS at `bb7555eacac3c81f35e04939fefd90c19c8b4193` applied by manual retrieval; verify current instructions on resumption.

## VA-UI-024 completion evidence

- Qualified runtime/test revision `7e8a669a0466958ed19374ad56f5a9c1a0671ecd`: owner-local 154/154 regression cases, TypeScript lint, production build, clean repository and preview PASS. F01–F05 confirmed; F06 qualified PASS. Recalculation 7/7 qualified, eight dated cycling activities, no unresolved or blocked records. Original FIT fallback execution trace and independent original-byte hash evidence not supplied; no broader recovery guarantee. See final receipt in WORK-PACKAGES.md.
- Retained VA-QA-014 findings: existing Tauri filesystem import warning, Recharts nonpositive chart measurement warnings, form id/name and label accessibility issues. Honey DNS error appears extension-related. Agent self-review and owner-local evidence, no independent reviewer or native build. Actual workflow is manual main-only non-publishing native build, not PR CI. No release, merge or deployment action.

## VA-UI-025 qualification evidence

- Runtime/test revision `fd0eae1616d4c0a9939f11b28fb5dcf421ea0755`: owner-local 164/164 regression cases, TypeScript lint, production build, clean repository and localhost preview PASS. All V01–V14 owner-confirmed. Owner LM Studio (Bionic) live streaming and completed response demonstrated; actual export file creation and model/server details not verified. No scientific advice validation.
- Owner has no valid cloud provider API keys. Cloud live authentication and inference remain unqualified, as do other local adapters. Retain all seven supported configuration choices. Previous HTTP errors do not establish authentication or precise root cause.
- Owner reported clipping of the left-hand angular annotations on both pedal balance/phase charts; follow-up acceptance recorded under VA-DYN-007. No chart code change. Accessibility and build warning remain VA-QA-014.

## Security disposition

- Fresh owner-local audit at b2597b32b366aea57d64585fcf646c78e37e92db: zero Bun advisories, zero Cargo vulnerabilities, existing inactive chrono warning and new yanked pin-project-lite 0.2.18 warning. Owner explicitly selected Option A. Browser-only scope accepted for security disposition; native build and release qualification blocked pending VA-SEC-026 acceptance. No suppression, dependency update or native execution.
- VA-SEC-026 owner accepted and integrated via PR #9 at aa3b3e222cb4e5e87c458a9475d0e61a2aecda82; owner-local native resolution and bounded web qualification retained. VA-QA-014 remediation prerequisite satisfied; separate native execution and release gates remain. See WORK-PACKAGES.md and DEPENDENCY_SECURITY.md for scope and gates.

## VA-SEC-026 candidate evidence

- Owner-local receipt 2026-12-04T10:13:50.6808680Z, baseline `7893aecbacda88da695fdb62c43e41bee69bbb7f`: targeted Cargo update, 471 packages unchanged in count, exact candidate blob `92d5f14c142686885f7a7ebe772dc0b27f7214ee`. Both scans zero vulnerabilities, candidate only D7 chrono warning; eight default/production platform feature trees confirm pin-project-lite active and chrono inactive. Locked metadata and repository preservation passed. Agent verified uploaded archive and raw evidence. Native compilation remains prohibited.
- Owner-local executable receipt at `478cb776b7bff6e79801684d6c851e9cbf17564c`, 2026-12-04T10:25:36.1748961Z: 236 tracked files verified, Bun zero returned advisories, frozen install 359 packages/two blocked postinstalls, 164/164 regression tests, lint, production web build, loopback HTTP smoke, native guard positive/negative/restored and preservation PASS. Agent scope-first review confirms only the targeted lock entry and governance documents changed. Prior browser/FIT evidence applies to unchanged frontend scope; no fresh browser-rendering or FIT-byte import, independent reviewer, native execution or scientific qualification. See work-package evidence for exact hashes and provenance.

## VA-CHT-005 implementation and qualification checkpoint

- VA-CHT-005 implemented: simplified one-X/multiple-Y Custom chart, average reference lines, always-visible desktop panels, daily Volume Trends, Details scorecard, shared Activity/Performance Metric Curve, Best Splits, By Gradient, historical comparisons and final presentation corrections. Preserve qualified semver 6.3.2 remediation and other dependencies. Full evidence and prior revision history in [WORK-PACKAGES](docs/WORK-PACKAGES.md).
- Tested executable revision `d772f640c90afced6060c1adbe5a5ff9b6dcd386`: owner-local 194/194 tests, audit empty, frozen install, lint/build, HTTP asset hashes and repository preservation PASS, 2026-12-17T09:35:06.5009203Z. Documentation-only disposition does not alter executable or dependency blobs. Owner explicitly confirmed final visual acceptance R53–R59 on 2026-12-17 AWST, including hover stability, ordering and both themes. No independent review, native build or scientific provenance qualification claimed.
- Owner reported repeated historical catalogue scans; approved D17–D27 and prioritised VA-HIS-011 as the next delivery after VA-CHT-005 acceptance and integration. Known performance limitation remains until that implementation. Do not load the full historical dataset as a scale-qualified workflow.
- Preserve VA-DYN-007 clipped angular labels and VA-QA-014 accessibility/measurement follow-ups. Owner alone integrates.

## VA-HIS-011 active checkpoint

- Owner assigned implementation and approved P1–P8; see [DESIGN](docs/DESIGN.md) and [DECISIONS](docs/DECISIONS.md). The authorised branch is feature/va-his-011-persistent-historical-metric-curves from verified baseline f886edc2f0162486db852d09e52dddd06a7da962.
- Initial pure compact reference aggregation and focused tests added; not integrated with storage or charts. Isolated Node 22.16.0 execution with only the existing metric/duration declarations as a dependency fixture passed four new tests. This is not full repository, TypeScript, browser or scale qualification; initial red was missing module, not an observed behavioural regression. Full Node 24.23.0/Bun 1.4.5 environment unavailable to this session. No database migration, source mutation or PR review performed.
- AOS retrieved at bb7555eacac3c81f35e04939fefd90c19c8b4193; compatible planning and test practices manually applied using pinned Superpowers instruction sources. Native skills and independent review not performed. No other repository writes.

- Derivative record/fingerprint and schema-version-2 preparation implemented in separate modules. Existing application storage entry remains at version 1. Source epoch, pending state and store keys defined; source mutation, persistent job ownership and publication not yet implemented. Five new focused Node tests and four existing compact-index tests passed in a source mirror using extracted existing numerical functions, Node 22.16.0. Initial missing-module red only. Browser fixture added; Chromium 144.0.7559.96 loopback navigation was blocked by administrator policy before fixture execution. No browser migration PASS, full type check or repository validation claimed. Interval offsets explicitly unavailable in the current record contract.

## Next authorised action

Complete caller inventory and atomic source mutation/invalidation contracts, execute the synthetic version-1 browser fixture in a permitted environment, and activate the migration only with consistent lifecycle integration. Implement persistent worker/job and query contracts on the same branch. Verify actual toolchain and supported browser; keep derivatives withheld until a qualified generation is published. Complete exact-head regression, security, performance and review gates before owner acceptance. Historical zones and dense durations remain deferred; native build, release and owner merge excluded.
