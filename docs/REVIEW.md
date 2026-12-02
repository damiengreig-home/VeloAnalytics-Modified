# Repository and analytical review

Baseline: `65ab01d53191b53ed8537bb24223b80874041697`, application package version 2.0.1. Static inspection on 2026-12-02; no browser, desktop or full build validation. Private FIT inputs inspected locally; no original files, activity dates, route traces, measurements or serial numbers are included in this public review.

## Licence and architecture

[LICENSE](../LICENSE) v1.1 permits personal non-commercial modification/distribution with mandatory distinct repository/application/binary names, CHANGES.md, prominent About and README attribution, licence continuity and preservation of scientific attribution. The repository name is now distinct; README/CHANGES are addressed by this documentation baseline. Application title, About notice and distribution identity are still outstanding. No commercial use, upstream PR or release is authorised.

| Area | Observed implementation | Finding |
| --- | --- | --- |
| Application | App.tsx (1,609 lines), SettingsModal.tsx (2,685) | Broad orchestration and UI coupling |
| Charts | Recharts 3.8.1 dependency, MetricAnalysis, MetricLane, CyclingDynamicsCharts, WPrimeAnalysis | Existing lanes; PMC demonstrates multiple Y axes |
| Settings | useSharedSettings.ts, localStorage | Current scalar parameters, not effective-dated |
| History | useActivityHistory.ts, IndexedDB storage | Fixed windows and history analytics coupled to selected activity presentation |
| Curves | services/metrics.ts, useActivityHistory.ts | 13 fixed durations, sample-count sliding window, missing power mapped to zero |
| Zones | ZonesAnalysis.tsx | Power/pace and HR time distribution only |
| Wellness and AI | App.tsx, Header, SettingsModal, SummaryCards | Multiple entry points require removal, not just panels |

---

## Cycling dynamics

Primary vendor sources (retrieved 2026-12-02):

- [Favero FAQ U030, G020, G021](https://cycling.favero.com/faq/): original Assioma DUO supplies rider position and power phase through ANT+ with compatible receivers; PCO is listed for Assioma PRO, not original DUO. Garmin Edge 520 Plus is listed, Edge 520 and Wahoo ROAM 3 are not. This is documented compatibility, not a universal claim about all firmware.
- [Favero measurement overview](https://cycling.favero.com/blog/assioma-all-data/): PCO is exclusive to the PRO line.
- [Wahoo activity history](https://support.wahoofitness.com/hc/en-us/articles/14468333487506-Activity-History-Wahoo-app): additional pedal dynamics depend on supported sensor and application data types.
- Garmin FIT SDK [record](https://github.com/garmin/fit-cpp-sdk/blob/main/src/fit_record_mesg.hpp), [session](https://github.com/garmin/fit-cpp-sdk/blob/main/src/fit_session_mesg.hpp), [lap](https://github.com/garmin/fit-cpp-sdk/blob/main/src/fit_lap_mesg.hpp), [profile](https://github.com/garmin/fit-cpp-sdk/blob/main/src/fit_profile.hpp) and [protocol](https://developer.garmin.com/fit/protocol/).

A focused offline binary field inventory parsed message definitions, local message types, field occurrences, FIT invalid sentinels and file CRCs for two privately supplied recordings. Both CRCs passed. Neither had native record PCO fields 67/68, native power phase fields 69–72 or event 44 (rider position change). The Garmin sample had session 112–115 and lap 98–101 defined but invalid; the Wahoo sample did not contain these summary fields. Both contained balance field 30 and TE/PS fields 43–46. No named PCO or rider position developer field was found in the inspected descriptors. These results are limited to two recordings and standard fields/identified developer fields; proprietary undocumented messages were not interpreted. No independent FIT SDK decode or app ingestion was executed.

| Metric | Existing implementation | Risk |
| --- | --- | --- |
| PCO | fitParserUtils.ts:89, 698–759; activityProcessor.ts:504–577 | Numeric aliases and sample-hold; timing tied to balance, missing displayed as mean or zero in CyclingDynamicsSection.tsx:440, 528 |
| Position | fitParserUtils.ts:566–592, 678–691, 806 | Initial seated default, event codes 2/3 not correctly treated as transition, unsupported values default seated |
| Position duration | activityProcessor.ts:485–492, 574–577; CyclingDynamicsSection.tsx:545–566 | Sample count treated as seconds; power fallback to zero |
| Position timeline | CyclingDynamicsCharts.tsx:607–615 | Non-standing points can appear seated |

The code does not infer measured PCO or position from core telemetry. Missing values must remain unavailable, not zero or seated. Explicitly recorded 0 MM is valid. For position distinguish seated, standing, transition and unknown; use timestamps and timer state, not row counts. Correct sample hold with metric-specific age and provenance. Verify decoder aliases and exact event payload against real or synthetic fixtures before changing algorithms. Retain TE/PS and balance independently of PCO/position availability.

---

## Delivery implications

Keep current charting stack and local-first persistence; separate page composition and deeper analytical modules. Avoid copying source into unrelated projects. Proposed choices and limitations are in [DESIGN](DESIGN.md); scoped acceptance in [WORK-PACKAGES](WORK-PACKAGES.md).
