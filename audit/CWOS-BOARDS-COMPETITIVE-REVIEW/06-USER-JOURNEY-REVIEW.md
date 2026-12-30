# USER JOURNEY REVIEW

|Studio journey|Observed evidence and stopping point|Suggested improvement|
|---|---|---|
|A • Architectural concept|Browser scenario opens a seeded Board, adds notes and an image card, selects, sets aside and restores a note. Board sharing is separately covered by API. Actual site photography, PDF and recipient reopen were not exercised together.|Start with authorised Project references; retain an explicit source link on each drawing.|
|B • Interior material|Swatch, image and link rendered. Native picker-to-open callbacks lack a source ID. Fixed palette proposals do not extract actual finishes.|A material group should combine an approved preview, named swatch, vendor URL and open-original action.|
|C • Creative research|Library picker, web links, nested Boards and in-Board search exist. Similar-image discovery has no demonstrated route.|Add an attributed URL in one step, then use existing grouping and search.|
|D • Project coordination|Real browser test changes file Progress and Task Status and exercises Undo and conflict handling. Meeting and Note navigation have source-specific callbacks. Full multi-member journey remains unmeasured.|Keep record permission and revision checks visible in the outcome of each action.|
|E • Daily use|Browser reload and delayed-executor checks target recent note edits. Packaged restart and unexpected process termination require follow-up.|Persist the latest typed fields before reporting a local save. Reopen at the previous viewport.|

For A–E full journey completion times and click counts are **unmeasured**. Setup by API, automated clicks and test wall time do not represent a designer's task time. In the desktop scenario, creating a toolbar note takes one toolbar click; setting it aside from an unselected state takes selection, More and Set aside. For acceptance, start the timer at the Boards list and stop after the recipient or reopened client confirms the intended result.

