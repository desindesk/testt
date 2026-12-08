# File Connection Engine Foundation (`FILE-NAS-01`)

Implements Product §§10–15, UX §§29–34, and Technical §§7, 24, 37, 40.

## Three-Layer Separation

1. **Verified Physical Source Identity (`physical_source_identities`)**:
   - Captures OS/provider stable IDs (`dev` + `ino` / provider file ID, size, birthtime/mtime, bounded header fingerprint).
   - Path, filename, or timestamp alone is **never** proof of identity on rename/move. Ambiguous identity triggers **Locate File** instead of silent filename guessing.
2. **Independent Section Inclusion (`source_inclusions`)**:
   - Connects real folder roots or individual files independently per section (`Work Space`, `Project Documents`, `Organisation Library`, `Project Library`, `Note Attachment`, `Meeting Attachment`).
   - Overlapping roots inside the same section deduplicate visually without deleting underlying inclusion records.
3. **Section-Specific Context Metadata (`section_file_contexts`)**:
   - Stores Work Space metadata (`description`, `stage`, `progress`, `reference_number`, `hide_state`) or Library descriptions separately per section. Project Documents remains strictly filename-only.

## NAS Multi-Device Rules (`FILE-NAS-01`)

- Shared registered NAS sources link to **device-scoped path mappings** (`device_source_mappings`), never relaying NAS credentials or SMB session tokens between users.
- Physical operations follow `proposed -> precondition_checked -> approved -> executing -> verifying -> confirmed | partial_requires_review | failed_precondition`.
- Cross-root/provider moves enforce `copy -> verify SHA-256/size/identity -> separately authorised delete` with collision strategies (`keep_both` default, `skip`, `replace`). Uncertain outcomes halt without blind destructive retry.
