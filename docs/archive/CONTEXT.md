# VeloAnalytics Modified context

- Athlete configuration: physiological parameters effective for a dated activity; do not assume present values apply historically.
- Activity: one selected recording with native telemetry, derived metrics, laps and source provenance.
- Activity history: catalogue and period-scoped aggregate analysis; period and bucket grain are separate.
- Measurement availability: measured, derived, carried-forward, estimated or unavailable; measured zero is not unavailable.
- Metric-duration curve: best qualifying contiguous mean (or explicitly specified alternative) for each integer duration; never cross activities.
- PCO: pedal platform centre offset in MM. Rider position: recorded seated, standing, transition or unknown.
- CP and W' are distinct from FTP and Wahoo 4DP. Follow original methodology and qualify new metrics before claiming equivalence.

See [design](docs/DESIGN.md) for proposed interfaces and [decisions](docs/DECISIONS.md) for authority.
