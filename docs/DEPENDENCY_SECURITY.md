# Dependency security review

## Authority and cadence

Bun 1.4.5 and the tracked bun.lock are the JavaScript resolution authority. The native templates' Cargo.toml and Cargo.lock are the native authority. Use Node 24.23.0 and Rust 1.100.1 for the qualified baseline; review newer security releases before subsequent use. Do not install with npm, regenerate locks during builds, grant lifecycle trust or use forced upgrades. npm run is a local script runner only.

Owner or delegated reviewer performs a manual review before release qualification, following a material dependency, feature, toolchain, action or target change, and at least every 90 days while maintained. D7 owner-accepted chrono review by 2027-03-02 or before release qualification, whichever is earlier; reassess on dependency, feature or target changes. Keep advisory visible. No scheduled workflow or automatic update service is authorised.

## Procedure

1. Record exact clean Git revision, lockfile Git blob hashes, toolchain and audit-tool versions, and UTC review date. Preserve the original licence and privacy boundaries.
2. In an isolated tracked-source snapshot with no credentials or private activities, run `bun audit --json` before executable installation. Retain JSON and exit status; distinguish scanner failure from findings. Check relevant vendor advisories separately where registry coverage is incomplete.
3. With cargo-audit 0.23.0 (or separately reviewed replacement), run `cargo audit --file native-macos/src-tauri-templates/Cargo.lock --json`. Record advisory database revision, vulnerabilities and all informational warnings. No advisory ignores. Check source and checksum descriptors. For reachability use locked cargo tree against the generated native project with the relevant feature set and target; include tauri/custom-protocol for production. An inactive warning is not a deleted dependency.
4. Review direct and transitive versions, affected ranges, reachability, maintenance status, licences and build impact. Review upstream action release notes, exact SHA and action.yml runtime/inputs, toolchain security releases and runner prerequisites. Document limits of advisory and implementation coverage.
5. If remediation is needed, work on a single authorised feature branch. Start from existing locks, target compatible changes, keep lifecycle scripts disabled and review every lock diff before executing new dependencies. Do not force overrides across incompatible majors. For unresolved material findings seek explicit owner disposition with scope, rationale, controls, expiry/review trigger and evidence; never silently ignore warnings.
6. Re-audit exact candidate. Fresh `bun install --frozen-lockfile --ignore-scripts`, `bun pm ls --all`, `bun pm untrusted`, source regression tests, lint, production build and focused local runtime/FIT smoke. Prepare native project from tracked templates including canonical lock; run `node scripts/check-native-lock.mjs`, use locked native build commands when separately authorised. Verify unchanged resolution and source custody.
7. Record findings, before/after evidence, limitations, approved exceptions and outstanding gates in WORK-PACKAGES, DECISIONS and HANDOFF. Do not publish private logs or telemetry. Owner alone merges; no release workflow dispatch unless separately authorised.

A zero advisory count is not proof of absence of vulnerabilities. Native platform compilation, installer qualification, provenance of pre-existing binaries, external toolchain binaries and system packages are separate boundaries.

---

## Current native build and release restriction

Owner VA-UI-025 Option A (2026-12-04): the prior yanked pin-project-lite 0.2.18 lock entry triggered a restriction on native execution. Maintainer release 0.2.19 identifies soundness-related corrections; VA-SEC-026 implements the targeted replacement. The desktop browser-only disposition does not authorise native builds or release qualification. Require acceptance of VA-SEC-026 before native build or release qualification; VA-QA-014 depends on that remediation. Existing D7 chrono disposition and review triggers remain binding. No advisory ignore or dependency override is approved. This is an operating restriction, not a newly implemented automated workflow guard.

### VA-SEC-026 remediation evidence (2026-12-04 AWST)

The owner-approved candidate replaces pin-project-lite 0.2.18 with non-yanked 0.2.19 (registry checksum `f120c8d5021b34abd2f2ffd7ee96687cbcd6c54a3e68d86b6169f4a5cd480ffe`), preserving all other lock entries. Owner-local audits of 471 packages report zero vulnerabilities and only the retained chrono warning after remediation. Agent verified the actual candidate archive, lock blob and raw evidence; all eight supported default/production reverse feature trees show chrono inactive. D7 remains visible and subject to its existing triggers.
<!-- See [work-package evidence](WORK-PACKAGES.md#va-sec-026-candidate-generation-and-adoption-evidence-2026-12-04-awst).  -->
Owner-local final qualification at `478cb776b7bff6e79801684d6c851e9cbf17564c` passed fresh Bun audit, frozen install/inventory, 164 regression cases, lint, web build, HTTP smoke, native guard positive/negative/restored cases and preservation. Fresh browser rendering or FIT import was not executed; prior browser/FIT evidence is historical and reused only for unchanged frontend scope.
<!-- See [final qualification](WORK-PACKAGES.md#va-sec-026-final-executable-qualification-and-scope-review-2026-12-04-awst).  -->
VA-SEC-026 owner acceptance and integration were verified at aa3b3e222cb4e5e87c458a9475d0e61a2aecda82 (PR #9); the dependency-remediation prerequisite is satisfied. Separate native execution and release qualification authority remain required. No automated advisory enforcement is introduced.

### VA-CHT-005 semver remediation evidence (2026-12-17 AWST)

Owner-local Bun audit identified [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6), moderate ReDoS in semver 6.3.1, inherited from the prior main resolution. Owner authorised a targeted compatible patch in VA-CHT-005. The Bun-generated 6.3.2 candidate preserves all other lock content and the manifest; its executable metadata describes the same semver command. Owner-local registry/archive integrity and isolated audit passed (empty advisory set, exit 0) at 2026-12-17T01:39:45.9599185Z. Agent verified the adopted lock blob `7e4533a82aa4b52cf7c76480d2a4ce955d1e7e72` exactly matches the owner-qualified object.
<!-- See [work-package evidence](WORK-PACKAGES.md#va-cht-005-targeted-semver-security-remediation-2026-12-17-awst).  -->
Full application qualification of the revised candidate remains required. No exception or advisory suppression; native scope and D7 unchanged.
