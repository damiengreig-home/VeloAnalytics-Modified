# Architecture and design

Target architecture and module contracts. Authority and history are in `DECISIONS.md`; package status in `ROADMAP.md`; vocabulary in [CONTEXT](../CONTEXT.md). See the [existing design standards](archive/AGENTS.md) for UI conventions and [metric colours](../src/constants/metricColors.ts) for the application palette. Exact interfaces, test vectors and file locations are defined per package before code changes.

## 1. Principles

- Local-first: React, TypeScript, Vite, Recharts, Tauri; localStorage and IndexedDB; no new remote services.
- Incremental page extraction with deep modules behind small tested interfaces. No rewrite and no pass-through abstractions.
- Original source bytes, storage keys, import/export contracts and scientific attribution are preserved. Derivatives are rebuildable.
- Missing is never zero; unavailable is explicit and carries a reason.

## 2. Page composition

| Page | Modules and behaviour |
| --- | --- |
| Athlete | Summary, today's effective physiological configuration, Parameter History |
| Settings | Application configuration, global power and HR zone ranges (cadence zones planned), equipment, Local Timezone, Intelligence |
| Activity | Catalogue pane with guarded Refresh All; tabs Overview (map), Details, Analysis (Metric Analysis, Metric Curve, Best Splits, By Gradient), Cycling Dynamics, Custom. Standalone W' Balance tab hidden; series retained |
| Performance | Cycling-only shared period; Metric Curve, PMC, Daily Training Dose and Intensity, Volume Trends; focus view per chart |

The shell owns navigation, upload and sync, theme and application settings. Selected-activity state is independent of history filters. Performance works with no selected activity; Athlete works with an empty library. Analytical panels are always visible on desktop; catalogue width and chart focus remain.

## 3. Module seams

| Module | Interface and invariants |
| --- | --- |
| Athlete profile | Resolve each parameter as of activity timestamp; non-overlapping intervals per kind; explicit unknown and provenance; no fabricated historical dates |
| Activity repository | List and filter summaries; load selected telemetry; retain original bytes and IDs |
| Telemetry availability | Per metric: measured count, coverage, provenance, unavailable reason; zero valid |
| Duration engine | Exact covered-duration statistic with coverage; shared by Metric Curve, Best Splits and history; cached by activity, version, metric and policy |
| Zone analysis | Apply global power and HR percentage ranges to each activity's effective thresholds; unknown coverage separate from zero |
| History aggregation | Resolve date interval and bucket grain; aggregate eligible activities; compare equal-exposure previous period |
| PMC | Compute full-history load before filtering the display; any trend line is labelled and descriptive, not a forecast |

## 4. Chart and metric semantics

- **Custom chart:** one X field, multiple Y metrics, automatic associations, stable distinct colours, title-case labels. Mixed quantities share one raw numeric Y scale with a warning and legend units; no silent normalisation. Line mode follows acquisition order; scatter is used for angular fields; missing observations are not filled. Settings are session-local; PNG export.
- **Metric Analysis:** colour-matched average references from existing summaries or finite raw-sample means (altitude, slope, W' Balance), independent of smoothing.
- **Metric Curve and Best Splits:** one read-only engine for the selected activity, fixed splits and history. The selected activity calculates every integer-second duration through the shorter of 3600 seconds and the metric's longest covered run. Splits select 5, 60, 300, 1200 and 3600 s. History uses the existing 13 durations. A valid left observation holds to the next processed timestamp, at most 5 s; no terminal extrapolation. Missing, non-finite, negative and zero-HR values are invalid; zero power, speed and cadence may be valid. Duplicate timestamps, missing values and longer gaps split covered runs; invalid or backward clocks withhold results. Exact maxima occur at window-edge boundaries (two monotone integral scans per duration). No interpolation of cached points; unattributed all-zero power is withheld.
- **Zones and CP:** power and HR overlays use the activity-applied CP and maximum HR (current reference values on Performance); speed and cadence have no zone control. Zone shading implies neither sustainable duration nor time in zone.
- **By Gradient:** contiguous finite elevation and increasing-distance geometry with at least 20 m support, centred where possible; never bridges unqualified, stationary or reset intervals. Ascent at or above +1%, descent at or below −1%, flat between (1e-10 tolerance). Time-weighted means per metric; percentages use total elapsed duration; unknown time reported separately. Legacy slope zero is not proof of flat.
- **Details:** elapsed span from first and last coherent processed records, else summary duration; Active Duration sums qualified intervals with positive cadence; descent sums finite adjacent elevation loss; derived crank torque is `60 × power ÷ (2 × π × positive cadence)` and is not pedal torque effectiveness; minimum from finite unsmoothed samples; xPower stays a single aggregate; body mass from the applied KG snapshot.
- **Cycling dynamics:** PCO and rider position have independent persisted Auto, Show and Hide preferences. Auto displays a metric when it has qualified evidence, Show explains gaps, and Hide suppresses the metric in the Cycling Dynamics panels and their exports. The Custom chart offers qualified measured PCO as an independent raw field. Backup and restore accept optional preferences without changing the bundle or database version. FIT PCO carry is side-specific and limited to 2.5 seconds during pedalling, with timer, gap and clock boundaries. Rider position uses timed intervals with explicit unknown and unqualified coverage. Older cached PCO and position require reprocessing from original source before they can be qualified. Balance, TE, PS and recorded phase remain independently available. See [methodology](METHODOLOGY.md#127-conditional-visibility--graceful-fallback) and [source evidence](references/cycling-dynamics-sources.md).
- **Dose and volume:** weekly default with daily, monthly and yearly grains; load sums; RI aggregates by positive activity score (weight 1 for valid RI with zero score); PMC recurrence and xPower unchanged.

## 5. Periods and historical comparison

- Performance offers All time, 1Y, 6M, 3M, 6W and Custom. Applied bounds include both local dates. Source-local evidence takes precedence over the configured timezone fallback. Unresolved dates are counted separately.
- Bucket grain (day, week, month, year) is independent of period. Previous-period comparison is labelled; partial buckets compare equal exposure; no division by zero.
- VA-HIS-010 uses the applied cycling population for the overview, newest-first table and volume and dose summaries. Each activity ID contributes once. The table opens the exact ID through the guarded Activity loader. Activity sidebar filters and comparisons remain independent.
- The overview and charts share base-unit totals and contribution counts. Averages require complete coverage. Beyond 3,660 calendar buckets, charts show occupied buckets only and identify the average denominator. PMC retains its separate predecessor inputs.

## 6. Persistent historical metric curves

- **Storage:** existing `VeloAnalyticsDB` upgraded non-destructively to schema 2. Stores: `activityAnalyticalState`, `activityMetricCurves`, `historicalMetricCurves`, `historicalMetricState`. Activities and original bytes are preserved; schema 2 is forward-only.
- **Per-activity record:** versioned compact arrays (four metrics, 13 durations) with null for unavailable, coverage, contributing ID and date, calculation timestamp, and a SHA-256 fingerprint of canonical processed timestamps, metric inputs, manual classification and power qualification (`covered-duration-v1`). Winning-interval offsets are null because the engine does not expose them. Windows never join across activities.
- **Historical bests:** All Time Best and trailing 90 inclusive local calendar days, per metric and duration, with contributor provenance. Activity lookup is as of the activity's local date (all eligible same-day rides included; no later date contributes). Rolling bests expire at contribution date + 90 days, so a best can decrease without a new ride. Ties prefer the earliest qualifying date, then ascending activity ID. Custom periods aggregate compact records on demand.
- **Lifecycle:** source mutation and invalidation share one IndexedDB transaction and advance a source epoch. A dedicated worker reads at most one activity per request, under a persisted two-minute lease with owner and token; commits require matching source epoch, catalogue revision, source revision, lease and method. Generations are staged and published atomically by compare-and-swap; only dirty date ranges are recalculated (both old and new dates for moves). Queries never read source telemetry, require a current published generation and a current-catalogue guard, and withhold stale or incomplete results.
- **Recovery and archives:** derivatives are excluded from archive formats; restore reconciles source availability and catalogue membership; export deduplicates output without deleting source rows; no destructive repair.
- **Qualified limits:** synthetic 120, 500 and 1,500 activity workloads passed within fixture scope. Unqualified: multi-tab catalogue edits, physical quota exhaustion, worker peak memory, private-scale import, native and release builds.

### Selected-activity elapsed zones (VA-ANA-009)

Activity → Analysis → Training Zones derives cycling timelines and totals in memory from the selected processed telemetry and qualified activity profile receipt. The chart and table share one classification result, including the unknown bucket. Power and HR use global percentage ranges with the activity-applied Reference CP and maximum HR. The existing stale-receipt gate applies before the activity renders. A default or estimated power benchmark cannot qualify as Reference CP.

Settings → Zones saves cadence ranges in the standalone `veloanalytics_cadence_zones` preference alongside the guarded profile save. Version 2 configuration and full backup include optional `cadenceZones`. Bundles without it retain the current cadence preference. Explicit empty ranges clear the preference. Restore validates both documents before the existing verified rollback-capable write. Athlete profile schema 4, activity profile receipt version 2 and historical IndexedDB schema 2 retain their shapes. Legacy cycling zone summaries remain compatible stored fields and the elapsed view ignores them. Non-cycling display, Metric Curve and the historical numerical engine retain their established consumers.

### 6.1 Selected-activity dense durations (VA-ANA-008)

The worker receives only the selected metric's qualified time, integral and value arrays, with covered-run boundaries. A one-second-aligned run needs one prefix-integral scan per duration. Irregular runs sweep both edge alignments, including fractional starts or ends. Results cover the whole qualifying activity within the duration domain. For equal accumulated totals, the earliest start wins. Tests compare results against direct integration with an absolute tolerance of 1e-9 plus 1e-12 times the expected magnitude.

The versioned worker returns exact values and start offsets in milliseconds from the first processed record. Window end is start plus duration. One worker is active per mounted Activity curve. Switching metric or source, or leaving the panel, terminates obsolete work. The cache retains at most four metric results for the current source snapshot and power qualification. Work above 100,000 timeline intervals is withheld. A 10-second timeout terminates stalled work and exposes retry. The Activity view can show existing fixed-duration values while dense results are unavailable.

The Activity chart draws a smooth line through calculated points. The duration input, tooltip and CSV use the computed values. Historical points on the dense display are shown as markers at their calculated durations. Performance, persisted activity curves, historical generations and exports of stored activity data keep the existing schema and method identity.

### 6.2 Current activity analytics data model

The application stores the activity catalogue and athlete profile in localStorage. IndexedDB stores the source payload and rebuildable analytical records. Relationships in the diagram are enforced by application and transaction checks. Only fields marked `PK` are IndexedDB keys.

```mermaid
erDiagram
    ATHLETE_PROFILE {
        integer schemaVersion
        array effectiveDatedRecords
        object fallbacks
        string fallbackTimeZone
    }
    ACTIVITY_CATALOGUE_ENTRY {
        string id
        string date
        string sportCategory
        string profileInputIdentity
    }
    STORED_ACTIVITY {
        string id PK
        object fullSummary
        array fullData
        blob originalFile
    }
    ACTIVITY_ANALYTICAL_STATE {
        string id PK
        string sourceRevision
        string analyticalIdentity
        string status
        string reason
        object lease
    }
    ACTIVITY_METRIC_CURVE {
        string id PK
        string date
        string sourceRevision
        string analyticalIdentity
        string methodVersion
        object coverage
        object curves
    }
    HISTORICAL_METRIC_STATE {
        string id PK
        integer sourceEpoch
        string catalogueIdentity
        object published
        string status
    }
    HISTORICAL_CHANGE_POINT {
        string generationId PK
        string date PK
        object allTimeBest
        object rolling90DayBest
    }
    ATHLETE_PROFILE ||..o{ ACTIVITY_CATALOGUE_ENTRY : "supplies effective inputs"
    ACTIVITY_CATALOGUE_ENTRY ||..o| STORED_ACTIVITY : "locates payload by ID"
    ACTIVITY_CATALOGUE_ENTRY ||..o| ACTIVITY_ANALYTICAL_STATE : "reconciles by ID"
    STORED_ACTIVITY ||..o| ACTIVITY_METRIC_CURVE : "supplies telemetry"
    ACTIVITY_ANALYTICAL_STATE ||..o| ACTIVITY_METRIC_CURVE : "qualifies revision and identity"
    HISTORICAL_METRIC_STATE ||..o{ HISTORICAL_CHANGE_POINT : "publishes generation"
    ACTIVITY_METRIC_CURVE }o..o{ HISTORICAL_CHANGE_POINT : "contributes winning values"
```

| Entity | Physical location and key |
| --- | --- |
| Athlete profile and activity catalogue | localStorage keys `veloanalytics_athlete_profile` (schema 4) and `veloanalytics_history` (array of entries keyed logically by activity `id`) |
| Stored activity | `VeloAnalyticsDB` v2, `activities`, key `id`. The `data` object embeds `fullSummary`, `fullData[]` and the original file when retained. The summary embeds the activity-applied profile snapshot |
| Analytical state and activity metric curve | `activityAnalyticalState` and `activityMetricCurves`, each keyed by `id`. Curves also have a `byDate` index. Each curve stores the `covered-duration-v1` result for four metrics at 13 durations |
| Publish state and historical change points | `historicalMetricState` has the singleton `historical-curves`. `historicalMetricCurves` uses the composite key `[generationId, date]`. Each populated best point embeds its winning `activityId` and `activityDate` |

A catalogue entry can exist without a stored source payload. Analytical state can record a missing or excluded source without a curve. The published pointer identifies the queryable generation. The source epoch, catalogue identity, source revision and analytical fingerprint protect eligibility and freshness.

Import completion means the file was processed and its activity can appear in the catalogue. Cycling calculations require an attributable activity local date so they can resolve effective-dated athlete inputs. A source UTC instant needs the configured Local Timezone when the original does not provide a trustworthy local date. If the cached activity lacks start evidence, refresh can attempt recovery from a retained original FIT. The catalogue and source remain available when qualification is blocked.

See the [IndexedDB schema](../src/services/historicalCurveSchema.ts), [activity catalogue and refresh logic](../src/hooks/useActivityHistory.ts), [athlete profile storage](../src/lib/athleteProfileStorage.ts) and [activity start evidence](../src/lib/activityStartEvidence.ts).

## 7. Single effective-dated Reference Critical Power (VA-ATH-027)

- **Profile and restore:** D1–D7 Option A makes `cp` the sole active configured CP timeline in athlete profile schema 4. The validated archive keeps the original schema, reference and manual CP records, fallbacks and allocation evidence from before timeline normalisation. Edits preserve the archive and schema version. V1 configuration restore archives manual overrides as undated evidence, including explicit null. V2 restores the complete validated profile. The retired zone archive remains separate and IndexedDB stays at schema 2.
- **Calculation receipt:** Version 2 records the active reference and leaves the retired override slot unknown. The processor uses an explicitly configured or attributable legacy reference for manual W' Balance input, preserving the inherited 125-to-250 W attribution rule. Default or estimated CP keeps its own provenance. Activity estimates, W' capacity and analysis mode remain independent.
- **Equivalent refresh:** Cross-version reuse requires valid receipts, unchanged other effective inputs and matching applied model values and provenance. Refresh additionally checks attributable stored and catalogue start evidence, the exact previous catalogue receipt, matching source and sport, usable power, complete finite balance and zone payloads, and unchanged virtual-power mass where applicable. Recalculation or original-source recovery handles other cases.
- **Custody and publication:** Source replacement records the original receipt, target key and equivalent or recalculated transition method. Source and live catalogue/profile guards apply at the existing compare-and-swap boundary. Compact curves can be rebound only when the transaction proves numerical identity. Source epoch, fingerprint, method, revision, lease, worker receipt and generation publication guards still apply.
- **Recovery and durability (D8):** Later original-FIT recovery and cached recalculation preserve the retired receipt and transition target. Cycling without an attributable local date stays stale and blocked. Stored estimation evidence must contain both positive finite values or explicit nulls. Missing or malformed evidence requires original-source recovery. A still-matching catalogue row must pass synchronous write and exact readback before the in-memory identity or batch qualification advances. On failure the committed source and stale catalogue remain available for retry or reopen.
- **Ordinary activation (D9):** The canonical application uses schema 4 for startup, restore, editor and history, Reference CP status, W' Balance and Velo Coach. Validated storage and restore own migration and archive preservation. Legacy policy helpers serve compatibility tests. Development fixtures require an explicit synthetic query parameter on HTTP `127.0.0.1` plus empty-origin, database and marker checks. The runner uses disposable browser profiles.
- **Operational limits:** Use one writing tab because catalogue localStorage and IndexedDB use separate transactions. Schema 4 is forward-only relative to schema 3. Preserve verified source and configuration backups before any separately authorised private startup. [PR #12](https://github.com/damiengreig-home/VeloAnalytics-Modified/pull/12) integrated the ordinary-build policy after isolated synthetic qualification. See [DECISIONS](DECISIONS.md) for approval and qualification provenance.

## 8. Open design questions (owner decision required)

- Cadence zone thresholds, PMC trend method and period-comparison semantics.
- Whether to split the historical-zones tranche of VA-HIS-011 into its own package ID.
- Never claim proprietary metric equivalence (Wahoo DTL, 4DP) without evidence.
