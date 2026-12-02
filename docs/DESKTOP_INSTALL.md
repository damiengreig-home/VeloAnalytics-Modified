# Desktop installation: VeloAnalytics Modified

VeloAnalytics Modified is an independent, non-commercial fork. No fork desktop release has been qualified or published by VA-GOV-001. The original application's [upstream releases](https://github.com/NordicFlyer1/VeloAnalytics/releases) and [upstream installation guide](https://github.com/NordicFlyer1/VeloAnalytics/blob/main/docs/DESKTOP_INSTALL.md) are not modified-fork downloads.

## Build and installation status

The intended desktop targets remain macOS (Apple Silicon and Intel), Windows and Linux. Refer to the [local build guide](LOCAL_BUILD.md) for the modified configuration. The [build workflow](../.github/workflows/release.yml) is intended to produce temporary workflow artefacts only, on explicit manual dispatch from the fork's main branch. An artefact is an unqualified candidate, not a release.

Wait for platform-specific qualification and owner approval before distributing or installing release candidates. Verify source revision, expected product identity, archive integrity and any signing status. Do not bypass operating-system security warnings solely because a binary is source-available. Actual installer filenames and upgrade behaviour must be verified from the resulting platform packages.

## Data compatibility

The fork uses a distinct native application identity (`com.damiengreig.veloanalytics.modified`). Browser and desktop WebView storage are scoped by origin and application identity, so the original installation's activities and settings may not appear automatically. Existing database names, settings keys and export formats are retained, but coexistence and migration remain unqualified.

Before switching, use Settings > Maintenance in the original installation to export the configuration and original FIT archive. Store both securely outside the repository; configuration exports may contain credentials and personal information. Keep the original application and its data intact. Import into the separate modified installation, verify activity counts, equipment and settings, and retain the backups. Do not replace the original application, copy internal storage directories, or delete data as part of this procedure. Native upgrade compatibility is not asserted.

See the [macOS notes](MACOS_INSTALL.md) for platform-specific considerations and the [original licence](../LICENSE) for distribution conditions.
