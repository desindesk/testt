# CWOS — Current External Blockers & Limitations

1. **Code Signing Certificates (Windows EV / Apple Developer ID):** Required before distributing signed production desktop installers or enabling live signed auto-updates. Current builds are unsigned QA builds.
2. **macOS, iOS & Android Native Runtimes:** Cannot be built or executed on a Windows host; require macOS Xcode and Android SDK CI runners.
3. **External Live Provider Credentials:** Live Auth0 production tenant, Stripe live/sandbox billing keys, live SMB/NAS server share, and live Google Drive / OneDrive / Dropbox OAuth client credentials are not present in this local environment.
4. **Bundled Local SLM Weights & Inference Binary:** Hybrid AI router, 1.5 GB budget validator, and content-element sanitization are implemented and tested; bundling and benchmarking the actual Qwen3.5-0.8B GGUF weights + `llama.cpp` binary requires model artefact download and hardware benchmarking.
5. **Cloud Infrastructure & 100,000-User Load Testing:** Capacity model (`25k DAU / 2.5k concurrent / 250 baseline RPS / 500 2x stress RPS`) is implemented and tested; live Cloud Run / Cloud SQL provisioning and empirical 500 RPS load testing require paid cloud infrastructure authorisation.
