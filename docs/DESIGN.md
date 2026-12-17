# Proposed cycling analytics design

Status: proposed for owner review. No application implementation authorised by this document.

## Intent and constraints

Preserve the current local-first application, original design system, import/export, storage and scientific attribution while separating athlete, selected activity and history views. Remove specified UI surfaces without deleting stored source data. Do not change stack or introduce external services. Keep non-cycling records accessible; preserve existing specialised views unless separately approved for removal.

Alternatives: minimal conditional rendering would retain App.tsx coupling; full rewrite would introduce migration risk and duplicate existing functionality. Recommended incremental page extraction with deep modules behind small tested interfaces gives locality and reuse without a rewrite. These are proposed engineering choices, not owner-approved implementation decisions.

---

## Page composition

| Page | Modules and behaviour |
| --- | --- |
| Athlete | Effective-dated physiological configuration, parameter history and activity summary |
| Settings | Application configuration, global power/HR zone editor (cadence zones remain planned), equipment management and local timezone |
| Activity | Desktop: collapsible catalogue with guarded Refresh All; Overview (map), Details (laps), Metric Analysis (retained curve, zones and W' Balance series), Cycling Dynamics, Custom. Dedicated W' Balance tab hidden. |
| Performance | Cycling-only shared period; Power Curve, PMC, Daily Training Dose & Intensity and Volume Trends grid, equal initial chart heights (400 px) and in-pane focus controls (560 px focused). |

Shared shell owns navigation, upload/sync, theme and application settings; selected activity state is independent of history filters. Selection in catalogue opens Activity; preserve selection when returning to history. History works without selected activity; Athlete works with empty library. Keep collapsibility, capsules, responsive design, exports and existing colour tokens. Activity Details groups identity/source, equipment, timing, physiological parameters, performance and exports.

Remove Siri, Intelligence (including settings and drawer), Sleep Trends, Recovery Status, PulseOX and Respiration Rate Trends from UI, including related summary/readiness, help and actionable entries. Retain underlying imports/storage and backwards-compatible settings; disable automatic UI-triggered coach/health actions where relevant, without silently deleting health data. Audit any residual native integrations and distinguish UI removal from backend decommissioning.

---

## Analytical module seams

| Module | Proposed small interface and invariants |
| --- | --- |
| Athlete profile | Resolve parameter as of activity timestamp; non-overlapping effective intervals per kind, explicit unknown and provenance; migrate current settings without fabricated historical dates |
| Activity repository | List/filter summaries and retrieve selected telemetry; retain original bytes and existing IDs |
| Telemetry availability | Per metric measured count, coverage, provenance and unavailable reason; zero valid; no blanket activity exclusion |
| Custom chart composition | Four field picklists, one multi-series axis at a time, explicit X/Y associations, compatible quantities and independent labelled scales; preserve raw values and colours |
| Duration curve | Compute exact qualifying contiguous duration statistic with coverage and source interval; use timestamps or verified 1-second grain; cache by activity/version/metric/policy |
| Zone analysis | Apply global power/HR percentage policy to each activity's effective physiological thresholds; planned duration/timeline and cadence work keeps unknown separate from valid zero |
| History aggregation | Resolve date interval and bucket grain; aggregate eligible activities; compare matching previous period |
| PMC | Compute full-history load state before filtering display; optional labelled descriptive trend, not a forecast |

These are conceptual interfaces. Implementation packages must define exact contracts, test vectors and file locations before code changes. Reuse worker channels and persistence where justified; no pass-through abstraction simply to rename existing calls.

---

## Chart and metric semantics

VA-CHT-005 isolates exploratory composition in the Custom Activity tab, retaining the accepted Metric Analysis and Cycling Dynamics layouts and the hidden standalone W' Balance tab. Primary X/Y are required, secondary X/Y optional; only one axis can have multiple fields and shared scales require semantic compatibility. Associations are explicit when two X scales are selected. Line mode uses recording order, scatter is mandatory for circular fields, and missing observations are not filled. Configuration is session-local to the selected Activity view, without storage changes. Metric Analysis can show colour-matched average reference lines from existing activity summaries or finite raw-sample means for altitude, slope and W' Balance, independent of smoothing. Power Curve can show existing power-zone bands against the activity's applied dated reference CP, or today's effective reference CP for historical comparison. Zone shading does not imply sustainable duration or historical time in zone. No numeric normalisation, scientific calculation changes or broader chart refactor.

PCO and rider position each have independent persisted visibility settings: Auto (default; hide when unavailable), Show (show unavailable explanation, not fabricated data), Hide (suppress relevant chart and card regardless of data). Apply to summary graphics, timeline and exports consistently; preserve raw values and valid TE/PS/balance. Availability must reflect source measurements rather than aggregate fallback. Missing PCO is not 0 MM; missing position is unknown, not seated or zero duration. Hold only within explicit metric-specific age and timer rules; label carried-forward samples. Time-weight position by intervals and classify FIT transition codes without inferring unrecorded periods.

Power Curve defaults to power; add metric selector for eligible continuous measures (power, HR, cadence, speed initially proposed). Compute best mean over integer-second durations, not interpolation of existing curve points. Bound to valid contiguous duration, do not span activities or pauses; define coverage and missing policy explicitly before implementation, preserving legitimate zero. Historical curve is the maximum qualifying per-activity result per duration; retain winning source interval. No maximum/minimum interpretation for categorical or non-comparable data. Dense exact calculation may be quadratic; profile worker execution, cancellation, cache invalidation and memory for long rides before selecting optimisation or maximum duration. Do not present approximation as exact.

Training Zones retain distribution and add time-axis zone bands for power, HR and cadence. Cadence thresholds are configurable, not assumed physiological equivalents to power zones. Show unknown coverage and effective profile version. Under the accepted VA-ATH-004 schema-3 policy, historical power/HR classifications use the current global percentage ranges and each activity's effective physiological thresholds. Changing global ranges invalidates affected receipts. Future historical zone duration aggregation must reconcile qualified results; cadence and exact duration semantics remain proposed.

---

## Periods and historical comparison

Proposed presets: all time, trailing 7/28/90/365 days, week/month/year to date, custom date interval. Use explicit local calendar/timezone semantics and half-open internal bounds. Bucket grain (day/week/month/year) is independent of period. Previous equal-length period or calendar-aligned comparison explicitly labelled; partial buckets compare equal exposure and avoid division by zero. Activity Overview includes count, duration, distance, elevation, work and available load; no missing metric treated as measured zero. PMC trend lines are optional, labelled per series and method/window; retain LTS/STS/SB historical warm-up. Establish accepted method before coding. History charts must reconcile filtered catalogue totals, and selecting a row must load that exact activity.

---

## Risks and decisions before implementation

- Effective-date baseline, local date semantics and historical recalculation policy require owner review.
- Define exact duration grain, pause and coverage handling, eligible metric aggregations and performance budget; validate irregular and missing samples.
- Agree cadence zone thresholds, PMC trend method and period comparison semantics.
- Licence gate: application title, About notice, distributed binary identity, retained attribution and CHANGES entry before executable release. Documentation-only baseline does not satisfy runtime identity.
- Future route planning, training plans/workouts/recommendations, Wahoo DTL/4DP, expanded science and classifications are separate packages; never claim proprietary metric equivalence without evidence.

VA-UI-024 approved Details scorecard: Metric/Min/Avg/Max matrix; minimum from finite unsmoothed processed samples (zero HR excluded; legitimate zero power/cadence/speed retained), existing summary averages and maxima retained; xPower remains a separately labelled weighted-power aggregate, unknown statistics unavailable; grouped metadata and retained exports. Original FIT recovery uses native parse and existing processor plus guarded derivative transaction, retains catalogue identity and original bytes, requires resolved local date. No implicit browser timezone or filename attribution.

Desktop refinements: source time rendered HH:mm:ss in explicitly configured Local Timezone when attributable source instant exists, otherwise unavailable. Ascent belongs to Timing and distance. No StdDev column added pending separate analytical requirement. Training Dose & Intensity retains weekly (default), monthly and yearly grain and adds daily. Sum load; aggregate RI by positive activity score (or weight 1 for valid RI with zero score), matching existing PMC daily convention. Missing RI unavailable; no change to PMC recurrence or xPower scientific calculation.

### VA-CHT-005 revised desktop acceptance (2026-12-17 AWST)

Owner revised the desktop presentation after technical/HTTP qualification. Always-visible main analytical panels supersede earlier global and section collapsibility; retain catalogue width, chart focus, export and info interactions. Daily Volume Trends uses the existing period-aware daily bucket engine; weekly remains default. Activity tab is Analysis; its Metric Analysis panel retains its existing timeline and average methodology. Show Averages shares the Ride Metrics control row.

Custom now uses one X field, multiple Y metrics, automatic associations, distinct stable series colours and title-case labels. Mixed quantities share a single raw numeric Y scale with an explicit mixed-unit warning and units in the legend; no silent normalisation. Retain raw finite observations, scatter for angular fields, acquisition-order lines, activity-local selections and PNG export. This supersedes the four-axis composition design. No changes to persisted summary, profile, original data, dependency or scientific methods.

Owner further requested the activity Metric Curve (Power, Speed, Heart Rate, Cadence), activity-effective CP and maximum-HR zone overlays where applicable, Best Splits (5/60/300/1200/3600 seconds), gradient breakdown and Details scorecard restructure. These analytical changes remain outstanding. Proposed bounded read-only contract: actual elapsed timestamp duration with explicit coverage and gap rules, independent per-metric best sustained averages; no silent substitution of missing observations or rewriting cached historical curves. Use the same engine for Metric Curve and Best Splits. Proposed gradient boundaries: ascent at or above +1%, descent at or below -1%, flat strictly between; unclassified intervals reported separately. Existing processed slope may contain synthetic zero without grade provenance; qualify gradient evidence before classification. Active Duration is elapsed interval time with positive cadence, not speed-derived moving time. Derived crank torque uses power and positive angular velocity, not pedal torque effectiveness. Show unavailable for unsupported quantities; xPower remains a single activity aggregate. Establish end-time evidence and applied body mass provenance; do not infer unknown source dates. Detailed methodology, tests and reference evidence must precede acceptance. Historical dense curve and native qualification remain separate.

### VA-CHT-005 activity analytics contract (2026-12-17 AWST)

Owner instructed continuation of D08–D16. Activity Metric Curve and Best Splits use a single read-only engine at the existing thirteen displayed durations (1–3600 seconds); Best Splits selects 5, 60, 300, 1200 and 3600 seconds from those same values. For each metric, hold a valid left observation only to the next processed timestamp, with a maximum interval of five seconds; no terminal extrapolation. Missing/nonfinite/negative values and HR zero are invalid; power, speed and cadence zero may be valid. Unsupported power (including unattributed all-zero data) is withheld. Duplicate timestamps, missing values and longer gaps split covered runs; invalid or backward clocks withhold interval results. Manual summaries do not qualify compatibility points as record telemetry. Exact maxima of piecewise-constant integration occur at a window-edge boundary; two monotone integral scans per duration give O(number of records × selected durations) curve computation. No interpolation of existing cached curves. The original processed record stream can contain derived/synthesised timestamps or measurements without per-record provenance; this contract is not FIT timer-event or original-source validation. Activity power and HR overlay thresholds use the activity-effective CP and maximum HR respectively; speed and cadence have no zone control. Use dated positive reference and applicable definitions. No mixed-method historical overlays on the new Activity chart; existing Historical Power Curve and cached history remain unchanged, including non-cycling legacy Power Curve behaviour.

By Gradient uses contiguous finite elevation and increasing-distance geometry with at least 20 m support, centred where possible and shifted at run edges. The window is bounded by actual observed distance samples; it never bridges an unqualified interval, stationary interval or distance reset. Do not use legacy slope zero as proof of flat. Ascent ≥ +1%, descent ≤ -1%, flat between (only 1e-10 floating-point tolerance). Time-weighted means over available metric intervals, independently per metric; duration and distance use classified intervals; percentages use total elapsed activity duration, with unknown/stationary/unqualified time reported separately. Flat grade average is time-weighted, ascent maximum and descent minimum are extrema. New Details grade uses the same derivation, not necessarily the legacy timeline slope.

Details uses first/last coherent processed record elapsed span where available, otherwise existing summary duration. Display attributable source start and last coherent processed record in configured Local Timezone; last record is not a verified session end. Active Duration sums qualified intervals with positive cadence, Active Ratio divides by elapsed duration, and partial cadence coverage is explicitly observed rather than counted inactive. Descent sums finite adjacent elevation loss (as existing ascent sums gain); no descent session fallback; missing samples can understate loss. Existing power/HR/speed/cadence summary averages and maxima and xPower retained, xPower extrema unavailable; body mass comes from the applied canonical KG snapshot. Derived crank torque = 60 × power ÷ (2 × π × positive cadence), not measured pedal torque or Torque Effectiveness. New torque/elevation/temperature statistics use finite unsmoothed samples, including legitimate zero and negative temperature/elevation; grade time-weighted. Preserve exports and existing stored calculations, no persistence or source/worker/algorithm modifications to historical data.

### VA-CHT-005 historical metric comparisons (2026-12-17 AWST)

Owner requested Activity All Time Best, 90 Day Best and CP, and Performance Metric Curve replacing Historical Power Curve with the same Power/Speed/HR/Cadence selector, dynamic Zones, All Time Best, Period Best and CP. One Best curve is displayed in All Time scope rather than redundant All Time/Period series. CP is a power-only horizontal reference independent of Zones: activity-applied CP on Activity, current CP benchmark on Performance. HR zones reference the corresponding applied/current maximum HR; no zone control for Speed/Cadence. 90 Day Best is the inclusive trailing 90 local calendar days ending today (not anchored to the selected ride). Existing selected comparison activities remain eligible within the selected period, with clear selection and coverage status.

Both panels use the same covered-duration method as Best Splits: independently maximise per activity and duration, then take the maximum across eligible activities. No legacy sample-count results are mixed. Read stored fullData and fullSummary sequentially via a read-only IndexedDB access with connection release. Require dated cycling rows, current catalogue profile identity and matching intact stored profile receipt; exclude stale, missing, manual/no covered duration and unresolved records, disclose coverage and pending status. Hold only compact in-memory curve results, do not publish partial historical maxima during scanning, yield between reads, cancel obsolete scans and invalidate on catalogue/profile/timezone changes. No writes, original-file parsing, native execution, persisted curve migration or historical load/PMC algorithm change. Large-history browser performance and original-source provenance remain unqualified. Dose grain selector matches Volume Trends desktop sizing.

### VA-CHT-005 final chart presentation

Activity duration values omit the Observed suffix; cadence coverage and meaning remain disclosed beneath the metadata. Gradient cells show numeric values only; explanatory note retains Flat average, Ascent maximum and Descent minimum. Activity curve ordering is All Time Best, 90 Day Best, Current Activity; Performance uses All Time Best, Period Best or the single Best series, then optional comparisons. Legend and tooltip use explicit shared order and regular font weight. PMC legend and tooltip have fixed regular font weight; hover focus remains. Both panels use static opaque tooltips without blur or animation to reduce rendering instability. No scientific changes.

## VA-HIS-011 persistent effective-dated metric history

Owner approved D17–D27 on 2026-12-17 AWST. The current session-local catalogue scan is a bounded interim implementation, not the target architecture.

- **D17/D26:** Persist one versioned activity-curve record per qualified activity, containing compact metric/duration arrays, null for unavailable, contributing activity ID/date, source and calculation identity, coverage and calculation timestamp. Retain the existing four metrics and 13 durations initially. Capture winning interval offsets when the engine can produce them without changing the approved mean; otherwise mark unavailable and document the contract. Never join windows across activities.
- **D18/D19/D20:** Materialise All Time Best and trailing 90 inclusive local calendar-day bests, independently for each metric/duration, with contributing ID/date and deterministic tie handling. Activity lookup is as of its qualified local date (end-of-day, including all eligible same-day activities and the selected activity); no later date contributes. Performance uses latest qualified All Time Best and an independently bounded Period Best; retain single Best for All Time. A rolling best can decrease on expiry even without a ride: use explicit expiry/change dates or a correct bounded compact query for arbitrary as-of dates, not naive carry-forward of an expired value.
- **D21/D22/D23:** Compact IndexedDB derivatives separated from authoritative source records; use a dedicated Web Worker and controlled resumable backfill of already stored telemetry. Establish compatible schema upgrade and recovery, versioned generation publication and invalidation, atomic or recoverable consistency across source writes and derivative updates, progress and cancellation. Never present incomplete or stale maxima as complete. Preserve private source/backup/export integrity, and prove restart reuses qualified persisted results.
- **D24/D25:** Key by analytical source revision and methodology, not selection, renaming, equipment label or React identity. Compute per-activity curve once on successful import or material input revision. Batch materialisation; rebuild impacted cumulative dates from changed date onward, and trailing windows through changed date +89 days (for moved dates use both old/new ranges). Deletion removes contribution; recompute from compact activity curves, not full telemetry. Efficient running maxima and rolling monotonic deques are the proposed initial algorithms. Custom periods aggregate compact curves on demand. Profile/date eligibility and stale coverage follow the existing qualified inputs; no future leakage or silent missing-to-zero conversion.
- **D27:** Verify numerical equivalence, bounded resource use and a representative 1,500+ activity dataset. Warm comparison lookup/metric selection <=100 ms and period selection <=250 ms are proposed targets, not measured performance; document measurement scope. Zero full historical telemetry scans during selection, metric and period changes, or normal reopen with current cache. Keep native/release and future dense-duration/zone functionality out of the initial tranche.

The physical record schema, worker protocol and transactional recovery details must be qualified against actual source paths in the assigned implementation session. Preserve existing calculations, original data and source-date provenance. Later historical zone scope remains tracked in VA-HIS-011 subject to its original zone and catalogue dependencies.

---

### VA-HIS-011 approved physical design (2026-12-17 AWST)

The owner approved P1–P8 in the assigned child session. Retain the existing VeloAnalyticsDB and upgrade non-destructively to schema version 2. Proposed store identifiers are activityAnalyticalState (activity identity and qualification), activityMetricCurves (versioned compact per-activity curves), historicalMetricCurves (generation and effective date) and historicalMetricState (publication and resumable work). Preserve activities and original source bytes.

- Materialise activity dates and rolling expiry dates; cumulative bests include all eligible same-day rides and rolling bests expire at contribution date +90 calendar days. Equal values prefer earliest qualifying local date then ascending activity ID. Custom periods aggregate compact records only.
- Use a versioned fingerprint of relevant processed timestamps, metric observations and qualification inputs at admission, mutation or legacy backfill. Track date and eligibility separately; no historical telemetry scans on normal reads. Method changes invalidate incompatible derivatives.
- Stage historical generations, validate source revisions and catalogue identity at publication, and publish atomically. Recalculate affected cumulative and rolling ranges, using both dates for moves. The initial pure compact reference index is not the incremental storage implementation.
- Use persistent job ownership with revision and generation guards; cross-tab notification is advisory, not publication authority. Source and invalidation commits share an IndexedDB transaction where feasible. Reconcile catalogue/localStorage changes with durable state before publication; do not present stale or incomplete results as complete.
- Derivatives are rebuildable and excluded from existing archive formats; restore reconciles source availability and catalogue membership. Deduplicate exported files without deleting source rows. Do not introduce destructive repair.

Execution slices: compact numerical reference and regression oracle; non-destructive version-1 fixture and schema migration; source identity and mutation transactions; worker and resumable jobs; affected-range generation publication; Activity and Performance consumers; browser recovery, concurrency and representative-scale qualification. Keep all runtime changes gated by relevant executable evidence. No new dependencies, workflows, native qualification or private telemetry.
