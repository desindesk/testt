# 26 — AI Credit Specification & Audit

- **Authoritative Requirement (`CHG-05`, Master Directive §§40–44):** Core subscription + per-user AI credit allocation + optional top-ups, versioned pricing policy, central immutable integer ledger, atomic reservation/deduction/refund, and signed device-specific offline allowances.
- **Actual Implementation:**
  - Pure TypeScript domain logic for integer credit accounting and signed device-specific offline allowance validation (including clock-tamper rejection) exists in `packages/domain/src/billing/` and is unit-tested in `tests/unit/wp05-to-wp10-platform-engines.test.tsx`.
  - **CRITICAL GAP (`GAP-005`):** There are **zero** PostgreSQL AI credit ledger tables in `database/migrations/`, **zero** credit reservation/settlement hooks in `apps/api/src/modules/search-ai/`, and **zero** credit balance UI in Organisation Settings or AI Window. All AI calls are currently **unmetered**.
