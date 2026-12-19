# Cycling dynamics source evidence

Point-in-time evidence (retrieved 2026-12-02, baseline `65ab01d53191b53ed8537bb24223b80874041697`) for PCO, rider position and power phase. Governs VA-DYN-007. Retrieve vendor sources again before relying on firmware or compatibility statements.

## Vendor sources

- [Favero FAQ U030, G020, G021](https://cycling.favero.com/faq/): original Assioma DUO supplies rider position and power phase through ANT+ with compatible receivers; PCO is listed for Assioma PRO, not original DUO. Garmin Edge 520 Plus is listed; Edge 520 and Wahoo ROAM 3 are not. Documented compatibility, not a universal claim.
- [Favero measurement overview](https://cycling.favero.com/blog/assioma-all-data/): PCO is exclusive to the PRO line.
- [Wahoo activity history](https://support.wahoofitness.com/hc/en-us/articles/14468333487506-Activity-History-Wahoo-app): additional pedal dynamics depend on sensor and application data types.
- Garmin FIT SDK: [record](https://github.com/garmin/fit-cpp-sdk/blob/main/src/fit_record_mesg.hpp), [session](https://github.com/garmin/fit-cpp-sdk/blob/main/src/fit_session_mesg.hpp), [lap](https://github.com/garmin/fit-cpp-sdk/blob/main/src/fit_lap_mesg.hpp), [profile](https://github.com/garmin/fit-cpp-sdk/blob/main/src/fit_profile.hpp), [protocol](https://developer.garmin.com/fit/protocol/).

## Offline field inventory (two private recordings)

Both file CRCs passed. Neither contained native record PCO fields 67/68, power phase fields 69–72 or event 44 (rider position change). The Garmin sample defined session 112–115 and lap 98–101 but they were invalid; the Wahoo sample had no such summary fields. Both contained balance field 30 and TE/PS fields 43–46. No named PCO or rider-position developer field was found. Limited to two recordings and standard or identified developer fields; proprietary messages were not interpreted; no independent FIT SDK decode was run.

## Implementation risks to resolve in VA-DYN-007

| Metric | Source location | Risk |
| --- | --- | --- |
| PCO | `fitParserUtils.ts:89, 698–759`; `activityProcessor.ts:504–577` | Numeric aliases and sample-hold; timing tied to balance; missing shown as mean or zero in `CyclingDynamicsSection.tsx:440, 528` |
| Position | `fitParserUtils.ts:566–592, 678–691, 806` | Initial seated default; event codes 2 and 3 not treated as transition; unsupported values default seated |
| Position duration | `activityProcessor.ts:485–492, 574–577`; `CyclingDynamicsSection.tsx:545–566` | Sample count treated as seconds; power fallback to zero |
| Position timeline | `CyclingDynamicsCharts.tsx:607–615` | Non-standing points can appear seated |

Line numbers are from the baseline revision and may have drifted. Missing values stay unavailable, never zero or seated; an explicitly recorded `0 MM` is valid. Time-weight position by timestamps and timer state, not row counts. Verify decoder aliases and event payloads against fixtures before changing algorithms. Retain TE, PS and balance independently of PCO and position availability.

## VA-DYN-007 synthetic decoder verification

- Garmin FIT C++ profile 21.223.0 and the FIT protocol define native record PCO fields 67 and 68 as signed millimetres with invalid sentinel 127. The installed `fit-file-parser` 2.3.3 returned `left_pco: 0` and `right_pco: -8` from native synthetic bytes and omitted the sentinel.
- The same fixture returned event 44 as `rider_position_change` with numeric payloads 2, 3, 1 and 9. The application handles 2 and 3 as transitions and treats 9 as unknown. Timer start and stop-all decoded as `start` and `stop_all`.
- A developer field can overwrite a native name in the pinned decoder. A matching field description therefore withholds the affected native claim for that file. Synthetic checks establish decoder and application behaviour within the tested encodings.
