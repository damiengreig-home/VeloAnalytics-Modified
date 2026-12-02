# Execution checkpoint

## Project context

VeloAnalytics Modified is a public, independent non-commercial fork of VeloAnalytics. Original copyright, scientific attribution and licence remain binding. Existing stack is React, TypeScript, Vite, Recharts and Tauri; storage is localStorage and IndexedDB. The product identity is VeloAnalytics Modified; the native identifier is `com.damiengreig.veloanalytics.modified`. Preserve storage and import/export contracts; do not release or distribute unqualified modified binaries.

## Current scope

VA-GOV-001 is owner-accepted and integrated by PR #2 at `9a25c4a074705be4053e5bf0205228e633943e14` (2026-12-02 13:07 AWST). VA-SEC-023 is the active authorised work package; the owner accepted D1–D6 Option A. The single writable branch is `feature/va-sec-023-dependency-security`. [ROADMAP](docs/ROADMAP.md) owns lifecycle and dependencies; [DECISIONS](docs/DECISIONS.md) records authority; [CHANGES](CHANGES.md) records material changes.

## Evidence and resumption

Owner-provided console evidence for implementation revision `22cc763fc690df5ff3f48a32325a05179cc15335`: Windows, Node 24.14.1, npm 11.21.3, Bun 1.4.5; five regression tests passed, frozen installation (351 packages), TypeScript lint, production web build and clean-tree checks passed. Screenshots inspected in conversation show modified header in both themes, exact Overview and Legal notice in dark theme, original v1.1 licence, completed FIT processing entries and loaded activity summary. Full tab title is source-tested; narrow viewport, light-theme Help notice, configuration/archive round-trip and native packaging/coexistence/routing are not independently evidenced. Baseline executable comparison and Node 22 workflow execution remain unverified. No release, dispatch or platform build performed. AOS sources retrieved at `bb7555eacac3c81f35e04939fefd90c19c8b4193`; provider-native loading, external skill invocation and independent review are unverified.

Inherited dependency risks: both baseline and candidate Bun lockfiles resolve protobufjs 7.5.4 via Google GenAI 2.32.0; known advisories and blocked lifecycle scripts require security disposition. Leave scripts blocked; no automatic trust. npm lock drift and duplicate Vite declaration remain. [VA-SEC-023](docs/WORK-PACKAGES.md#va-sec-023--dependency-security-audit-and-remediation) allocated for separate remediation, prerequisite of release qualification. No private screenshots or telemetry stored in repository. Exact implementation revision evidence remains applicable to unchanged runtime/configuration/test sources after documentation-only follow-up; this is evidence reuse, not final-head test execution.

The documentation baseline's two private FIT field inventories support unavailable PCO and position observations for the tested recordings. No private source files or personal telemetry are published. Independent decoder/application validation remains a later package dependency.

VA-GOV-001 closure: owner acceptance and integration verified; outstanding platform/browser qualification limitations above remain. No post-merge CI result asserted.

VA-SEC-023 initial safeguards: default development/preview loopback binding and installed Tauri CLI invocation; dependency declarations and both lockfiles are otherwise unchanged. The execution container cannot resolve GitHub and has no Bun or Cargo, so the full exact-graph audit and lockfile generation require owner-local execution. No executable validation or independent review claimed at this checkpoint. AOS reference revision `bb7555eacac3c81f35e04939fefd90c19c8b4193`; applicable guidance used manually, external native skills not invoked. Next authorised action: acquire baseline Bun advisory evidence, establish targeted versions and reviewed lockfile changes, resolve native dependencies and qualify build safeguards. Keep affected integrations and distribution restricted until disposition; do not dispatch release workflow. VA-UI-002 is not authorised here. Use one feature branch, no worktrees and owner-only merge. See [AGENTS](AGENTS.md).
