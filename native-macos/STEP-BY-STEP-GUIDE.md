# Native Apple integration retirement

VA-UI-002 retires the Apple Siri, App Intents, Shortcuts and voice-coaching integration in VeloAnalytics Modified. Do not install or register the historical intents or configure shortcuts. The web app no longer publishes a snapshot, the native snapshot writer is disabled, and the Swift source no longer registers or reads intents. Existing cached files are not deleted.

For retained desktop build instructions, see [Local Build](../docs/LOCAL_BUILD.md). Native compilation, installers, previously installed binaries and externally created shortcuts are not qualified by this change. A previously installed binary or an independent shortcut may still access a legacy file; remove or disable such external shortcuts separately if applicable.

The [historical guide](https://github.com/damiengreig-home/VeloAnalytics-Modified/blob/8ff2ad9145d7b90362fb30c78f1aca3e59637974/native-macos/STEP-BY-STEP-GUIDE.md) is preserved in Git history for provenance, not current instructions.
