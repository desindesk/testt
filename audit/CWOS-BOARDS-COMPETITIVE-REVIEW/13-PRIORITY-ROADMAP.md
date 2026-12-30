# PRIORITY ROADMAP

|Order|Change for approval|Evidence required before moving on|
|---|---|---|
|P0 • save integrity|Fix the in-flight queue race, durable write reporting and cross-field debounce; add per-item revision handling.|The two-edit fixture delivers the final edit. Reload and independent reader agree after delayed, failed and retried writes.|
|P0 • storage identity|Register native picker selections through the authoritative source command. Retain stable inclusion IDs. Define and constrain image preview storage.|A studio can reopen the original after rename and reconnect. Removing its card leaves the original intact. Revocation immediately restricts reads.|
|P1 • daily studio workflows|Approve Option B after P0. Prioritise comparing materials, adding registered references and returning to source.|A designer and a coordinator independently complete journeys A–E; record clicks, elapsed time and recovery outcomes.|
|P1 • accessibility and performance|Profile real image-heavy Boards and keyboard-only selection, zoom, edit and dismissal.|Capture p50/p95 interactive latency, frame intervals, working set and screen-reader results on agreed hardware.|
|P2 • approved creative tools|Trial local palette extraction, nondestructive framing and presentation view. Label rule-based proposals accurately.|Demonstrate repeat use with studio fixtures and privacy-safe previews.|
|Defer|Provider image generation, similarity indexing, background removal and advanced masks.|Require separate scope, asset lifecycle, consent, budget and performance decisions.|

No implementation approval is implied by this report. The P0 findings take precedence over visual changes.

