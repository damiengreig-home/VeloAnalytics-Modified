# Velo Coach and Intelligence configuration

VA-UI-025 restores the existing provider-selection and system-prompt concept without Apple Foundation Models, Apple Intelligence, Siri, voice, readiness or wellness analytics. The desktop browser candidate supports Gemini, OpenAI, Anthropic, Groq, Ollama, LM Studio and oMLX. Provider interoperability and live inference are not yet qualified.

## Configuration

- Open Settings > Intelligence. Choose the provider and model identifier explicitly; inherited model identifiers are not guaranteed to remain available.
- For local inference, use the server's loopback HTTP(S) origin, without an API path, query, user credentials or fragment. Remote and LAN endpoints are not authorised. A local inference server may itself forward requests to a cloud service; review its own settings and policies.
- Enter the provider key for this browser session. Cloud keys are required; local keys are optional. New coach keys are kept only in memory, never embedded through Vite environment variables or included in new configuration exports. Existing legacy credentials remain inert and are not automatically reused; older backups may still contain secrets and must be protected. Map, weather and Garmin configuration retains its existing contract.
- Choose a preset or edit the base prompt. Provider-specific prompts persist; unchanged previous factory prompts migrate to cycling-specific defaults.
- Configuration does not initiate a connection or send a request.

## Using the coach

- Open Velo Coach from the header. Acknowledge the risk of the chosen provider and direct browser authentication for this conversation. The browser must be hosted on loopback; native and hosted-web coaching are not qualified or enabled.
- Choose only the relevant analytical context. No telemetry is attached by default. Context is projected from existing qualified application summaries; activity names, identifiers, raw FIT/CSV telemetry, GPS, wellness and readiness are excluded. Missing or stale derived values are withheld where the application qualification contract provides that distinction. Summary-level coverage limitations are labelled. Cycling dynamics is limited to valid paired balance; PCO and rider-position qualification remains VA-DYN-007.
- Type a question and select Review request. Inspect the exact JSON request and destination, including prior conversation text and the selected context. Authentication headers are not shown. Send reviewed request is the only dispatch action. A local preview is available without a session key; the Send control is disabled until required authentication is configured. Cancelling revokes the prepared request. Missing context is explained without bypassing qualification. Browser origins such as localhost and 127.0.0.1 have separate storage; use the established preview origin.
- Cancel generation or close the drawer to abort locally; cancellation cannot retract information already received or guarantee that a provider stops billing. Failed or cancelled partial responses are not retained. No automatic retry or redirect; bounded request, response and conversation sizes. Context or configuration changes clear conversation history. Responses render as plain text; exporting an insight is explicit.
- Model output is advisory, not a new source of measured or calculated metrics.

## Security and compatibility

Direct browser authentication is limited to the personal loopback preview candidate; it is not production-grade secret protection. Cloud provider policies, CORS, model availability and data retention vary. A local backend or native credential transport is a future separately authorised improvement. No live provider request, private-data disclosure, additional service, native permission expansion or expenditure is authorised by this work package.

Provider protocol references: [Gemini generate content](https://ai.google.dev/api/generate-content), [OpenAI Chat](https://platform.openai.com/docs/api-reference/chat/create), [Anthropic Messages](https://docs.anthropic.com/en/api/messages), [Anthropic streaming](https://docs.anthropic.com/en/api/messages-streaming), [Groq API](https://console.groq.com/docs/api-reference), [LM Studio Chat Completions](https://lmstudio.ai/docs/developer/openai-compat/chat-completions), [Ollama compatibility](https://docs.ollama.com/api/openai-compatibility). oMLX uses the inherited OpenAI-compatible local adapter contract; current server compatibility is not independently verified. These references establish protocol intent, not successful CORS or provider runtime tests.

---

## Retained maps, weather and wellness portability

Settings > General > Maps & Weather retains Google Maps and OpenWeatherMap configuration. The Wellness Data section retains Garmin Sleep and HRV CSV ingestion and Sleep, HRV and health CSV exports. Retired analytical panels and native Apple integration remain inaccessible.

Historical original intelligence documentation is retained in [the pre-decommission revision](https://github.com/damiengreig-home/VeloAnalytics-Modified/blob/8ff2ad9145d7b90362fb30c78f1aca3e59637974/docs/INTELLIGENCE.md); it is not current operating guidance.
