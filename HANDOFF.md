# Execution checkpoint

## Project context

VeloAnalytics Modified is a public, independent non-commercial fork of VeloAnalytics. Original copyright, scientific attribution and licence remain binding. Existing stack is React, TypeScript, Vite, Recharts and Tauri; storage is localStorage and IndexedDB. Existing application is not yet changed to identify itself as modified. Do not release or distribute modified binaries before compliance.

## Current scope

Documentation baseline against upstream-derived commit `65ab01d53191b53ed8537bb24223b80874041697`: review, design, roadmap, bounded work packages, fork AOS adapter and mandatory repository change/attribution documentation. No runtime changes. The owner must review and approve the proposed design; no implementation package is currently authorised. [ROADMAP](docs/ROADMAP.md) records allocation and dependencies; [DECISIONS](docs/DECISIONS.md) records authority.

## Evidence and next action

Static source review and two private FIT field inventories support unavailable PCO and position observations for the tested recordings. No private source files or personal telemetry are published. The verification was targeted rather than an application runtime test; independent decoder/application validation remains pending. AOS source inspected at `bb7555eacac3c81f35e04939fefd90c19c8b4193`; actual provider-native loading is not established.

Next authorised implementation: none. After owner review and explicit package assignment, start with VA-GOV-001 (application identity, licence and release safeguards). Use a fresh scoped feature branch, preserve existing work, no worktrees and owner-only merge. See [AGENTS](AGENTS.md) for retrieval rules.
