# Changes to VeloAnalytics Modified

Copyright © Bruce H. Kraus. All rights reserved. Distributed under the original [VeloAnalytics Software License v1.1](LICENSE).

## 2026-12-02

Contributor identifier: ChatGPT (on behalf of fork owner).

- Identified this repository as an independent Modified Version in the README and retained original copyright, licence and upstream attribution.
- Added a static architecture and cycling dynamics review, proposed three-page design, roadmap and bounded work packages.
- Added a separate fork governance adapter referencing canonical AOS, local ticket guidance, decision register and operational checkpoint; preserved original AGENTS.md instructions.
- Documented source availability, missing-data semantics and optional visibility for PCO and rider position.
- Documentation only: no application, binary, build, workflow or analytical calculation changes. At this baseline, the application title and About notice still required modification before distributing an executable Modified Version.

### VA-GOV-001 application identity and release safeguards

Contributor identifier: ChatGPT (on behalf of fork owner).

- Identified the web application, header, Help overview and Legal notice, metadata, package, native desktop templates and intended binary names as VeloAnalytics Modified; preserved the inherited version and the original licence, attribution and scientific methodology.
- Isolated native snapshot paths and reserved fork-specific deep-link routing, with native coach prompts withheld pending qualified routing; web shortcut URLs use their current application origin and no longer target the upstream hosted application. Retained database keys and import/export contracts; automatic migration and native shortcut registration remain unqualified.
- Replaced tag-driven release publication with explicitly confirmed, main-branch, fork-only manual builds using read-only repository permissions and temporary, unqualified workflow artefacts. Bundled licence and change records; selected the existing Bun lockfile for frozen installs without dependency upgrades.
- Clarified upstream download links, modified the undeployed landing page identity, removed upstream sitemap/site verification metadata and corrected desktop build, installation, migration and native integration guidance. No release or deployment performed.
- Added focused source-level identity and workflow safeguard regression checks. Executable web and native validation remain separate from static source verification.

- Recorded exact-revision web validation and allocated VA-SEC-023 to address inherited dependency security, lifecycle-script restrictions and reproducibility before release qualification. No dependency changes in this follow-up.

### VA-SEC-023 dependency security (initial safeguards)

Contributor identifier: ChatGPT (on behalf of fork owner).

- Restricted Vite development and preview defaults to localhost; replaced workflow Tauri initialisation through npx with the installed CLI and aligned the local build guide.
- Added focused source regression assertions for these safeguards. Dependency versions, lockfiles and existing analytical and storage contracts are unchanged at this checkpoint. Full advisory inventory, candidate dependency remediation and executable validation remain outstanding.
- Recorded the owner-local baseline audit and advisory inventory; pinned all five existing workflow action references to the commits resolved from their previous tags and pinned Bun 1.4.5. No dependency versions or lockfiles changed. Action pinning does not establish the security of action implementation; remaining toolchain and native resolution work is open.
- Recorded the hash-verified lock-only remediation candidate and empty registry advisory result; pinned Node 24.23.0 and Rust 1.100.1, and explicitly suppressed dependency lifecycle scripts in the manual workflow. Exact dependency files still await transfer; no executable or native qualification claimed.
- Applied the reviewed Bun lock and manifest at `5f44e6fbccb074dcd3e38268300540ca1d895098`, retired the stale npm lock and added an explicit regression assertion for the single-lockfile policy; executable and native validation remain outstanding.
- Recorded inactive chrono in the default feature graph and prepared fail-closed native lock checks and locked Cargo runner arguments. Exact Cargo.lock transfer and production-feature qualification are pending; no advisory suppression or risk acceptance applied.
- Integrated the audited Cargo lockfile, recorded successful default and production feature reachability and lock guard tests, updated three action pins to stable Node 24 releases, disabled setup caching and documented repeatable dependency reviews. Native packaging and workflow execution remain unqualified.
- Recorded owner acceptance of the inactive chrono maintenance-warning disposition and focused browser evidence against the qualified frontend build, with remaining diagnostic and persistence evidence limits. No runtime implementation changes, publication or native compilation.
- Recorded final owner-attested runtime checks and clean repository preservation; scoped dependency security implementation and qualification complete, pending owner package acceptance and integration.

### VA-UI-002 UI decommissioning

- Retired Apple Siri/Intelligence, Velo Coach, voice interaction, Sleep Trends, Recovery Status/readiness and PulseOX/Respiration analysis surfaces and related invocation paths.
- Relocated map and weather controls to General settings and preserved Sleep, HRV and health CSV exports in Maintenance. Existing data stores, activity ingestion, Garmin sync, other analytics and configuration contracts are unchanged.
- Disabled snapshot publication and native intent/AI/voice command entry points and retired the unused app-level Gemini capability declaration; preserved historical files and dependency graphs. Native runtime qualification and owner acceptance remain outstanding.

- Recorded successful scoped web qualification and owner-local regression/build evidence; tracked non-blocking form accessibility, chart sizing, zone duration and build observations for subsequent packages. Pending owner acceptance and integration.

### VA-UI-003 three-page navigation and shared state

Contributor identifier: ChatGPT (on behalf of fork owner).

- Reconciled VA-UI-002 owner acceptance and integration.
- Introduced Athlete, Activity and Activity History page composition with shared application lifecycle, URL-backed navigation, contextual settings and current-page section controls.
- Separated historical catalogue, filters, comparison and charts from active activity presentation; guarded asynchronous selection and preserved background import/sync behaviour by design.
- Improved navigation, upload and settings accessibility semantics, Help and focused regression coverage. Executable qualification and owner acceptance remain outstanding.

- Corrected the duplicate Athlete equipment collection/panel prop identified by owner-local TypeScript validation; added focused regression coverage. Prior 22/22 tests passed, compilation failed; corrected candidate requires requalification.

- Labelled the Activity equipment selector and restored visible keyboard focus; corrected the existing manual W' settings unit label to joules, consistent with the unchanged numeric contract. Added focused regression tests; corrected candidate requalification outstanding.

- Corrected the equipment selector regression's JSX extraction after a false-negative owner-local result (24/25). Application source unchanged; executable qualification remains outstanding.

- Recorded final owner-local 25/25 regression, lint, build and preservation PASS and completed targeted browser confirmation. Scoped web qualification complete; owner package acceptance and merge pending.

### VA-ATH-004 effective-dated athlete configurations and summary

Contributor identifier: ChatGPT (on behalf of fork owner).

- Reconciled VA-UI-003 owner acceptance and integration; recorded VA-ATH-004 D1–D8 owner authority.
- Added isolated typed temporal profile validation, effective-date resolution, explicit fallback provenance, record revision checks, input-key comparison and synthetic behavioural tests. Application integration and qualified execution remain outstanding.

- Added standalone legacy profile migration, single-key persistence and versioned profile-bundle validation with synthetic tests; no application wiring or existing settings changes. First resolver increment passed seven isolated behavioural tests on a non-qualified agent runtime.

- Replaced setter-before-reload v1 settings restore with validated, synchronous and verified persistence plus compensating rollback; retained legacy zone and metric snapshot shapes. Version-2 restore and full qualification remain outstanding.
- Added source-attributable activity-start metadata through FIT, CSV, Garmin, manual logging and history; ambiguous/synthetic display timestamps cannot establish an effective date. No change to existing calculation inputs, source telemetry timestamps or activity identity. Added synthetic regression definitions; executable qualification pending.

- Integrated canonical athlete settings and dated Athlete editor, v2 archive export/restore and v1 undated fallback merge; retained legacy source keys and explicitly attributed compatibility mappings.
- Applied activity-specific profile snapshots, estimate/manual/default W' receipts, targeted historical refresh and stale-result withholding; retained original files and activity identity. Reconciled chart/reference labels, history scope, startup/persistence failures and Help; added boundary, archive and refresh regression definitions. Exact-revision executable qualification and owner acceptance remain outstanding.

- Recorded 65/65 owner-local regression passes and corrected two TypeScript narrowing defects identified by lint. Corrected candidate qualification remains outstanding.

- Applied owner-requested Athlete parameter and current-zone tables, contextual dated zone editing and UI-only removal of run pace and swim speed thresholds; preserved multisport data and calculations. Added focused source regression coverage.

- Implemented owner-requested linked lower zone boundary editing, read-only upper thresholds, contiguous zone insertion/removal and actionable record validation messages beside Save. Added four behavioural regression cases; qualification outstanding.

- Separated Configuration history into its own initially collapsed Athlete panel with global expansion integration and shared exact-record editing. Recorded owner zone adjacency acceptance and outstanding qualification gates.

- Replaced configuration history cards with separately sorted Parameter History and Zone History tables, retaining exact-record editing and effective intervals. Recorded owner confirmation of panel controls and zone persistence.

- Added explicit atomic Type 2 effective version transitions for athlete parameters and complete zone sets, distinct from same-interval corrections. History preserves superseded effective values and date boundaries; added transition and UI contract regressions.

- Distinguished stable per-kind SCD business versions from technical write revisions, retained version on correction/closure and allocated new versions only for new intervals. Updated tables and regression definitions for legacy storage, zone sets and calculation receipt compatibility.

- Enforced owner-directed SCD operation by originating section: history correction only, Athlete configuration and current zones new effective version only. Removed operation selector; same-day version creation fails without replacing the original record. Added focused behavioural tests and save guards.

- Accepted same-day new effective versions, retaining empty superseded intervals without resolving them for activities; tightened overlap validation and history tie ordering. Refined Athlete Edit labels, separate training zone tables and undated baseline history rows. Added tests for same-day versions, cache identity, persistence and table layout.

- Refined configuration history into parameter, power and HR tables with trailing Edit actions on every row, explicit baseline dates/version 0 and editable canonical baseline fallbacks. Added correction, invalidation and archive regression definitions.

- Derived continuous athlete/zone version boundaries, baseline end dates and final open intervals; added confirmed dated version deletion, predecessor/baseline reconciliation and persistent version allocation high-water marks. Simplified configuration history headings and displayed version 0 for fallback inputs. Added regression coverage.

- Resequenced retained parameter versions following deletion and introduced independent numbered-zone histories with schema-2 profile migration, date-specific composition, selected correction/deletion, derived shared upper boundaries and independent version numbering. Added migration, persistence, projection and receipt regression definitions; recorded owner acceptance and revised V30 requirement.

- Corrected V34: version creation compares complete effective zone ranges, producing separate dated records for both sides of an edited shared threshold. Added one-time migration of missing adjoining range histories and updated regression cases; preserved accepted independent deletion and resequencing semantics.

- Enforced date/range consistency for zone-history mutations across effective transitions. Corrected uniquely linked neighbouring dates and compatible upper boundaries without allocating business versions; reject incompatible edits/deletions and preserve existing unaffected history. Recorded V34 acceptance and historical consistency defect.

- Owner-authorised simplification: global power and HR zone ranges, independent zone editor, unbounded terminal HR zone, physiological Parameter History only, schema-3 migration with archived legacy zone history and current-policy receipt invalidation. Removed obsolete dated-zone mutation code and adapted regression definitions.

- Added explicit terminal-range classification and historical global-zone refresh regression definitions; focused migration and receipt tests 7/7 pass in agent scratch qualification. Full application and owner-local acceptance pending.

- Corrected native Node TypeScript import resolution in the analytical consumer dependency chain after owner-local 117 passing cases and one module-load failure; full consumer tests and build qualification pending.
- Simplified Athlete Configuration to today's local effective parameters; removed inspection and timezone input controls without changing historical version editing or existing activity attribution.
- Relocated explicit fallback activity timezone to general Settings; current Athlete parameters remain based on today's device-local date, with source-attributed activity resolution unchanged.
- Replaced fallback activity timezone free text with a runtime IANA picklist, explicit UTC and unset, preserving valid saved aliases.
- Renamed timezone control Local Timezone and consolidated its persistence into Save Settings.
- Moved global zone configuration into Settings > Zones and retained equipment management solely in Settings > Equipment; Athlete retains physiological parameters, history and summary.
- Consolidated power and HR zone editing into one Settings save, added guarded bulk recalculation for stale activity caches, and defined VA-UI-024 follow-on navigation scope.
- Simplified zone tables to three aligned columns and orange group-level edit toggles; ordered Athlete Summary before configuration and history.
- Converted zone editors to tables and separated persisted Metric Analysis smoothing from general chart smoothing (1–60); retained existing smoothing algorithm.

### VA-UI-024 (in progress)

- Retain legacy route and introduce Performance label; relocate activity catalogue and provide cycling subtype filters. No qualification claimed.
- Group retained activity panels into the approved five tabs, put map on Overview, compact existing metric cards, expose edit and confirmed delete actions, and add Performance chart grid/expanded view. Runtime validation pending.

- Add shared inclusive cycling Performance scope, qualified date membership and coverage, period best curves and scoped comparisons, independent load/volume buckets, PMC carry-in and explicit summary dates. Preserve selected Activity benchmarks and current PMC. Update Help and guard catalogue/header deletion against concurrent work. Add focused regression fixtures; all candidate runtime gates remain unrun.
- Desktop feedback: in-pane catalogue collapse, conditional Custom period date pickers, and differentiated source-date diagnostics. Original-source legacy refresh remains unresolved. Runtime qualification pending.
- Metric Analysis uses one overlaid chart with unit-specific axes, retained cursor locking and opposing CP labels. Added source-level and date diagnostic regression cases; unexecuted.
- Implement approved Activity Details scorecard with grouped metadata and retained exports. Recalculate can recover legacy FIT calculations from retained original bytes without deletion/reimport. Keep unknown dates and unsupported recovery explicitly blocked. VA-UI-025 separately authorised; no provider or Apple/Siri changes.
- Refine Details to Metric/Min/Avg/Max, local source time and separate xPower row; move Ascent into timing, hide dedicated W' Balance tab while retaining metric series. Add guarded catalogue Refresh All. Separate dose/RI from PMC, retain weekly/monthly/yearly and add daily grain, align chart dimensions and move focus controls into pane headers. Tests added/updated; runtime qualification pending.

---

### VA-UI-025 initial Intelligence configuration

- Restored the Intelligence settings tab and seven non-Apple provider choices, configurable model and base prompt, cycling-specific factory presets and session-only supported authentication fields. Excluded coaching credentials from new configuration exports and removed cloud coach environment-key defaults. Existing legacy credentials remain inactive. Coach dispatch and qualified context restoration remain outstanding; no live provider access or native qualification.
- Added a text-only Velo Coach drawer with explicit opt-in context and exact request preview, cancellation, bounded streaming and safe plain-text response rendering. Retained provider protocol concepts while removing retired native and wellness dispatch paths; candidate is unqualified for live or native provider use.
- Corrected opaque Coach drawer background, context availability explanations, credential-free local review with send blocked without required credentials, explicit cancellation revocation and Coach form identifiers. No qualification bypass.

---

### VA-SEC-026 native dependency remediation

- Replace the yanked native pin-project-lite 0.2.18 lock entry with owner-approved Cargo-generated 0.2.19. No other dependency, manifest, application code, licence, workflow or native permission changes. Owner-local candidate resolution and raw advisory evidence reviewed; existing inactive chrono maintenance warning remains subject to D7. Owner-local final qualification passed 164 regression cases, lint, web build, fresh Bun audit, locked guard and HTTP smoke; prior browser/FIT evidence retained for unchanged frontend scope. No fresh FIT runtime or native build/release qualification; owner acceptance separate.

### VA-CHT-005 custom charts and reference overlays (2026-12-05, Damien Greig / assisted implementation)

- Add a dedicated Activity Custom chart with four axis field picklists, one multi-field axis at a time, semantic compatibility, explicit series associations and line/scatter rendering. Preserve the accepted Metric Analysis and Cycling Dynamics layouts.
- Add optional Metric Analysis average references and Power Curve/Historical Power Curve power-zone shading with labelled CP basis. Retain existing scientific calculations, duration samples, storage and dependency locks. Focused synthetic tests passed; complete desktop web qualification remains outstanding.

- 2026-12-17: Owner-authorised targeted semver 6.3.1 to 6.3.2 security patch for GHSA-rfgr-cjwv-66j6. Adopt exact owner-local Bun-generated lock blob after registry/archive and isolated audit qualification. Preserve manifest and unrelated dependencies; equivalent executable mapping verified. Full web and visual qualification outstanding; no native execution or advisory suppression.

- 2026-12-17 owner desktop refinement, first tranche: remove master and analytical section expand/collapse controls, keep catalogue width and chart focus; add daily Volume Trends, rename Activity tab to Analysis and align Show Averages with Ride Metrics. Simplify Custom to one X field, multiple Y metrics, title-case labels, distinct colours and explicit shared raw mixed-unit scale. New Metric Curve, Best Splits, gradient table and Details scorecard remain outstanding under documented analytical contract. Revised candidate requires requalification.

- 2026-12-17 owner continuation: implement activity Metric Curve with four metrics and conditional CP/maximum HR zones, shared exact covered-duration Best Splits, geometry-qualified By Gradient and restructured Details with cadence-active duration, observed ratio, descent, per-kilo power, derived torque and grade/elevation/temperature statistics. No historical cache, profile, source, persistence or dependency changes; existing export contracts preserved. Sixteen focused executable tests passed; full owner-local qualification and desktop acceptance outstanding.

- 2026-12-17: Activity Metric Curve adds All Time Best, 90 Day Best and applied CP. Performance Metric Curve replaces the legacy displayed historical power panel with the shared duration engine, selectable metrics, conditional zones, All Time/Period Best (one Best for All Time) and current CP. Read-only session scan with explicit coverage; match training dose selector sizing to Volume Trends. Prior candidate 184/184 and HTTP PASS; revised candidate requalification required.

- 2026-12-17: Final owner presentation corrections: numeric duration and grade values without parenthetical qualifiers, retain coverage and definitions in notes; explicit Metric Curve legend/tooltip order; stable regular font weights and non-animated opaque tooltips for Metric Curve and PMC. Prior candidate 191/191 and HTTP PASS; revised exact-head qualification pending.

- 2026-12-17: Record VA-CHT-005 owner-local technical/HTTP qualification (194/194 at d772f640c90afced6060c1adbe5a5ff9b6dcd386); final visual confirmation outstanding. Owner approved D17–D27 and priority-next VA-HIS-011 persistent, incremental effective-dated historical metrics; reconcile dependencies and retain later historical zone/dense-duration scope. Documentation only; no implementation of persistent history or additional dependency changes.

- 2026-12-17: Owner confirmed VA-CHT-005 final desktop checks R53–R59. Technical and HTTP evidence at d772f64 remains applicable to unchanged implementation. Close implementation checkpoint; historical scalability and as-of comparisons remain prioritised VA-HIS-011. Documentation only; no release or integration claimed.

---

### VA-HIS-011 initial compact reference aggregation (2026-12-17 AWST)

Contributor identifier: ChatGPT (on behalf of fork owner).

- Recorded owner-approved physical storage and lifecycle design; reconciled VA-CHT-005 acceptance and integration.
- Added a pure compact curve reference aggregator, date and expiry change-point index, deterministic contributor provenance and focused synthetic tests. Existing telemetry engine, database schema and chart consumers remain unchanged at this checkpoint. No performance, migration or browser qualification claimed.

- Added versioned compact activity-curve records with SHA-256 analytical identity, metric coverage and explicit unavailable interval offsets. Prepared non-destructive IndexedDB schema-version-2 helper and synthetic browser regression fixture; production storage activation remains deferred. No browser qualification claimed.

- Prepared atomic version-2 source mutation and invalidation transactions, revision-guarded refresh, compact curve reuse and dirty-date tracking; production schema activation remains deferred. Removed automatic source-row deletion during archive deduplication. Added synthetic transaction regression fixtures; browser execution remains unqualified.

- Added compact catalogue reconciliation and persisted per-activity job ownership, expiry, cancellation and revision-guarded commits. Added dedicated historical curve worker and synthetic browser fixture; production scheduling and publication remain outstanding. No browser qualification claimed.

- Added incremental compact historical change-point reconstruction, guarded generation publication and indexed historical comparison queries with contributor provenance and exclusion counts. Existing application consumers remain unchanged pending lifecycle integration and browser qualification.

- Prepared version-aware application storage mutation adapters, commit-before-catalogue deletion and guarded original-file-only caching for Garmin exports; restricted strength summary edits to their edited fields. Production opener remains at version 1 pending scheduler and query integration. Added focused backfill tests and synthetic original-cache browser fixture.

- Connected persistent historical scheduling, source-change notifications, guarded catalogue and query coordination, Activity as-of and Performance period consumers behind a temporary VITE_HISTORICAL_CURVES_V2=true qualification switch. Added bounded scheduling tests and integration source assertions. Existing default database remains version 1 pending qualification.

### VA-HIS-011 activation candidate (2026-12-17)

- Owner-local desktop acceptance confirmed following technical, representative-scale and concurrent-context qualification of the preceding opt-in implementation.
- Use the shared persistent historical database schema and coordinator in ordinary builds; remove the temporary qualification switch and legacy runtime scan/write fallback. Retain source rows and file custody through the previously qualified non-destructive schema upgrade.
- Final exact-head regression and review remain required before integration. No private database migration or deployment performed.


### VA-ATH-027 single Reference Critical Power preparation (2026-12-18)

- Added validated schema-4 profile and retired CP archive, explicit idempotent migration and verified startup persistence, archive-preserving parameter/zone edits and configuration restore compatibility. Legacy override values remain inactive archive evidence; no private migration or default application activation.
- Prepared version-2 calculation receipts and the manual CP processor adapter using qualified effective Reference CP. Added version-aware integrity and model compatibility checks; guarded historical catalogue and derivative reconciliation, editor/display integration and approved-toolchain qualification remain outstanding.
- Added synthetic storage, failure and receipt tests. See [archived work-package evidence](docs/archive/WORK-PACKAGES.md) for observed checks and limitations.
- Integrated schema-4 editor/history, reference provenance and Coach projection behind an isolated synthetic qualification-only startup/restore policy. Added guarded equivalent/recalculated receipt replacement retaining original receipt evidence through the historical source transaction. Numerical reuse remains conditional on existing fingerprint, method, source revision and generation authority.
- Added synthetic desktop qualification fixture and expanded tests. The actual browser migration, full approved-toolchain regression and production activation remain outstanding.
- Prepared an exact-head owner-local synthetic qualification runner and a migration-specific 120/500/1500-activity scale fixture. Runner parser tests and syntax gates passed; actual approved Windows, browser and scale execution remain outstanding.
- Corrected the owner qualification snapshot extractor after an early tracked-byte mismatch. Raw Git object extraction and per-object integrity verification replace checkout-converted archive content; protected identities and fail-closed checks remain unchanged.
- Retain complete local fixture failure evidence with compact qualification receipts and add a digest-bound, provenance-labelled continuation for outstanding synthetic scale and desktop checks.
- Corrected D8 review findings: preserve original receipt across later recovery, withhold unresolved cycling dates, reject malformed stored estimation evidence and verify catalogue persistence before qualification. Added focused regressions and isolated desktop interrupted-write/reload/retry checks. Independent static closure complete; fresh exact-head qualification outstanding.
- D9 approved: make the qualified single-reference schema-4 startup and restore policy unconditional in ordinary builds; retain archival and refresh safeguards, remove the application-only qualification gate and require fresh ordinary-build and full isolated synthetic qualification. Private migration and integration remain excluded.

### Documentation consolidation after PR #12

- Reconciled the reorganised roadmap and architecture design with the integrated VA-ATH-027 decisions and qualification. Recorded the VA-HIS-011 initial-tranche acceptance and retained the historical zones dependencies.
- Consolidated current project guidance and package scope in their canonical records and moved the prior documents to the archive.
- Updated the qualification runner continuation allowlists after the work-package evidence moved to the archive.

## 2026-12-19

### VA-ACT-006 Activity page and retained functionality

Contributor identifier: Codex (on behalf of fork owner).

- Clear activity-name drafts when another recording opens, keep recovered original-export bytes with the originating recording, and suppress weather results from earlier selections.
- Retain valid zero-valued coordinates in routes, map focus and track exports. Show unavailable lap readings separately from measured zero, with empty values in the corresponding CSV fields.
- Added regression checks and an isolated synthetic catalogue for desktop Activity qualification.
- Clarified map-provider failures and improved notice legibility, corrected the indoor cycling fixture subtype, and removed the combined PMC control. Training-load views use cycling activities.

### VA-DYN-007 Cycling dynamics provenance and visibility

Contributor identifier: Codex (on behalf of fork owner).

- Added independent application and backup preferences for PCO and rider position, with Auto as both defaults.
- Preserved signed measured PCO, qualified short per-pedal carry, and based rider-position duration and power on timestamp and timer evidence. Withheld legacy PCO and position that lacked provenance.
- Updated Cycling Dynamics cards, timeline, exports and angular dial labels. Added synthetic FIT, timing, availability and restore regressions.

## 2026-12-21

### VA-ANA-008 Dense-duration activity metric engine

Contributor identifier: Codex (on behalf of fork owner).

- Calculate exact one-second activity curve points up to 60 minutes for power, speed, heart rate and cadence within qualified coverage.
- Calculate the selected metric in a cancellable worker and export exact values and winning window offsets. Retain the fixed-duration historical comparison and existing storage schema.
- Document the current activity analytics data model and the local-date requirement for cycling calculation.

## 2026-12-22

### VA-ANA-009 Cycling zone timeline and cadence zones

Contributor identifier: Codex (on behalf of fork owner).

- Show elapsed power, heart rate and cadence timelines and distributions for selected cycling activities, including unknown coverage and activity-applied reference information.
- Add rider-configured RPM ranges in Settings → Zones, with measured zero shown as Coasting. Persist the ranges through the shared save and configuration backup.
- Add synthetic timing, restore and desktop scenarios. Retain historical comparison methods and non-cycling zone presentation.
- Use qualified elapsed power and heart-rate zones in the optional Coach activity context. Withhold incomplete distributions.

## 2026-12-30

Contributor identifier: Codex (on behalf of fork owner).

- Add the VA-HIS-010 Performance overview and exact-ID activity table. Show available totals and metric coverage for the applied cycling period.
- Align volume and training dose summaries with catalogue contributions. Retain full precision until display and limit very wide calendar charts to occupied buckets.
- Add synthetic regression coverage for missing values, duplicate names, date boundaries, independent grains and catalogue scale.
- Update the transitive es-toolkit resolution to 1.53.1 for GHSA-mc5p-3gj7-h877.
