# 08 — Autosave & Recovery

`BoardAutosaveQueue` persists pending incremental operations to scoped storage (`preferenceScopeKey` + `boardId`), coalesces rapid edits, never claims `Synced` before HTTP 2xx, displays `Saving…` / `Saved locally` / `Synced` / `Offline — Saved locally` / `Sync failed — Retry`, registers `beforeunload` dirty guard, and auto-flushes on reconnect/restart. Verified by unit tests (PASS).
