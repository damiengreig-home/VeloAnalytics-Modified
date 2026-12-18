# VeloAnalytics Modified: domain context

Canonical domain vocabulary. Architecture is in `docs/DESIGN.md`; owner authority is in `docs/DECISIONS.md`.

## Terms

- **Athlete configuration:** physiological parameters, effective-dated per activity. Never assume current values apply historically.
- **Activity:** one recording with native telemetry, derived metrics, laps and source provenance.
- **Activity history:** catalogue and period-scoped analysis. Period and bucket grain are separate.
- **Measurement availability:** `measured`, `derived`, `carried-forward`, `estimated` or `unavailable`. Measured `0` is not unavailable.
- **Metric-duration curve:** best qualifying contiguous mean (or an explicitly specified alternative) per integer duration. Never crosses activities.
- **PCO:** pedal platform centre offset, in `MM`.
- **Rider position:** `seated`, `standing`, `transition` or `unknown`, as recorded.
- **CP and W':** distinct from FTP and Wahoo 4DP. Keep W' estimate and applied provenance separate; withhold affected results on stale or missing inputs.
- **Reference CP:** the configured, effective-dated critical power used for zones and manual W' analysis. Activity-derived CP estimates remain separately attributed.
- **Method qualification:** new metrics follow original methodology and are qualified before any claim of equivalence with a proprietary metric.
