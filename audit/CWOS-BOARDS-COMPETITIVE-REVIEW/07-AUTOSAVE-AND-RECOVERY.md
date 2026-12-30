# AUTOSAVE AND RECOVERY

**Release blocker. Two edits can produce one accepted write and a “Synced” indicator.** The isolated queue fixture held the first executor promise open, enqueued a different title for the same card, then released the promise. The executor received “First edit” only. Pending count reached zero. [Run result](queue-result.json) · [Reproduction fixture](queue-probe.ts).

|Operation|Actual route|Recovery assessment|
|---|---|---|
|Title, caption, note body and formatting|Studio merges local fields immediately, then debounces each item's last patch for 350 ms|Two different fields edited inside the interval can leave only the later field scheduled. Closing before enqueue risks losing the last edit.|
|Repeated updates|Queue coalesces by item ID, including the head currently being sent|BROKEN in the delayed executor fixture. Acknowledgement removes a newer unsent patch. Nested payload patches also merge shallowly.|
|Move and resize|Incremental queued geometry updates|Batch and single writes take different paths. Server acknowledgement and restart under interruption need testing.|
|Create, duplicate and connectors|Direct API callbacks|Absent from the browser outbox. A pending edit indicator cannot describe these operations.|
|Group, lock and layer|Several handlers call update or batch directly|No common retry or recovery contract.|
|Delete and undo|Queued item deletion, direct connector deletion, memory snapshots and API recreation|Recreation can allocate new IDs. Its catch suppresses failure. Undo snapshots do not survive restart. Connector identity and links need independent checks.|
|Storage full|persist catches write exceptions|The queue can say saved locally with only a memory copy. A process exit would remove it.|
|Offline|App passes isRestricted when offline|Retrying a pending edit is distinct from creating new offline work. Offline pin visibility tests do not prove offline Board editing.|
|Concurrent edits|Service reads current row, merges JSON, then writes by item, organisation and Board ID|Incrementing row_revision does not reject a stale base on this path. Two readers can overwrite independent fields. Task and file progress have separate revision-aware commands.|

**Write volume.** Normal server updates target item rows and Board metadata. The browser serialises the entire pending queue at each persistence step. Image data URLs can make a single item large. Undo stores arrays of item snapshots in memory.

**Acceptance before release.** Keep the in-flight operation immutable. Persist new patches separately, order updates per entity, acknowledge by operation ID and make retries idempotent. Retain changes across navigation and process exit, surface local write failure, validate revisions on the server and provide authorised recovery. Verify two-window edits, denied replay, crash before and after acknowledgement, reconnection and quota exhaustion with an independent reader.

**Browser reproduction.** Fill Note title with Changed title, immediately fill Note body with Changed body, wait 1.1 s and reload. Result: Original / Changed body. [Stored values](reloaded-note.json) · [Actual reopened card](screenshots/defects/rapid-edit-reload.png).

