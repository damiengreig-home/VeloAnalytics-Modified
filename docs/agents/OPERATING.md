# Fork operating instructions

## Authority and retrieval

The original [AGENTS.md](../../AGENTS.md) owns design, documentation style and scientific attribution. [LICENSE](../../LICENSE) owns distribution and use restrictions. The following is a project adapter, not a duplicate of AOS.

- Retrieve the current [canonical AOS entry](https://github.com/damiengreig-home/agent-operating-standards/blob/main/core/operating-principles.md) and its six mandatory themes: agent behaviour, Git permissions, security, reporting, process governance and cost efficiency.
- Retrieve applicable task-triggered development (including Markdown), prompting, content governance, architecture and knowledge/evidence themes; use the [specialist index](https://github.com/damiengreig-home/agent-operating-standards/blob/main/guidance/README.md) for review, roadmap, operator evidence and Windows commands. Record actual source revision, retrieved guidance and limitations in PR evidence. Links alone do not load instructions.
- Use an authorised read-only source or verified read-only local checkout. If required guidance is inaccessible, stop affected consequential work; do not guess or copy AOS into this public fork. Do not change AOS from this session.
- At session start reconcile [HANDOFF](../../HANDOFF.md), [ROADMAP](../ROADMAP.md), [DECISIONS](../DECISIONS.md), [DESIGN](../DESIGN.md) and assigned [work package](../WORK-PACKAGES.md) with actual Git state. Roadmap alone allocates package IDs and lifecycle; work packages define scope and exit criteria; decisions record owner authority; CHANGES.md records material evolution and mandatory licence changes.

---

## Execution and evidence

- One writable repository and one scoped feature branch; no worktrees, destructive resets, forced pushes, upstream PRs or owner merges. Owner retains integration, release, expenditure, scientific acceptance and new scope authority. Draft PRs by default; only transition after exact-head review and applicable checks under canonical Git guidance.
- Use existing React/TypeScript/Vite/Recharts conventions. Establish baseline, test-first where practical for new behaviour or defects, verify changed interfaces and callers, run focused tests plus required build/type checks. No test suite or CI capability is assumed merely from a proposed plan.
- Preserve original FIT/CSV data, storage and exports; never commit private activity files, route traces, personal details, credentials, config exports or device serial numbers. Use synthetic fixtures. No new AI transfer or remote service without authority.
- Treat missing, measured zero, carried-forward and estimated data distinctly. Scientific changes need explicit contract, version, tests, coverage and reference evidence. Preserve all original scientific attribution and licence notices. Never claim physiological accuracy from successful compilation.
- Maintain a merge-stable checkpoint at substantive authorised boundaries under [AOS handoff guidance](https://github.com/damiengreig-home/agent-operating-standards/blob/main/skills/custom/handoff/SKILL.md); session transfer prompts only on explicit request. Report actual revision, changed paths, tests, failures, blockers, decisions, owner review and next authorised action; start owner completion with In plain English and follow canonical reporting, including session/model/effort recommendation.

---

## Desktop page controls

Owner direction for VA-CHT-005 (2026-12-17) supersedes the original AGENTS.md section 4 and 6 collapsibility conventions on Athlete, Activity and Performance analytical panels only: keep content visible and remove master and individual section toggles. Retain independent Activity Catalogue width control, chart focus, exports and information controls. Settings and other dialogs retain their own interaction contracts.

---

## External skills

Consult [AOS compatibility guidance](https://github.com/damiengreig-home/agent-operating-standards/blob/main/guidance/external-skills.md) before selecting skills; establish actual version and applicable source. Prefer a single planning lifecycle. Matt Pocock deep-module design, research, local tickets and test-first practices are useful when appropriate. Superpowers brainstorming, systematic debugging, test-driven development, planning and verification are useful where compatible. Do not activate worktree-based or automatic merge/delegation workflows, install dependencies or execute unassessed helpers. If native invocation is unavailable or version unknown, apply only compatible instruction-level practices and disclose limitations. Use [local tracker rules](issue-tracker.md), [triage labels](triage-labels.md) and [domain guide](domain.md). No new skill library is vendored.
