# Roadmap

Baseline introduced 2026-12-02. This document is the sole package allocator and lifecycle authority. Prefix VA is a documented short override for VeloAnalytics Modified; numbering is globally increasing across streams. Earlier conversational identifiers were proposals, not persisted allocations. Status vocabulary: Proposed, Authorised, In progress, Blocked, Implemented, Accepted, Deferred. A package is Accepted only after recorded owner acceptance; integration and deployment are separate milestones. The documentation baseline proposed all immediate packages and deferred future packages. Subsequent package status is recorded in the table; implementation authority is package-specific.

Stream codes: GOV governance, UI presentation, ATH athlete, CHT charting, ACT activity, DYN dynamics, ANA analytical modules, HIS history, QA acceptance, FUT future, SEC dependency security. Priority is implicit in dependency order; individual effort/cost to be estimated at assignment, not measured here. See [work packages](WORK-PACKAGES.md) for scope and exit gates; [decisions](DECISIONS.md) for authority.

## Immediate delivery

| ID | Outcome | Dependencies | Status |
| --- | --- | --- | --- |
| VA-GOV-001 | Application licence identity and release safeguards | None | Accepted |
| VA-UI-002 | Decommission specified UI surfaces | 001 | Accepted |
| VA-UI-003 | Three-page navigation and shared state | 002 | Accepted |
| VA-ATH-004 | Effective-dated athlete configurations and summary | 003 | Accepted |
| VA-UI-024 | Performance navigation, shared date range and Activity catalogue pane | 003, 004 | Accepted |
| VA-CHT-005 | Custom chart composition and analytical reference overlays (desktop web validated) | 003 | Accepted |
| VA-HIS-011 | Persistent, incremental, effective-dated historical metric curves (priority next); historical zones follow-up | 005 (integrated), 004, 024; later zones: 009, 010 | In progress |
| VA-ACT-006 | Activity page, details and retained functionality | 003, 005, 024 | Proposed |
| VA-DYN-007 | Cycling dynamics provenance and visibility | 005, 006 | Proposed |
| VA-ANA-008 | Metric-duration engine and activity curve | 004, 006 | Proposed |
| VA-ANA-009 | Zone timeline and cadence zones | 004, 005, 006 | Proposed |
| VA-HIS-010 | Period-aware overview and catalogue analytics | 003, 004, 024 | Proposed |
| VA-HIS-012 | PMC trend lines | 010 | Proposed |
| VA-HIS-013 | Period-on-period training load and volume | 010 | Proposed |
| VA-SEC-023 | Dependency security audit and remediation | 001 | Accepted |
| VA-UI-025 | Restore Velo Coach with explicit provider and data-disclosure controls; exclude Apple and Siri | 002, 023, 024 | Accepted |
| VA-SEC-026 | Remediate yanked native pin-project-lite dependency and requalify native resolution | 023, 025 | Accepted |
| VA-ATH-027 | Consolidate configured critical power into one effective-dated Reference Critical Power | 004, 011 initial tranche | In progress |
| VA-QA-014 | Integrated acceptance and release qualification | 001–013, 023–027 | Proposed |

---

VA-SEC-023 was allocated after 022. VA-UI-024 and VA-UI-025 are newly allocated identifiers, not renumberings of existing packages. VA-UI-024 establishes the shared date scope and catalogue placement; VA-HIS-010 extends period-aware analytical coverage without duplicating those controls. VA-SEC-026 is newly allocated for targeted native dependency maintenance. VA-SEC-026 was owner accepted and integrated via PR #9 at aa3b3e222cb4e5e87c458a9475d0e61a2aecda82; its remediation prerequisite is satisfied, but native execution and release remain separately authority-gated. VA-SEC-023 remains the accepted security prerequisite; no distribution or use of affected integrations before security disposition. VA-UI-024 precedes VA-ACT-006 and VA-HIS-010 to avoid duplicate layout and date-scope work.

**Owner-approved sequencing, 2026-12-17 AWST:** VA-HIS-011 persistent metric history is the first delivery priority after VA-CHT-005 acceptance and integration, ahead of VA-ACT-006 and the other proposed packages. Existing 13-duration covered-time engine and date controls delivered in VA-CHT-005/VA-UI-024 satisfy the bounded initial curve prerequisite; do not wait for VA-ANA-008 dense-duration expansion, VA-ANA-009 additional zone analytics or VA-HIS-010 wider history presentation. Those requirements remain allocated and are not implicitly accepted or removed. The original historical zone scope of VA-HIS-011 is retained as a later bounded tranche, gated by VA-ANA-009 and VA-HIS-010; dense-duration support remains gated by VA-ANA-008. D17–D27 design and sequencing approved; implementation assignment remains separate. VA-CHT-005's known historical scan performance limitation transfers to VA-HIS-011, not a claim of scale qualification.

**Owner assignment, 2026-12-17:** VA-HIS-011 initial metric-curve tranche accepted and integrated via PR #11 at `4693ba5944864379109d39d5dde21e500577c148`. Its later historical zone tranche remains in progress as a separate scope subject to VA-ANA-009 and VA-HIS-010. VA-ATH-027 assigned next, ahead of VA-ACT-006; owner accepted D1–D7 Option A. No private migration, integration or release authority.

## Future delivery

| ID | Outcome | Dependencies | Status |
| --- | --- | --- | --- |
| VA-FUT-015 | Route planning | 014 | Deferred |
| VA-FUT-016 | Individual workout library | 014 | Deferred |
| VA-FUT-017 | Pre-built training plans | 016 | Deferred |
| VA-FUT-018 | Training plan recommendations | 017, 019, 020 | Deferred |
| VA-FUT-019 | Wahoo DTL scientific feasibility | 014 | Deferred |
| VA-FUT-020 | Wahoo 4DP and athlete profile | 004, 014 | Deferred |
| VA-FUT-021 | Expanded scientific and analytical metrics | 014 | Deferred |
| VA-FUT-022 | Activity categorisation | 014 | Deferred |

No completion dates or deployments claimed. Future dependencies are provisional; no future implementation or external service is approved.
