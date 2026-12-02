# Maps, weather and data portability

In VeloAnalytics Modified, VA-UI-002 retires the Intelligence settings tab, AI coaching, voice interaction and Apple Siri integration. Existing provider configuration is retained in the persisted settings contract, but the retired features are not accessible. Do not configure or invoke retired integrations.

## Maps and weather

Open Settings > General > Maps & Weather. The Google Maps and OpenWeatherMap API keys retain their existing stored field names, with the existing Vite environment-variable fallbacks. No new integration or network destination is introduced.

## Maintenance and portability

Settings > Maintenance retains configuration import/export and the raw FIT archive export. Configuration files may include API credentials, including legacy fields. Keep backups private; do not commit them.

The Wellness Data section retains Garmin Sleep and HRV CSV ingestion and provides Sleep, HRV and health CSV exports. Garmin Connect activity and optional wellness synchronisation remain available. Wellness analytical panels, readiness scores and chart image export of retired panels are no longer exposed.

Original historical intelligence documentation is retained in [the pre-decommission revision](https://github.com/damiengreig-home/VeloAnalytics-Modified/blob/8ff2ad9145d7b90362fb30c78f1aca3e59637974/docs/INTELLIGENCE.md). It describes retired functionality, not operating instructions for this Modified Version.
