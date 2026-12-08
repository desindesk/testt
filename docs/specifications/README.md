# Authoritative Specifications Index

The canonical, unmodified authoritative specification files live in `doc/`:

1. **Product Specification (Authority Level 1):**
   - `doc/Creative-Work-OS-Product-Spec-2026-11-17-v5.md` (Revision 5, 17 November 2026)
   - Governs product behaviour, permissions, release scope, lifecycle, and data boundaries.
2. **UX Specification (Authority Level 2):**
   - `doc/Creative-Work-OS-UX-Spec-2026-11-17-v5.md` (Revision 5, 17 November 2026)
   - Governs presentation, interaction patterns, editing/confirmation standards, and platform state communication.
3. **Master Technical / Build Specification (Authority Level 3):**
   - `doc/Creative-Work-OS-Master-Technical-Build-Spec-2026-11-17-Draft-v4-Electron.md` (Draft v4, 17 November 2026)
   - Subordinate to Product and UX specifications. Follows §32 post-v2 decision reconciliation, §§33–39 engineering contracts, and §40 Electron implementation contract (`T-DESK-01` closed: Electron selected).

## Non-Mutation Rule

Do **not** silently modify the files in `doc/`. Any ambiguity, contradiction, or pending reconciliation (such as `PROD-BILL-50`) must be recorded explicitly in [the Decision & Gate Register](../decisions/decision-and-gate-register.md).
