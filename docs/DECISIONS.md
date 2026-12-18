# Decision register
| Date | Decision | Authority | Status |
| --- | --- | --- | --- |
| 2026-12-02 | Rename fork VeloAnalytics-Modified; prepare documentation-only PR | Owner request and confirmed rename | Recorded |
| 2026-12-02 | Preserve original instructions and isolate AOS adapter | Owner request | Recorded |
| 2026-12-02 | Three pages, named modules, chart and historical enhancements; future backlog | Owner request | Scope recorded |
| 2026-12-02 | Independent visibility for PCO and rider position when unavailable | Owner request | Requirement recorded |
| 2026-12-02 | Retain current stack; automatic availability with overrides; shared module interfaces and phased delivery | Agent recommendation | Proposed |
| 2026-12-02 | Exact time-grain, coverage, cadence zone thresholds, profile migration, comparison periods and trend-line methodology | Owner review required where materially unresolved | Proposed |
| 2026-12-02 | VA-GOV-001 D1–D5: retain product name VeloAnalytics Modified, distinct native identifier, preserve storage contracts with explicit export/import, manual build-only workflow and inherited 2.0.1 version | Owner instruction to continue following recommended proposal | Authorised |
| 2026-12-02 | VA-GOV-001: use existing Bun lock for frozen installs; npm lock has inherited dependency drift; change package identity only in both lockfiles | Scoped engineering decision; no dependency upgrade authorised | Implemented |
| 2026-12-02 | VA-GOV-001: remove upstream sitemap and verification/canonical metadata; retain upstream downloads as explicitly labelled references; no fork deployment | Scoped engineering decision | Implemented |
| 2026-12-02 | Allocate VA-SEC-023 for dependency security audit and remediation; make it a prerequisite of VA-QA-014 | Owner requested security package; release dependency and priority proposed by agent | Recorded |
| 2026-12-02 | VA-GOV-001 owner accepted; PR #2 integrated at 9a25c4a074705be4053e5bf0205228e633943e14; outstanding qualification limits retained | Owner confirmation and observed merge | Accepted |
| 2026-12-02 | VA-SEC-023 D1–D6 Option A: authoritative Bun lock; targeted compatible remediation; retain used AI dependencies until separately scoped decommissioning; restricted scripts; locked native resolution and pinned build inputs; manual security review | Owner accepted all recommendations and instructed continuation | Authorised |
| 2026-12-02 | VA-SEC-023 D7: retain chrono 0.4.45 as inactive informational maintenance warning across all four supported default and production desktop feature graphs; no override or suppression; reassess on dependency, feature or target change and by 2027-03-02 or before release qualification | Owner explicitly accepted D7 after locked reachability evidence | Accepted |
| 2026-12-02 | VA-SEC-023 accepted and PR #3 integrated at 8ff2ad9145d7b90362fb30c78f1aca3e59637974; outstanding release gates and D7 disposition retained | Owner confirmation and verified merge | Accepted |
| 2026-12-02 | VA-UI-002 D1–D4 Option A: Maps and Weather in General; retain wellness data management and CSV exports; disable web/native retired invocation paths without deleting caches; retain dormant modules and dependency graphs | Owner explicitly approved all four recommendations and implementation; owner confirms no existing application dataset | Authorised |
| 2026-12-02 | VA-UI-002 owner accepted and PR #4 integrated at 26acfeb3a4cfeecdb5324e8267e9500fc5adb0de | Owner confirmation and observed merge | Accepted |
| 2026-12-02 | VA-UI-003 D1–D7 Option A: incremental composition; URL-backed default History; current-page expansion; explicit successful-load navigation; contextual Athlete settings; historical curves/comparison in History; full-width catalogue | Owner explicitly approved D1–D7 and implementation | Authorised |
| 2026-12-03 | VA-UI-003 scoped web qualification complete at 88f30e039904b0065762b557fcfa8061ab6bb46f; owner confirmed targeted V18 checks and instructed proceeding to review | Owner-local execution and browser confirmations; agent source review | Implemented |
| 2026-12-03 | VA-UI-003 owner accepted; PR #5 integrated at c39ee43cd5a0594054e9653ed7c3b6acb344afd8 | Owner confirmation and verified merge | Accepted |
| 2026-12-03 | VA-ATH-004 D1 A, D2 A, D3 A, D4 B, D5 A, D6 B, D7 A, D8 A: physiological and multisport profile; per-kind half-open date intervals; attributable activity local date with explicit fallback timezone; labelled legacy/default fallback; separate estimates; preserve existing W' fallback semantics; targeted invalidation; Athlete-page editing | Owner approved all recommendations and instructed proceeding | Authorised |
| 2026-12-03 | VA-ATH-004: Type 2 effective versions retain business version during correction and closure; technical write revision separate; backdated insertion allocates new version without renumbering existing records | Owner clarification and implementation judgement | Authorised |
| 2026-12-03 | VA-ATH-004: Configuration History corrects existing versions only; Athlete Configuration and Current Training Zones create dated versions only. Same-day creation must not silently correct history | Owner clarified entry-point operations; existing daily interval contract retained | Authorised |
| 2026-12-03 | VA-ATH-004: same-day effective version creation is permitted; preceding interval may be empty, remains in history and never resolves for activities. Undated baseline values shown without fabricated dates/versions; section-based creation/correction retained | Owner clarification; baseline display judgement preserves approved fallback semantics | Authorised |
| 2026-12-03 | VA-ATH-004: editable baseline rows display 1900-01-01 to Open with stable version 0; corrections update fallback values without creating dated intervals; separate zone history tables with version and trailing Edit | Owner clarification; fallback precedence retained as implementation judgement | Authorised |
| 2026-12-03 | VA-ATH-004: visible configuration timelines are continuous; baseline ends at first dated start; final chronological version open. History permits confirmed deletion of dated versions, reconnecting intervals and reserving deleted version numbers; baseline protected | Owner clarified date boundaries and Delete capability; predecessor coverage and non-reuse implementation judgement | Authorised |
| 2026-12-03 | VA-ATH-004: deletion resequences retained business versions; zone history versioning keyed by type and zone number rather than complete set; lower boundary owned by zone, preceding upper derived; independent history uses profile schema 2 | Owner supersedes prior deletion/version policy; shared-boundary ownership and fail-closed schema migration implementation judgement | Authorised |
| 2026-12-03 | VA-ATH-004: new zone configuration edits version all changed complete ranges, including adjoining upper thresholds; historical correction/deletion remains independent. Upgrade earlier lower-only histories at attributable dates | Owner V34 rejection; supersedes lower-bound-only allocation decision | Authorised |
| 2026-12-03 | VA-ATH-004: zone version has one effective range for its interval; historical correction preserves business version and reconciles compatible shared boundaries/uniquely linked dates; reject mutations requiring inconsistent intervals | Owner defect report; fail-closed reconciliation implementation judgement | Implemented, pending acceptance |
| 2026-12-03 | VA-ATH-004: retire dated power/HR zone history and mutation; retain global editable percentages with final unbounded range and historical physiological thresholds. Migrate effective policy once into schema 3 and retain inactive legacy zone evidence | Owner approval supersedes prior zone-specific temporal and correction requirements; migration date and archival representation are implementation judgement | Authorised |
| 2026-12-04 | VA-ATH-004: remove inspection-date and fallback activity timezone controls from Athlete Configuration; current parameters use today's device-local date. Retain dated version editing and historical activity attribution, including previously stored fallback timezone | Owner supersedes presentational inspection/UTC reference policy; preservation of existing activity timezone evidence is implementation judgement | Authorised |
| 2026-12-04 | VA-ATH-004: final revised web candidate 97e53d08afa2d2853f1fe7fef79fed34ebd6eb93 passed 123 regression tests, lint, build and V56–V60 | Owner-local console receipt and explicit browser confirmations; package-level acceptance and final review separate | Implemented |
| 2026-12-04 | VA-ATH-004 ATH-R01: relocate explicit fallback activity timezone to Settings General; keep Athlete current-date-only and retain source-date precedence and unresolved-date safeguards | Owner approved Option B; reuse canonical profile persistence and existing activity invalidation | Authorised |
| 2026-12-04 | VA-ATH-004: replace fallback activity timezone free text with a native picklist of runtime-supported IANA identifiers, including UTC and unset | Owner requested canonical valid-value selection; retain existing valid saved aliases without rewriting profile, no dependency or schema change | Authorised |
| 2026-12-04 | VA-ATH-004: label timezone control Local Timezone and commit its draft only through existing Save Settings footer | Owner requested a single save action; unchanged timezone skips persistence, failed save keeps modal open on General, close discards timezone draft only | Authorised |
| 2026-12-04 | VA-ATH-004: relocate Training Zone Configuration and Equipment exclusively to Settings Zones/Equipment; Athlete retains physiological configuration, history and summary | Owner requested UI relocation; existing zone-specific validation/save and equipment persistence retained, activity equipment assignment unchanged | Authorised |
| 2026-12-04 | VA-ATH-004: single Save Settings for independent zone drafts; Recalculate affected cached activities | Owner V74 failure and explicit refinements; preserve provenance and guarded commits | Authorised |
| 2026-12-04 | Allocate VA-UI-024 for Athlete Performance shared date range and Activity catalogue pane | Owner requested new package definition only; separate feature branch after assignment | Proposed |
| 2026-12-04 | VA-ATH-004: remove row-level zone Edit controls, align three table columns, use orange group editor labels and order Athlete Summary before configuration and history | Owner confirmed V74a–g and V78–81; presentation-only refinement | Authorised |
| 2026-12-04 | VA-ATH-004: tabular zone editors and independent Metric Analysis smoothing; general smoothing 1–60 | Owner confirmed V82–V85 and requested UI refinement; independent chart preference defaults Raw and is persisted/exported separately, existing smoothing algorithm retained | Authorised |
| 2026-12-04 | VA-ATH-004: revised runtime 7e17ad803ece071cf483ad43314131988f59cf72 passed 138 regression cases, lint, build and owner V86–V92 | Owner-local complete console receipt and browser confirmation; final review and package acceptance separate | Implemented |

Approval of documentation does not authorise application implementation, binary distribution, scientific model acceptance or protected integration.
| 2026-12-04 | VA-UI-024 D1 A, D2 A, D3 A, D4 C, D5 A, D6 A, D7 A; refined desktop concept: Performance, cycling-only analytics, All/Cycling/Indoor Cycling catalogue, five Activity tabs, map on Overview, chart expanded view; defer tablet/mobile | Owner explicitly approved and instructed implementation on new feature branch | Authorised |

| 2026-12-04 | VA-UI-024 desktop feedback: single catalogue collapser, shared overlaid metrics, opposing CP labels, conditional Custom period | Owner requested changes; source candidate committed, runtime validation pending. Activity Details concepts awaiting approval. | Authorised |
| 2026-12-04 | Allocate VA-UI-025: restore Velo Coach without Apple or Siri | Owner requested restoration; separate package boundary is engineering recommendation due to retired provider/voice paths and external data disclosure. Provider choices and implementation qualification remain open. | Proposed |
| 2026-12-04 | VA-UI-024 D8 C with A metadata; D9 identity-preserving original-source recovery; D10 separate VA-UI-025 restoration | Owner confirmed all recommendations. Original-source recovery limited to stored FIT, no fabricated local dates or automatic provider transmission. | Authorised |
| 2026-12-04 | VA-UI-024 subsequent Activity/Performance presentation refinements | Owner requested local source time, four statistics columns, xPower row, hidden W' Balance tab, Refresh All, equal chart sizing/internal focus, separate dose and intensity pane. Retain xPower terminology and scientific methods; recommend defer StdDev; add Daily grain while retaining Weekly default and other grains. | Implemented candidate; qualification pending |
| 2026-12-04 | VA-UI-025 restoration direction | Owner requested existing Intelligence configuration, provider selection, authentication keys and editable base prompt rather than a replacement. Continuation interpreted as authorising the revised restoration candidate with seven non-Apple providers; no live inference, new expenditure or private disclosure authorised. | Authorised |
| 2026-12-04 | VA-UI-025 Option A: close scoped browser-only qualification; retain yanked pin-project-lite 0.2.18 finding unresolved for native execution; block native build and release qualification pending separately authorised targeted remediation. Allocate VA-SEC-026 as proposed, prerequisite of VA-QA-014. | Owner explicitly selected Option A; package numbering and dependency placement are engineering judgement. Final PR approval and merge remain separate. | Authorised disposition |

---

## VA-SEC-026 decisions

| Date | Decision | Authority | Status |
| --- | --- | --- | --- |
| 2026-12-04 | VA-UI-025 accepted and integrated at 7893aecbacda88da695fdb62c43e41bee69bbb7f (PR #8); browser-only disposition retained | Owner confirmation and verified merge | Accepted |
| 2026-12-04 | VA-SEC-026 bounded targeted native dependency remediation; no native execution or release | Owner instructed continuation of proposed assignment | Authorised |
| 2026-12-04 | VA-SEC-026 D09–D12: adopt verified pin-project-lite 0.2.19 candidate, retain D7 chrono conditions, exclude unrelated updates, retain native execution restriction | Owner explicitly approved D09–D12; candidate archive and exact Git blob verified | Authorised |

---

## VA-CHT-005 decisions

| Date | Decision | Authority | Status |
| --- | --- | --- | --- |
| 2026-12-04 | VA-SEC-026 accepted and integrated at aa3b3e222cb4e5e87c458a9475d0e61a2aecda82 (PR #9); separate native execution/release gates retained | Owner acceptance and verified merge | Accepted |
| 2026-12-05 | Preserve existing charts; add Custom Activity tab, Metric Analysis average visibility and Power Curve zone overlays; only one axis may have multiple fields | Owner requested scope and one-axis restriction, then instructed continuation | Authorised |
| 2026-12-05 | D01–D07 revised candidate: four field picklists, compatible shared scales, explicit associations, line/scatter, session-local settings, activity-summary/raw-sample average references, activity CP or current reference CP for historical comparison, no broader chart refactor | Engineering recommendations presented before owner continuation; candidate subject to runtime qualification and owner review | Authorised implementation |
| 2026-12-17 | VA-CHT-005 Option A: remediate newly reported GHSA-rfgr-cjwv-66j6 by targeting semver 6.3.1 to 6.3.2 on the existing feature branch; preserve manifest and unrelated resolutions; no suppression or native execution | Owner explicitly approved scope extension. Owner-local Bun resolution, exact lock delta, registry/archive integrity and fresh isolated audit passed; agent verified candidate blob identity. | Authorised remediation |
| 2026-12-17 | Owner revised desktop acceptance scope: always-visible analytical sections, daily Volume Trends, Analysis tab and aligned controls, simplified one-X/multiple-Y Custom chart, new activity Metric Curve, Best Splits, By Gradient and restructured Details | Direct owner direction. Retain independent catalogue width and chart focus; shared raw mixed-unit Y scale explicitly labelled. New duration, gradient and derived-metric methods require documented contract and qualification; historical curve and cached analytical methods remain separate. | Authorised UI refinements; analytical contract proposed |
| 2026-12-17 | VA-CHT-005 D08–D16: implement elapsed-duration curves/splits, 5-second maximum interval, inclusive ±1% grade classification, time-weighted gradient averages, missingness, derived Details, existing historical curve and read-only on-demand execution | Owner instructed continuation following proposed contract. Agent selected conservative 20 m geometry support, left-observation interval model, activity-only curves without incompatible legacy historical overlays, observed cadence coverage and end-record provenance limitation. | Implemented candidate; qualification pending |
| 2026-12-17 | Owner requested historical Metric Curve and comparison overlays on Activity and Performance; match dose grain control size | Use same covered-duration engine on existing cached telemetry, read-only sequential session scan, disclose exclusions. One Best curve in All Time scope, trailing 90 calendar days ending today, CP power only. Preserve stored history and legacy non-cycling panel. | Authorised refinement |

## VA-HIS-011 decisions

| Date | Decision | Authority | Status |
| --- | --- | --- | --- |
| 2026-12-17 | D17–D27: persist versioned per-activity metric curves and effective-dated historical All Time / rolling 90 Day Best, use selected activity date inclusive, compact IndexedDB arrays, Web Worker, resumable backfill, analytical-identity invalidation, compact period aggregation, contributor provenance and scale qualification at 1,500 or more activities | Owner agreed with recommendation and requested documentation and prioritisation | Design and priority approved |
| 2026-12-17 | Prioritise VA-HIS-011 immediately after VA-CHT-005 integration; initial 13-duration scope relies on delivered engine/date controls, not later dense-curve or zone packages; preserve original historical zone scope as later tranche | Owner-approved priority; dependency reconciliation is engineering judgement | Recorded |
| 2026-12-17 | VA-CHT-005 historical scan latency remains a known limitation tracked by VA-HIS-011; no claim of final visual acceptance or scale qualification | Owner agreed to separate prioritised delivery; final R53–R59 not confirmed | Implementation complete; acceptance pending |

## VA-CHT-005 final desktop confirmation

| Date | Decision | Authority | Status |
| --- | --- | --- | --- |
| 2026-12-17 | R53–R59 final desktop checks confirmed; retain the previously approved VA-HIS-011 deferral and next-delivery priority | Owner explicitly confirmed R53–R59, following conditional instruction to transition PR after validation | Desktop acceptance recorded; final PR approval and integration separate |

---

## VA-HIS-011 physical implementation decisions

| Date | Decision | Authority | Status |
| --- | --- | --- | --- |
| 2026-12-17 | Initial metric-curve tranche implementation assigned on one feature branch | Owner approved to continue | Authorised |
| 2026-12-17 | P1–P8: same database with dedicated stores; activity/expiry dates; versioned analytical fingerprint; staged atomic generation; persistent ownership and revision guards; rebuildable derivatives with unchanged archives; non-destructive export deduplication; earliest-date/ascending-ID tie rule | Owner approved all recommendations; see DESIGN physical design | Approved |
| 2026-12-17 | VA-CHT-005 owner acceptance R53–R59 and integration through PR #10 at f886edc2f0162486db852d09e52dddd06a7da962 | Prior owner confirmation and verified GitHub merge metadata | Accepted and integrated within bounded desktop scope |

## VA-ATH-027 proposed consolidation

| Date | Decision | Authority | Status |
| --- | --- | --- | --- |
| 2026-12-17 | One effective-dated configured Reference Critical Power; consolidate Manual CP Override | Direct owner request | Requirement recorded; separate package proposed |
| 2026-12-17 | Preserve reference CP as canonical, use it in manual W-prime mode, retain independently labelled activity estimates and W-prime capacity; archive conflicting legacy values rather than silently rewriting historical configuration | Engineering recommendation, not owner-approved migration policy | Proposed; confirm conflict precedence and receipt compatibility in VA-ATH-027 |
| 2026-12-17 | VA-ATH-027 D1–D7 Option A: retain `cp` as sole active reference; reference precedence with archived conflicts; do not promote orphan overrides or mislabel defaults; preserve legacy 125-to-250 attribution only; manual W-prime uses activity-effective reference, estimated mode and capacity retained; version-aware integrity and applied-input equivalence; reuse compact curves only with qualified numerical identity and publication guards | Owner accepted all recommendations and instructed continuation | Authorised for scoped implementation; private activation, merge and release excluded |
| 2026-12-18 | D8 Option A: commission separate read-only independent review of the qualified implementation; no application changes or activation | Owner approved Option A | Review completed; changes required (D8-F01–F04); activation held. Corrective implementation and activation require separate authority. |
| 2026-12-18 | D8 corrective Option A: remediate D8-F01–F04, focused regression, independent finding closure and affected exact-head qualification on the existing branch | Owner approved Option A | Implemented; independent static closure confirmed. Exact-head qualification and separate activation authority outstanding. |
