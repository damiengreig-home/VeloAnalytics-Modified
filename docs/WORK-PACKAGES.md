# Work packages

Proposed bounded outcomes; [ROADMAP](ROADMAP.md) owns allocation, dependencies and status. Before each authorised package, inspect exact current source and define test seams and acceptance; use synthetic fixtures by default. Establish baseline with existing `npm run lint` (TypeScript) and `npm run build`; neither was executed for this documentation-only change. Determine suitable test harness in package scope, not by silently introducing dependencies. Each package requires focused tests, exact-revision evidence, self-review, owner review, updated CHANGES and checkpoint as applicable. Owner approval remains separate.

## Immediate packages

| Package | Scope and likely source seams | Exit criteria and principal risk |
| --- | --- | --- |
| VA-GOV-001 | Header, AboutModal, index.html, metadata and Tauri/release templates; verify identity/notice and licence retention | Visible modified title and mandatory About text, README and binaries consistently identified; original licence and research credits retained; no upstream release targets. Risk: misleading branding |
| VA-UI-002 | App, Header, SettingsModal, SummaryCards, FAQ; remove specified Siri/Intelligence and wellness entry points | No reachable retired UI; no coach calls from removed surfaces; import/export existing data intact; audit help/native paths. Risk: hidden dependencies |
| VA-UI-003 | App.tsx, useDashboardState, layout and new page modules | Navigate Athlete/Activity/Activity History, empty and loaded states; preserve selected activity and theme, global controls, upload/sync and responsive layout. Risk: state loss |
| VA-ATH-004 | useSharedSettings, settings UI, types, storage and recalculation | Effective-date resolution, overlap rejection, migration no invented dates, correct older/newer activity settings, summary and export round-trip. Risk: retrospective contamination |
| VA-CHT-005 | MetricAnalysis, MetricLane, CyclingDynamicsCharts, WPrimeAnalysis, new chart composition module | Shared compatible units and independent labelled axes, multiple series per axis, cursor sync, smoothing, exports, responsive themes; reject incompatible units. Risk: misleading axes |
| VA-ACT-006 | ActivityOverview, ActivityDetails, ActivityMap, LapBreakdown and activity page | All named Activity modules retained; coherent details groups; switching activity refreshes all views; noncycling and no-GPS behaviour retained. Risk: regression |
| VA-DYN-007 | fitParserUtils, activityProcessor, dynamics timeline/section and settings | Independent Auto/Show/Hide settings; missing vs 0 MM, partial side coverage, hold expiry independent of balance, no false seated classification, transition/unknown, irregular time duration; synthetic FIT event and invalid field cases; retain TE/PS. Risk: fabricated telemetry |
| VA-ANA-008 | metrics, worker interfaces, PowerCurveAnalysis, activity processing/cache | Reference exact means at every 1-second duration for eligible metrics; compare brute-force oracle, pause/gap/zero/missing, cancellation, bounded resource use; never fake dense points. Risk: quadratic cost |
| VA-ANA-009 | ZonesAnalysis, profile resolver, metrics, telemetry charts | Time-series zone bands and distribution for power/HR/cadence; configurable thresholds, edge boundary cases and unknown coverage; duration reconciliation. Risk: inconsistent zone versions |
| VA-HIS-010 | useActivityHistory, HistorySidebar/catalogue, history page | Custom/preset dates and period-independent grain; selected subset totals reconcile, timezone boundary, empty results and history available without active ride; row opens exact activity. Risk: date leakage |
| VA-HIS-011 | History curve and zones modules, worker/cache and activity repository | Period/metric filters; best duration across qualifying activities, provenance and no cross-activity windows; zone coverage and version compatibility; cache invalidation. Risk: stale aggregate |
| VA-HIS-012 | PmcAnalysis, history worker | Owner-approved descriptive trend method/window, labelled toggles, missing days and pre-range state preserved; reference fixture with known values. Risk: forecast misinterpretation |
| VA-HIS-013 | TrainingLoadAnalysis, VolumeTrendsAnalysis, history aggregation | Period and grain independent, prior period aligned, additive totals reconcile, partial periods and zero denominator safe; current/previous/delta shown. Risk: unequal exposure |
| VA-SEC-023 | Direct/transitive frontend, build and native dependencies; package manifests/lockfiles, lifecycle scripts, advisory inventory and workflow supply chain | Document resolved versions, reachability and risk; remediate or explicitly disposition all material findings; reproducible frozen installation and regression/build tests; no automatic script trust or broad upgrades. Risk: vulnerable or compromised dependency execution |
| VA-QA-014 | Integrated web/desktop workflow, documentation, source attribution | End-to-end synthetic import, historical selection, configuration migration, charts and exports, dark/light/mobile, no retired UI, licence check; owner-private real-file validation and acceptance; no release without authority. Risk: hidden cross-module regression |

---

## VA-SEC-023 | Dependency security audit and remediation

**Trigger:** owner requested a security work package after VA-GOV-001 validation. Baseline and candidate Bun lockfiles resolve `protobufjs@7.5.4` via `@google/genai@2.32.0`. Initial evidence includes [CVE-2026-41242](https://github.com/advisories/GHSA-xq3m-2v4x-88gg) and [CVE-2026-44290](https://github.com/advisories/GHSA-jvwf-75h9-cwgg); affected version verified, application exploitability not established. The owner validation also reported blocked Google GenAI preinstall and protobufjs postinstall scripts, duplicate Vite declarations and inherited npm/Bun lockfile drift. No package upgrade, script trust or risk acceptance is authorised by allocation.

**Scope and exit criteria:**

- Inventory exact direct/transitive production, development and native dependencies (including Cargo and build actions); document actual lockfile/toolchain coverage, dependency provenance and advisory source/date. Identify unsupported, stale and vulnerable resolved versions; recheck all current advisories, not only the two initial findings.
- Trace reachable inputs and runtime/build boundaries for material findings, including AI provider schema handling, FIT/import paths where relevant, native packaging and installation scripts. Distinguish affected dependency from demonstrated application exploitability. Do not exercise attacks against live systems or transmit private data.
- Propose the smallest supported upgrades, overrides or removals; reconcile a reproducible dependency/lockfile policy, duplicate declarations and necessary lifecycle scripts. No blanket trust, forced upgrades or unreviewed lockfile regeneration. Assess licence and compatibility effects; obtain authority for consequential dependency changes and any new automation, service or expenditure.
- Execute frozen-install, relevant regression, type and build checks against the exact remediation revision; validate supported native dependency/packaging paths where feasible. Record before/after resolved versions, advisories, remaining exposure and qualified platforms. Verify no unrelated analytical or UI changes.
- Require documented disposition for each material finding, with owner-approved exceptions, rationale, compensating controls and expiry/review date where needed. Establish a proportionate repeatable dependency-review process without enabling unattended updates or new CI triggers by default. Release qualification VA-QA-014 depends on security closure; no distribution or affected integration use before the applicable security disposition.

Separate feature branch and owner assignment required. No remediation implementation in VA-GOV-001.

### Baseline audit evidence, 2026-12-02

Owner-provided Windows console evidence at revision `c02f459c51e88eb9e050645904c8b6cd82718823`: Node 24.14.1, npm 11.21.3, Bun 1.4.5; Cargo and rustc unavailable. Bun lock SHA-256 `4B30DAE80DCF9545FDF9F6F0E58D8B4EFCA551D316544474C5D7BA64D9C42B88`; `bun audit --json` exit 1, valid advisory payload. Seven source regression tests passed; lockfile and working tree unchanged. Provider independently inspected the committed Bun lock entries. Audit returned 47 advisory records across 10 names (1 critical, 20 high, 23 moderate, 3 low), representing 37 distinct advisory URLs. Counts are records, not demonstrated application vulnerabilities. All remain open until candidate evidence establishes disposition.

| Package | Resolved baseline | Initial same-major target (not qualified) | Records | Advisory IDs |
| --- | --- | --- | --- | --- |
| `@babel/core` | 7.29.0 | 7.29.6 | 1 | [4x5r-pxfx-6jf8](https://github.com/advisories/GHSA-4x5r-pxfx-6jf8) |
| `@protobufjs/utf8` | 1.1.0 | 1.1.1 | 1 | [q6x5-8v7m-xcrf](https://github.com/advisories/GHSA-q6x5-8v7m-xcrf) |
| `baseline-browser-mapping` | 2.10.11 | 2.11.0 | 1 | [w5vr-8v7q-w6rv](https://github.com/advisories/GHSA-w5vr-8v7q-w6rv) |
| `browserslist` | 4.28.1 | 4.28.7 | 2 | [c83g-rgw3-j3cx](https://github.com/advisories/GHSA-c83g-rgw3-j3cx), [73wf-gq98-2v4g](https://github.com/advisories/GHSA-73wf-gq98-2v4g) |
| `nanoid` | 3.3.11 | 3.3.18 | 3 | [28wg-ghj8-5hjv](https://github.com/advisories/GHSA-28wg-ghj8-5hjv), [2v37-7h3g-55p8](https://github.com/advisories/GHSA-2v37-7h3g-55p8), [xwg4-73v4-xw9w](https://github.com/advisories/GHSA-xwg4-73v4-xw9w) |
| `postcss` | 8.5.8 | 8.5.23 | 4 | [fxqj-rqcc-2cmp](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp), [qx2v-qp2m-jg93](https://github.com/advisories/GHSA-qx2v-qp2m-jg93), [6g55-p6wh-862q](https://github.com/advisories/GHSA-6g55-p6wh-862q), [r28c-9q8g-f849](https://github.com/advisories/GHSA-r28c-9q8g-f849) |
| `protobufjs` | 7.5.4 | 7.6.5 | 12 | [66ff-xgx4-vchm](https://github.com/advisories/GHSA-66ff-xgx4-vchm), [2pr8-phx7-x9h3](https://github.com/advisories/GHSA-2pr8-phx7-x9h3), [fx83-v9x8-x52w](https://github.com/advisories/GHSA-fx83-v9x8-x52w), [75px-5xx7-5xc7](https://github.com/advisories/GHSA-75px-5xx7-5xc7), [jvwf-75h9-cwgg](https://github.com/advisories/GHSA-jvwf-75h9-cwgg), [685m-2w69-288q](https://github.com/advisories/GHSA-685m-2w69-288q), [q6x5-8v7m-xcrf](https://github.com/advisories/GHSA-q6x5-8v7m-xcrf), [jggg-4jg4-v7c6](https://github.com/advisories/GHSA-jggg-4jg4-v7c6), [wcpc-wj8m-hjx6](https://github.com/advisories/GHSA-wcpc-wj8m-hjx6), [f38q-mgvj-vph7](https://github.com/advisories/GHSA-f38q-mgvj-vph7), [j3f2-48v5-ccww](https://github.com/advisories/GHSA-j3f2-48v5-ccww), [xq3m-2v4x-88gg](https://github.com/advisories/GHSA-xq3m-2v4x-88gg) |
| `source-map-js` | 1.2.1 | 1.2.2 | 1 | [68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) |
| `vite` | 6.4.1; 8.0.3 | 6.4.6; patched 8.x (8.1.7 / 8.2.5 / 8.3.7) | 19 | [v6wh-96g9-6wx3](https://github.com/advisories/GHSA-v6wh-96g9-6wx3), [4w7w-66w2-5vf9](https://github.com/advisories/GHSA-4w7w-66w2-5vf9), [v2wj-q39q-566r](https://github.com/advisories/GHSA-v2wj-q39q-566r), [p9ff-h696-f583](https://github.com/advisories/GHSA-p9ff-h696-f583), [9jrq-w75r-8gcw](https://github.com/advisories/GHSA-9jrq-w75r-8gcw), [rq7h-c2jc-7f22](https://github.com/advisories/GHSA-rq7h-c2jc-7f22), [698v-4r3x-3vcv](https://github.com/advisories/GHSA-698v-4r3x-3vcv), [r825-w8mm-5pxw](https://github.com/advisories/GHSA-r825-w8mm-5pxw), [587h-7wmj-h5pm](https://github.com/advisories/GHSA-587h-7wmj-h5pm), [fx2h-pf6j-xcff](https://github.com/advisories/GHSA-fx2h-pf6j-xcff) |
| `ws` | 8.22.1; 8.20.0 | 8.23.0 | 3 | [58qx-3vcg-4xpx](https://github.com/advisories/GHSA-58qx-3vcg-4xpx), [96hv-2xvq-fx4p](https://github.com/advisories/GHSA-96hv-2xvq-fx4p), [37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) |

The independent vendor advisory [GHSA-p4f5-76q4-ffq7](https://github.com/vitejs/vite/security/advisories/GHSA-p4f5-76q4-ffq7) was not present in the returned Bun advisory payload. Both resolved Vite versions are within its affected ranges; application exposure depends on network-exposed development server operation. Its patched versions are included in the initial targets above. No registry-coverage equivalence or clean audit may be inferred. For Vite 8 the subsequent 8.2 and 8.3 release lines have their own patched floors; use a supported patched version in the declared 8.x range and verify the associated Rolldown fix. `@vis.gl/react-google-maps@1.8.0` directly requires Vite ^8.0.0; do not override it globally to Vite 6. `@google/genai@2.32.0` brings protobufjs and a second ws resolution. The remaining findings affect transitive build dependencies. Reachability and package integrity are not fully qualified. The approved targeted resolution must use the existing Bun lock as input, disable lifecycle scripts during lock-only resolution, inspect all changes, verify exact registry packages and audit again before any executable installation or candidate acceptance. Do not modify the existing owner checkout dependency files during evidence preparation.


### Lock-only remediation candidate, 2026-12-02

Owner-provided candidate resolution evidence, input revision `9ee82c15311cacac4d822d130b8de8f8a2d552c9` and Bun 1.4.5: eight source regression tests passed before resolution; all ten targeted package names updated within their existing major-version constraints. Candidate audit returned exit 0 and an empty object. The agent inspected the four-entry evidence archive without executing packages; the archive SHA-256 `B746337A601DFA8EA89B9FF0793D39691706A15816CD585F375062EF612B0E73` and internal candidate manifest and lock hashes matched the receipt. Candidate manifest SHA-256 `3B7286F10F1B5B9EFB884CAF113AF09FAECE335EFA47C53BDF8EA67216051D54`; lock SHA-256 `DED8EED1A10C567CD14FBD55653598C3DF60784755D99E7D2802136A88D729E7`. Resolution and audit completed at 2026-12-02T05:34:08Z (owner-provided timestamp). Exact candidate files were subsequently committed in `5f44e6fbccb074dcd3e38268300540ca1d895098`, with the stale npm lockfile removed. Owner reported archive, file and staged-object checks passed; the agent verified the remote three-file diff and manifest blob `d1b2136b37ed97a6efa5ba3be2aa7ffc884b9d4b` (LF-normalised candidate) and Bun lock blob `f6b0f744c81064a16395fe77e310515cd40924b9`.

| Package | Candidate resolved versions |
| --- | --- |
| `@babel/core` | 7.29.16 |
| `@protobufjs/utf8` | 1.1.2 |
| `baseline-browser-mapping` | 2.11.41 |
| `browserslist` | 4.29.6 |
| `nanoid` | 3.3.20 |
| `postcss` | 8.5.34 |
| `protobufjs` | 7.6.6 |
| `source-map-js` | 1.3.0 |
| `vite` | 6.4.6; 8.4.1 |
| `ws` | 8.23.1 |

Candidate workspace declarations align with manifest, Vite is development-only at root, packageManager is bun@1.4.5, no trustedDependencies are declared. All 506 individual lock entries have SHA-512 integrity descriptors (baseline 481 entries); a non-cryptographic line fingerprint comparison found 424 matching and 82 changed/new candidate entries, chiefly in the targeted families and related platform-specific build dependencies. The Bun console counts packages differently. The candidate Vite 8 graph resolves Rolldown 1.3.4, above the patched floor referenced by the November Vite advisory. The empty registry audit is not an independent provenance or reachability assessment, nor a native audit. Exact candidate transfer is verified; executable installation, focused regression/build checks and remaining security and native qualification gates are open. No lifecycle script trust granted.

Build toolchain decision within D5: pin Node to [24.23.0 LTS](https://nodejs.org/en/blog/release/v24.23.0) to align the owner and workflow on the same maintained major; prior Node 24.14.1 lacks subsequent security patches ([November security release](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases/)). Pin Rust to [1.100.1](https://blog.rust-lang.org/2026/11/27/Rust-1.100.1/) and retain Bun 1.4.5. Enforce frozen install with explicit script suppression; no new trust or automatic triggers. New pins are proposed qualification inputs, not tested runtime versions. Cargo lock and advisory review remain outstanding because Rust is unavailable in both environments. No workflow dispatch or publication.

### Frontend qualification, 2026-12-02

Owner-provided console evidence at `701956f35d9588b945cf39c7e9c9262f91af6039`: Windows, Node 24.23.0, npm 11.21.3, Bun 1.4.5. Committed dependency object integrity passed; nine source regression tests passed. Fresh exact-snapshot `bun audit --json` returned exit 0 and an empty object; frozen installation with `--ignore-scripts` installed 359 packages. Google GenAI 2.32.0 preinstall and protobufjs 7.6.6 postinstall remained blocked; no script trust required for the verified frontend build. TypeScript lint and Vite 6.4.6 production build passed (3,354 modules, 23.05 seconds); dependency and repository preservation passed. Two non-blocking mixed static/dynamic import chunking warnings concern Tauri core and filesystem modules. Main bundle 2,464.54 kB (654.81 kB gzip); no performance regression claim. Owner-reported evidence archive SHA-256 `C054D211CA1A43E21F77F3EEA139C8FE0E8AEE33B44302CC2A7653532F91D7EA`; archive not supplied for independent inspection at this checkpoint. No private activity data or local absolute paths recorded here.

Frontend source, install, audit and build gates passed on the tested revision. Installed package inventory, application runtime/FIT smoke, native Cargo lock, RustSec audit, native build safeguards, complete action security review and final scope review remain open. Rust/Cargo absent locally; native audit not run. No native compilation, workflow dispatch, release, or risk exception approved. Retain lifecycle suppression and distribution restrictions until applicable disposition.


### Native resolution and advisory evidence, 2026-12-02

Owner-provided evidence at `25a81550309c92f8489aef3006f20f4eada69f1e`: rustup 1.29.3, Rust and Cargo 1.100.1 (Windows x86_64 MSVC), cargo-audit 0.23.0. The agent inspected both supplied evidence ZIPs and verified their reported SHA-256 hashes. Frontend archive `C054D211CA1A43E21F77F3EEA139C8FE0E8AEE33B44302CC2A7653532F91D7EA` contains matching qualification receipt, empty Bun audit and installed inventory; 359 distinct name/version pairs, all targeted candidate versions and Rolldown 1.3.4 present. This is inventory evidence, not independent package execution or a complete path-level installation audit.

Native archive SHA-256 `4021D03C74CC819D793E2CA4609E340968311D7F2BD8C60ADF9C6AB14A8E3A3A`; Cargo manifest SHA-256 `4DDEE093D9D8E7ED12A9D6E62CBAB8541942DDAB698FCE913E43B569F8E2ED2D` (CRLF, content matches tracked manifest), lock SHA-256 `598E5948352988385F2E8212596A4BBBB83EEB19F9F1AE105CDC02EEE3E33325`, Git blob `1c042f8a559eb718402458f68d7a618bd80cf8b5`. Cargo lock format 3, 471 entries including the root; all 470 non-root packages have crates.io registry provenance and checksum descriptors. Native manifest unchanged. Audit database commit `8b46c1ad6c00f8bf237b4b12a64652364eb3b2e8`, updated 2026-12-01T18:08:24+01:00, 1594 advisories; no target or severity filters, no ignored advisories; exit 0, zero vulnerabilities, one informational unmaintained warning.

Resolved direct native dependencies: tauri 2.13.0, tauri-build 2.8.0, tauri-plugin-dialog 2.9.0, tauri-plugin-fs 2.8.0, tauri-plugin-http 2.10.0, tauri-plugin-log 2.10.2 (compatible manifest ranges; not native-runtime qualified). [RUSTSEC-2026-0543](https://rustsec.org/advisories/RUSTSEC-2026-0543.html) concerns chrono 0.4.45. No patched version. Lock lineage: tauri and tauri-build (also other Tauri crates) -> tauri-utils 2.11.0 -> serde_with 3.25.0 -> chrono 0.4.45. [serde_with crate metadata](https://docs.rs/crate/serde_with/3.25.0) describes chrono as optional. Cargo resolves lockfile entries across features and targets; presence alone does not demonstrate compiled or runtime reachability ([Cargo resolver](https://doc.rust-lang.org/cargo/reference/resolver.html)). Next gate: feature-aware reverse tree across actual target triples under the exact lock, then determine whether warning is inactive or needs explicit owner risk disposition. Do not suppress the advisory or force an incompatible upstream substitution. Candidate lockfile not committed yet; preserve exact bytes. Native compilation, application smoke, locked build enforcement and final supply-chain review outstanding. No release or merge authorised.


### Native reachability and locked build safeguards, 2026-12-02

Owner-local evidence at `c34ff4bba5b4a659bc4e4d58955f0ee648d2f5ba`, exact audited lock SHA-256 unchanged: `cargo tree --locked --target <target> --edges features --invert chrono@0.4.45` returned no active reverse tree for Windows x86_64 MSVC, Linux x86_64 GNU, macOS x86_64 and macOS aarch64. All-target serde_with 3.25.0 reverse tree showed only alloc, default, macros and std features. Lock and repository preservation passed. This qualifies the default resolved feature graph, not compiled binaries. The pinned Tauri CLI 2.12.4 source (crates/tauri-cli/src/interface/rust.rs, build_options) adds tauri/custom-protocol during production builds; repeat reachability with that feature before final disposition. Proposed owner disposition: retain the optional inactive lock entry, no advisory suppression or dependency override, re-evaluate on dependency/feature/target change and by 2027-03-02 or before release qualification, whichever is earlier. Owner acceptance pending.

Prepared locked build safeguards: canonical Cargo.lock alongside the Cargo.toml template, copied during native workflow and local setup; exact manifest/lock comparison (normalising line endings), active Rust version check, cargo metadata --locked with production feature, explicit --locked runner arguments for dev/build, and post-build file checks. The local bundle command checks resolution but does not compile or prove provenance of a pre-existing binary. Native lock transfer still pending; build guard deliberately fails until it is supplied. No new workflow triggers or publication paths. Package manifest changes are scripts only; Bun dependency declarations and lock unchanged. Guard execution, production-feature reachability, runtime/FIT smoke, repeatable review and final security review remain outstanding.

---

## Future packages

| Package | Objective and acceptance boundary |
| --- | --- |
| VA-FUT-015 | Route planning: evaluate local/remote routing, privacy, licensing and route export; require explicit provider approval |
| VA-FUT-016 | Pre-built individual workout library: versioned workout schema, intervals/targets, validation and export |
| VA-FUT-017 | Pre-built training plans: calendar, workout references, progression and editable scheduling |
| VA-FUT-018 | Training plan recommendations: explainable recommendations using qualified profile/load, safety and uncertainty; no unsupported prescription |
| VA-FUT-019 | Wahoo DTL: investigate published method and reference evidence, qualify or withhold; do not claim proprietary equivalence |
| VA-FUT-020 | Wahoo 4DP: effective-dated NM, AC, MAP and FTP, measured versus estimated provenance and qualification |
| VA-FUT-021 | Expanded analytics: define each metric contract, evidence, test vectors and limitations before implementation |
| VA-FUT-022 | Categorisation: purpose Race/Training/Free Ride, race format Criterium/Scratch/Handicap, environment Outdoor/Indoor/Virtual, classification provenance and editable metadata; avoid mutually exclusive virtual/race categories |

Future scopes are deferred, not authorised. No timeline or resource estimates are represented as measured.
