# Execution checkpoint

## Project context

VeloAnalytics Modified is a public, independent non-commercial fork. Original copyright, scientific attribution and licence remain binding. React, TypeScript, Vite, Recharts and Tauri; localStorage and IndexedDB. Native identifier: `com.damiengreig.veloanalytics.modified`. Preserve source files, storage and import/export contracts. Do not distribute unqualified modified binaries.

## Current scope

Status: in-progress.

VA-ATH-004 is owner accepted and integrated (PR #6). VA-UI-024 owner accepted and integrated via PR #7 at `da7f482a1549ceb12550c3bc3cabc64f0fbab1f8` on 2026-12-04 AWST; preserve the demonstrated desktop-web qualification limits. VA-UI-025 is active. [ROADMAP](docs/ROADMAP.md) owns lifecycle and sequencing, [DECISIONS](docs/DECISIONS.md) records authority, [DESIGN](docs/DESIGN.md) records architecture, [CHANGES](CHANGES.md) records evolution, and [WORK-PACKAGES](docs/WORK-PACKAGES.md) retains scope, acceptance and review evidence. Prior accepted baseline packages VA-GOV-001, VA-SEC-023, VA-UI-002 and VA-UI-003 are integrated.

## Delivered capability and evidence

- Effective-dated physiological parameters with baseline version 0, same-day history, historical correction and deletion/resequencing; Athlete Summary, today's configuration and Parameter History in that order. Current date uses device-local calendar on render/reload, not the historical fallback timezone.
- Schema 3 global editable power/HR percentage ranges, unbounded final zones, archived schema-1/2 zone evidence. Settings owns zones/equipment and explicit IANA Local Timezone. Zone groups and timezone commit together via Save Settings; unrelated live-save semantics retained. Original source files and unrelated keys preserved. Maintain recoverable private backups.
- Source-attributed activity profile snapshots, separate W' estimate/applied provenance, affected-result withholding and guarded single/batch refresh. Original-source processing required for unattributed legacy caches or changed virtual-power mass. Metric Analysis and general smoothing independently persisted/exported; general range 1–60, existing sample-window algorithm.
- Qualified runtime/test revision `7e17ad803ece071cf483ad43314131988f59cf72`, 2026-12-04 AWST: owner-local 138/138 regression PASS, zero failed/skipped/cancelled, TypeScript lint, production build, repository preservation and preview PASS. Owner browser acceptance through V92; V51/V53 provisional browser evidence supplemented by synthetic numerical cases. Batch screenshot: 8/8 qualified, zero blocked. See [technical receipt](docs/WORK-PACKAGES.md#final-owner-local-technical-receipt-2026-12-04-awst) and [self-review](docs/WORK-PACKAGES.md#final-engineering-self-review-and-qualification-disposition-2026-12-04-awst). Independent review not performed; no native, scientific accuracy, multi-tab/concurrent stress or live provider qualification claimed.
- Security baseline Node 24.23.0, Bun 1.4.5, Rust 1.100.1; frozen Bun lock with lifecycle scripts blocked. Prior dependency audit evidence retained under VA-SEC-023. D7 accepted inactive chrono 0.4.45 (RUSTSEC-2026-0543); reassess dependency/feature/target changes by 2027-03-02 or before release qualification. No new dependency changes or release authority.
- Retained limits: mixed Tauri filesystem import warning and integrated accessibility/release checks VA-QA-014; source/date uncertainty and blocked legacy refresh; current-day reference not updated by background timer; exact duration/coverage semantics not introduced. PCO/rider position VA-DYN-007. Current AOS at `bb7555eacac3c81f35e04939fefd90c19c8b4193` applied by manual retrieval; verify current instructions on resumption.

## VA-UI-024 completion evidence

- Qualified runtime/test revision `7e8a669a0466958ed19374ad56f5a9c1a0671ecd`: owner-local 154/154 regression cases, TypeScript lint, production build, clean repository and preview PASS. F01–F05 confirmed; F06 qualified PASS. Recalculation 7/7 qualified, eight dated cycling activities, no unresolved or blocked records. Original FIT fallback execution trace and independent original-byte hash evidence not supplied; no broader recovery guarantee. See final receipt in WORK-PACKAGES.md.
- Retained VA-QA-014 findings: existing Tauri filesystem import warning, Recharts nonpositive chart measurement warnings, form id/name and label accessibility issues. Honey DNS error appears extension-related. Agent self-review and owner-local evidence, no independent reviewer or native build. Actual workflow is manual main-only non-publishing native build, not PR CI. No release, merge or deployment action.

## VA-UI-025 qualification evidence

- Runtime/test revision `fd0eae1616d4c0a9939f11b28fb5dcf421ea0755`: owner-local 164/164 regression cases, TypeScript lint, production build, clean repository and localhost preview PASS. All V01–V14 owner-confirmed. Owner LM Studio (Bionic) live streaming and completed response demonstrated; actual export file creation and model/server details not verified. No scientific advice validation.
- Owner has no valid cloud provider API keys. Cloud live authentication and inference remain unqualified, as do other local adapters. Retain all seven supported configuration choices. Previous HTTP errors do not establish authentication or precise root cause.
- Owner reported clipping of the left-hand angular annotations on both pedal balance/phase charts; follow-up acceptance recorded under VA-DYN-007. No chart code change. Accessibility and build warning remain VA-QA-014.

## Next authorised action

VA-UI-025 on `feature/va-ui-025-restore-velo-coach`, draft PR #8: functional qualification and fresh owner-local audits complete. Bun reports no advisories; Cargo reports zero vulnerabilities but a new pin-project-lite 0.2.18 yanked warning in addition to the previously accepted inactive chrono warning. Maintainer v0.2.19 changelog confirms a soundness-related fix; native reachability and application exploitability not established. Owner disposition required: recommend preserve bounded browser-only qualification and separately authorise targeted native dependency maintenance before any native build/release qualification; alternative is remediate within current scope with explicit authority and requalification. No dependency update, advisory suppression, native build, merge or release performed. Runtime/test evidence remains at fd0eae1616d4c0a9939f11b28fb5dcf421ea0755. Status-specific error messages remain non-blocking recommendation. No cloud keys or additional desktop acceptance required for unchanged web runtime. Recheck exact branch head and reconcile owner decision before Ready for Review.
