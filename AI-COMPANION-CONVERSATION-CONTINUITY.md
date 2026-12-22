# AI Companion — Conversation Continuity
- Single authoritative conversation controller in `App.tsx` shared across Home and all non-Home routes: **PASS**.
- Minimize and Close preserve conversation history, active requests, and thread identity without resending queries: **PASS** (verified in `tests/unit/persistent-ai-companion.test.tsx`).
- Reopen from floating pill or compact icon restores previous width (`docked` or `expanded`) and exact same conversation: **PASS**.
