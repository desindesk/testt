# 25 — AI Model Inventory

| Model | Provider | Mode | Status | Package / Runtime Evidence |
|---|---|---|---|---|
| **Configurable OpenAI Model** (`OPENAI_MODEL`) | OpenAI (`/responses` API) | Cloud | **CONFIGURED ADAPTER** | Implemented in `apps/api/src/modules/search-ai/` (`OpenAiAdapterBoundary`) with `<untrusted_source_evidence>` escaping, empty-evidence abstention, and PostgreSQL `ai_source_consents`. Live API key unverified (`KNOWN-ISSUES.md` L73). |
| **Qwen3.5-0.8B (GGUF)** | Local Compact SLM | Local / Offline | **PROPOSED — NOT INTEGRATED** | Referenced in WP05 directive and package budget validator (`FIXED_DESKTOP_PACKAGE_LIMIT_BYTES = 1.5 GB`), but **zero model weights, zero `llama.cpp` binary, and zero inference benchmarks exist in the repository**. |
| **Multimodal OCR / Whisper / Vision Models** | Local / Cloud | Local / Cloud | **MISSING** | No OCR, speech-to-text, or vision model binaries or adapters exist. |
