# Roadmap

Baseline introduced 2026-12-02. This document is the sole package allocator and lifecycle authority. Prefix VA is a documented short override for VeloAnalytics Modified; numbering is globally increasing across streams. Earlier conversational identifiers were proposals, not persisted allocations. Status vocabulary: Proposed, Authorised, In progress, Blocked, Implemented, Accepted, Deferred. A package is Accepted only after recorded owner acceptance; integration and deployment are separate milestones. The documentation baseline proposed all immediate packages and deferred future packages. Subsequent package status is recorded in the table; implementation authority is package-specific.

Stream codes: GOV governance, UI presentation, ATH athlete, CHT charting, ACT activity, DYN dynamics, ANA analytical modules, HIS history, QA acceptance, FUT future, SEC dependency security. Priority is implicit in dependency order; individual effort/cost to be estimated at assignment, not measured here. See [work packages](WORK-PACKAGES.md) for scope and exit gates; [decisions](DECISIONS.md) for authority.

## Immediate delivery

| ID | Outcome | Dependencies | Status |
| --- | --- | --- | --- |
| VA-GOV-001 | Application licence identity and release safeguards | None | Implemented |
| VA-UI-002 | Decommission specified UI surfaces | 001 | Proposed |
| VA-UI-003 | Three-page navigation and shared state | 002 | Proposed |
| VA-ATH-004 | Effective-dated athlete configurations and summary | 003 | Proposed |
| VA-CHT-005 | Reusable multi-metric multi-axis chart composition | 003 | Proposed |
| VA-ACT-006 | Activity page, details and retained functionality | 003, 005 | Proposed |
| VA-DYN-007 | Cycling dynamics provenance and visibility | 005, 006 | Proposed |
| VA-ANA-008 | Metric-duration engine and activity curve | 004, 006 | Proposed |
| VA-ANA-009 | Zone timeline and cadence zones | 004, 005, 006 | Proposed |
| VA-HIS-010 | Shared period filters, overview and catalogue | 003, 004 | Proposed |
| VA-HIS-011 | Historical duration curves and zones | 008, 009, 010 | Proposed |
| VA-HIS-012 | PMC trend lines | 010 | Proposed |
| VA-HIS-013 | Period-on-period training load and volume | 010 | Proposed |
| VA-SEC-023 | Dependency security audit and remediation | 001 | Proposed |
| VA-QA-014 | Integrated acceptance and release qualification | 001–013, 023 | Proposed |

---

VA-SEC-023 is the next newly allocated identifier (following 022), not a renumbering of existing packages. Prioritise its assignment after VA-GOV-001 and before release qualification. Existing UI/analytical dependencies are unchanged; no distribution or use of affected integrations before security disposition.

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
