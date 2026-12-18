# AGENTS.md — VeloAnalytics Modified

## 1. Mission & Scope

Independent, non-commercial Modified Version of VeloAnalytics (original author and copyright: Bruce H. Kraus). Local-first cycling analysis: React 19, TypeScript 5.8, Vite 6, Recharts 3, Tauri 2; localStorage and IndexedDB.

Shared owner standards come from `damiengreig-home/agent-operating-standards` (AOS). At session start, retrieve `core/operating-principles.md` and its mandatory themes from `main`; this file never restates AOS. If required AOS guidance is inaccessible, stop affected consequential work and do not copy AOS into this public fork. Applicable precedence: platform rules, this repository, then AOS.

## 2. Canonical Commands

Toolchain pins: Node 24.23.0, Bun 1.4.5, Rust 1.100.1. Use these exact commands; do not invent wrappers.

- **Install:** `bun install --frozen-lockfile --ignore-scripts` (never `npm install` or `npm ci`)
- **Lint (TypeScript):** `npm run lint`
- **Test:** `node --test tests/` (no `test` script exists in `package.json`; confirm with owner)
- **Build:** `npm run build`
- **Native lock guard:** `node scripts/check-native-lock.mjs`
- **Audit:** `bun audit --json`

## 3. Architecture & Directory Map

- `src/` — application; metric colours in `src/constants/metricColors.ts`
- `tests/` — `*.test.mjs` regression tests; `tests/browser/*.html` synthetic fixtures
- `scripts/` — deterministic checks; `native-macos/` — Tauri v2 templates
- `.github/workflows/release.yml` — manual, main-only, non-publishing build
- `docs/` — records listed in section 6

## 4. Non-Negotiable Engineering Standards

- **Preserve:** original copyright, `LICENSE`, scientific attribution (Coggan and Allen; Skiba et al.), `bun.lock`, `Cargo.lock`, original `.FIT` and CSV files, storage keys and import/export contracts.
- **Data semantics:** domain invariants in `CONTEXT.md` are binding. Never map missing data to zero; measured `0` is valid.
- **Scientific changes** need an explicit contract, version, tests, coverage and reference evidence. Successful compilation is not physiological accuracy.
- **Synthetic only:** never commit private activity files, routes, config exports or device serials; never run synthetic qualification builds against private origins or profiles.
- **Licence:** every material change is recorded in `CHANGES.md` (required by `LICENSE`); this repository is an independent fork with no upstream PRs.

## 5. Authority Boundaries

- **Autonomous:** read, run local tests and linters, edit within the assigned package on the one feature branch, open draft PRs.
- **Ask first:** dependency or lockfile changes, workflow edits, IndexedDB or localStorage schema changes, new remote services or AI data transfer, deleting files.
- **Owner only:** merging, releases, native builds, deployment, publication, material recurring cost, scientific acceptance, new scope. Skills and roadmap entries grant no authority.

## 6. Contextual Instruction Routing

Read the listed file before working in that scope.

| Scope / Trigger | Read First |
|---|---|
| Any session start | `HANDOFF.md`, reconciled with Git |
| Package scope, status, exit criteria, IDs | `docs/ROADMAP.md` |
| Owner authority or prior decisions | `docs/DECISIONS.md` |
| Architecture, module contracts, storage | `docs/DESIGN.md` |
| Domain terms and invariants | `CONTEXT.md` |
| UI, charts, colours, Markdown, formulas | [Existing design and Markdown standards](docs/archive/AGENTS.md) |
| Scientific methods | `docs/METHODOLOGY.md` |
| PCO, rider position, FIT field provenance | `docs/references/cycling-dynamics-sources.md` |
| Dependencies and security | `docs/DEPENDENCY_SECURITY.md` |
| Build and packaging | `docs/LOCAL_BUILD.md` |

## 7. Agent Skills

- **Tickets:** local Markdown per [issue tracker](docs/agents/issue-tracker.md); `docs/ROADMAP.md` remains the only package allocator.
- **Triage:** [labels](docs/agents/triage-labels.md); labels do not authorise implementation.
- **Domain:** [reading guide](docs/agents/domain.md).
- No skill library is vendored; follow AOS external-skill guidance.
