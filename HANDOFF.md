# Execution checkpoint

## Project context

VeloAnalytics Modified is a public, independent non-commercial fork of VeloAnalytics. Original copyright, scientific attribution and licence remain binding. The stack is React, TypeScript, Vite, Recharts and Tauri; storage is localStorage and IndexedDB. Product identity is VeloAnalytics Modified and the native identifier is `com.damiengreig.veloanalytics.modified`. Preserve storage and import/export contracts; do not release unqualified modified binaries.

## Current scope

Status: awaiting-review-qualification. VA-ATH-004, effective-dated athlete configurations and summary, is implemented and owner-local qualified. [ROADMAP](docs/ROADMAP.md) owns lifecycle; [DECISIONS](docs/DECISIONS.md) records authority; [DESIGN](docs/DESIGN.md) records architecture; [CHANGES](CHANGES.md) records changes; [WORK-PACKAGES](docs/WORK-PACKAGES.md) retains detailed scope and evidence. Prior packages VA-GOV-001, VA-SEC-023, VA-UI-002 and VA-UI-003 are accepted and integrated (PRs #2–#5). VA-UI-003 accepted base c39ee43cd5a0594054e9653ed7c3b6acb344afd8.

## Evidence and resumption

- VA-ATH-004 qualified runtime/test revision `97e53d08afa2d2853f1fe7fef79fed34ebd6eb93` on 2026-12-04 AWST: owner-local 123/123 tests, TypeScript lint, production build, preservation and preview startup PASS. Owner confirmed V56–V60 and earlier Stage A, V52, V54, V55. See [final evidence](docs/WORK-PACKAGES.md#final-owner-local-qualification-and-browser-confirmation-2026-12-04-awst) for provenance, provisional V51/V53 browser coverage and earlier qualification. No new owner-local functional checks identified for unchanged candidate.
- Canonical schema 3 uses global editable power/HR percentage ranges with unbounded terminal zones; archived schema-1/2 zone history remains inactive and exported. Preserve private recoverable configuration backups; archived evidence is not a byte-identical rollback export. Physiological SCD versions, baseline corrections, deletion/resequencing, effective activity attribution and stale-result withholding/refresh remain. Current Athlete parameters use today's device-local date on render/reload; no date or timezone form controls; dated version editing retained. Existing fallback activity timezone retained internally. No midnight timer or new historical timezone inference.
- Security baseline: Node 24.23.0, Bun 1.4.5, Rust 1.100.1; frozen Bun lock with lifecycle scripts blocked. Previous dependency audit, security qualification and owner browser evidence retained in [VA-SEC-023](docs/WORK-PACKAGES.md#va-sec-023--dependency-security-audit-and-remediation). D7 accepted inactive chrono 0.4.45 (RUSTSEC-2026-0543); reassess dependency/feature/target changes and by 2027-03-02 or before release qualification. No native compilation, installer, live provider, comprehensive licence inventory or scientific accuracy qualification asserted.
- Follow-up issues remain in the established roadmap: VA-CHT-005 chart sizing/composition, VA-ACT-006 Activity layout, VA-DYN-007 independent PCO/position visibility and provenance, VA-ANA-009 zone duration semantics, VA-QA-014 accessibility, bundle/mixed Tauri import and release checks. No follow-on implementation authorised.
- AOS `bb7555eacac3c81f35e04939fefd90c19c8b4193` applied by manual retrieval; verify current AOS and repository instructions on resumption. Native skill invocation and independent reviewer participation not established.

Remaining: scope-first implementation review across the material base-to-head boundary, independent review applicability/disposition, final package acceptance. Next authorised action: finish applicable review gates on the existing VA-ATH-004 feature branch, then reconcile evidence and owner readiness authority. PR #6 observed draft on 2026-12-04. No CI claim. Owner retains merge, release and new scope authority; no worktrees, force pushes, private-data commits or new session transfer without explicit request.

### Review checkpoint (2026-12-04 AWST)

ATH-R01 identified: UTC-only FIT timestamps lack a local date without an explicit fallback timezone, and new profiles have no ordinary UI to set fallback after its removal from Athlete Configuration. This is a source-supported limitation of the existing attribution contract, not a failed browser test. Retain today's-only Athlete UI and historical source-evidence safeguards. Owner decision required on separate timezone setting versus accepting the limitation and deferring source-aware attribution work. See [review evidence](docs/WORK-PACKAGES.md#scope-first-review-checkpoint-historical-activity-timezone-access-2026-12-04-awst). Full diff/caller review not yet certified; no independent reviewer dispatched. Runtime/test qualification remains valid; no runtime change. PR remains draft. Next authorised action: resolve finding under owner authority and reconcile remaining review before readiness.

### ATH-R01 remediation checkpoint (2026-12-04 AWST)

Owner approved Option B, explicit fallback activity timezone in Settings > General. Implemented through existing canonical profile persistence, with blank clearing, IANA validation, stale-edit protection and persisted value display. Athlete remains today-only; historical source evidence and unknown-date safeguards unchanged. ATH-R02 message corrected. Revised runtime/test candidate requires 127-case regression, lint/build, focused Settings browser checks and final review; earlier owner-local evidence retained for unchanged behaviour. See [WORK-PACKAGES](docs/WORK-PACKAGES.md#ath-r01-authorised-remediation-2026-12-04-awst). No final acceptance, readiness or merge claim.

### Timezone picklist checkpoint (2026-12-04 AWST)

V61–V64 owner-confirmed at `72ab5b74dff12696fa004ff2fea662508075f02f`. Owner requested valid IANA timezone selection rather than free text. Native select uses runtime enumeration, UTC, unset and existing valid saved alias; unsupported enumeration degrades explicitly to UTC/saved value. Current Athlete clock and historical resolver unchanged. See [WORK-PACKAGES](docs/WORK-PACKAGES.md#timezone-picklist-refinement-2026-12-04-awst). Full 129-case regression, lint/build and focused picklist browser qualification pending; no complete 127-case receipt supplied in current turn. No readiness/merge claim.

### Single Settings save checkpoint (2026-12-04 AWST)

Owner requested Local Timezone label and only shared Save Settings for its persistence. Implemented draft selection, conditional canonical commit before modal close, error stays open on General. Closing discards unsaved timezone draft; unrelated settings retain existing live-update semantics. Existing timezone catalogue/resolver unchanged. 130 expected regression cases, lint/build and focused browser checks pending. Prior screenshot confirms visible picklist; V65–V68 not explicitly confirmed. See [WORK-PACKAGES](docs/WORK-PACKAGES.md#single-settings-save-refinement-2026-12-04-awst). PR draft; no merge/readiness claim.

### Configuration ownership checkpoint (2026-12-04 AWST)

V65–V70 owner-confirmed. Owner requested zones and equipment configuration exclusively in Settings; extracted existing zone UI into Settings Zones, retained existing Equipment editor and removed Athlete duplicates and obsolete collapse controls. Athlete retains physiological configuration, history and summary. Settings copy/FAQ/design reconciled. Zone-specific save and equipment live persistence retained. 131 expected regression cases, lint/build, focused relocation acceptance and review closure pending; no fresh full 130-case console receipt. See [WORK-PACKAGES](docs/WORK-PACKAGES.md#configuration-ownership-relocation-2026-12-04-awst). PR draft; no merge/readiness claim.

### V74 remediation and follow-on package checkpoint (2026-12-04 AWST)

V71–V73 and V75–V77 confirmed; V74 failed. Implemented two independent staged zone editors, single canonical Settings save and warning-level Recalculate for affected cache entries with blocked-reason reporting. No original reimport, selection mutation or change to unrelated live-saving preferences. Full 134-case expected regression, lint/build and targeted owner qualification pending. VA-UI-024 Proposed in roadmap and work packages for Athlete Performance rename, shared date selector and left Activity History pane; definition only, no follow-on implementation. PR remains draft pending qualification and review.

### Presentation refinement checkpoint (2026-12-04 AWST)

V74a–g and V78–81 owner-confirmed for `b9693755e6e6dbfb0aff197390601981ddaa2619`; screenshot shows 8/8 processed, 8 qualified, 0 blocked. Removed redundant zone row Edit actions, aligned three table columns, orange plural group toggles; moved Athlete Summary above configuration and history. Presentation only, zone draft and bulk refresh logic unchanged. Expected regression inventory 135; complete technical receipt and focused final browser checks pending. VA-UI-024 remains Proposed; final review and independent review disposition outstanding. PR remains draft.

### Tabular editor and smoothing checkpoint (2026-12-04 AWST)

V82–85 confirmed for `e46525d31056bf9d18a52f3427d43ecd5cec8de2`. Implemented compact tabular zone editors with orange Delete and retained Add Zone and shared save. Metric Analysis independent persisted smoothing preference (Raw default), General 1–60 with existing key and W' Balance display scope; both preferences export/restore independently. Existing smoothing algorithm unchanged. 138 expected cases, full regression/lint/build, focused acceptance and review outstanding. No fresh console receipt. PR draft; VA-UI-024 remains Proposed.

### Owner browser acceptance checkpoint (2026-12-04 AWST)

V86–V92 confirmed for `7e17ad803ece071cf483ad43314131988f59cf72`; all planned owner browser checks now addressed, including V74 remediation. Screenshots confirm tabular zone editors. Current 138-case regression, lint/build and preservation console receipt remains outstanding; last evidenced complete run was 123/123 at 97e53d08afa2d2853f1fe7fef79fed34ebd6eb93. Documentation-only checkpoint; no runtime/test changes. Final scope-first review, independent review disposition and package-level acceptance pending. PR #6 remains draft; roadmap Implemented. Next action: reconcile current technical evidence and complete review before readiness. VA-UI-024 remains Proposed.

### Final technical qualification checkpoint (2026-12-04 AWST)

Owner-local exact runtime `7e17ad803ece071cf483ad43314131988f59cf72`: 138/138 regression PASS, lint, production build (25.32 s), repository preservation and preview PASS. V86–92 and prior owner browser qualification retained. Documentation-only delta verified. Existing Vite mixed import warning VA-QA-014. See [technical receipt](docs/WORK-PACKAGES.md#final-owner-local-technical-receipt-2026-12-04-awst). No outstanding planned browser or technical rerun for unchanged runtime. Remaining: complete scope-first engineering review, independent review disposition, package acceptance and readiness authority. PR #6 remains draft, no merge or CI claim. VA-UI-024 Proposed.
