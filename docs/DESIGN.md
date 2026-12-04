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
| Activity | Desktop: collapsible catalogue with guarded Refresh All; Overview (map), Details (laps), Metric Analysis (retained curve, zones and W' Balance series), Cycling Dynamics. Dedicated W' Balance tab hidden. |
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
| Chart composition | Accept selected series, axis assignments, shared domain and cursor; preserve compatible units, labels and colours |
| Duration curve | Compute exact qualifying contiguous duration statistic with coverage and source interval; use timestamps or verified 1-second grain; cache by activity/version/metric/policy |
| Zone analysis | Apply global power/HR percentage policy to each activity's effective physiological thresholds; planned duration/timeline and cadence work keeps unknown separate from valid zero |
| History aggregation | Resolve date interval and bucket grain; aggregate eligible activities; compare matching previous period |
| PMC | Compute full-history load state before filtering display; optional labelled descriptive trend, not a forecast |

These are conceptual interfaces. Implementation packages must define exact contracts, test vectors and file locations before code changes. Reuse worker channels and persistence where justified; no pass-through abstraction simply to rename existing calls.

---

## Chart and metric semantics

Metric Analysis, Cycling Dynamics Timeline and W' Balance support separate lanes, multiple compatible series on one axis and multiple explicitly labelled axes; mixed units cannot silently share an axis. Reuse existing metric palette, tooltip and cursor behaviour. Categorical position remains a discrete track; no numeric normalisation by default. Optional normalised comparison requires separate explicit approval.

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
