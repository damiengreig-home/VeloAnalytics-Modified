# macOS installation and security: VeloAnalytics Modified

The intended bundle is `VeloAnalytics Modified.app`, with identifier `com.damiengreig.veloanalytics.modified`. The original application is a separate product. No modified macOS installer has been qualified or released by VA-GOV-001.

## Installation and security

Build from the fork using the [local build guide](LOCAL_BUILD.md). Do not overwrite `VeloAnalytics.app` in Applications. Actual signing, Gatekeeper behaviour and installation coexistence have not been verified. If macOS reports an untrusted or damaged application, stop and confirm the source, integrity and signing status; a security warning is not proof that the binary is safe or undamaged.

The original [upstream macOS guide](https://github.com/NordicFlyer1/VeloAnalytics/blob/main/docs/MACOS_INSTALL.md) applies to upstream packages, not the fork.

## Data compatibility

The fork uses a distinct native application identity (`com.damiengreig.veloanalytics.modified`). Browser and desktop WebView storage are scoped by origin and application identity, so the original installation's activities and settings may not appear automatically. Existing database names, settings keys and export formats are retained, but coexistence and migration remain unqualified.

Before switching, use Settings > Maintenance in the original installation to export the configuration and original FIT archive. Store both securely outside the repository; configuration exports may contain credentials and personal information. Keep the original application and its data intact. Import into the separate modified installation, verify activity counts, equipment and settings, and retain the backups. Do not replace the original application, copy internal storage directories, or delete data as part of this procedure. Native upgrade compatibility is not asserted.

## Native integration

Apple Siri, App Intents and voice/AI invocation are retired in VA-UI-002. The historical fork-specific cache is not deleted. Existing installed binaries and externally configured shortcuts are not changed by source edits; disable legacy shortcuts independently if applicable. Native builds remain unqualified. See the [native integration retirement note](../native-macos/STEP-BY-STEP-GUIDE.md).
