# SECURITY AND PERMISSIONS

The passing visual Boards API suite exercises private Board denial, explicit sharing, inaccessible-source redaction and differentiated record progress. Server code uses resolveBoardAccess and calls openFiles / isClosedFile for file visibility. App.tsx supplies account and organisation to the queue key. These are specific checks with limited coverage.

|Boundary|Finding|Verification still required|
|---|---|---|
|Organisation and Board|Scoped SQL predicates and explicit Board grants|Cross-account browser cache eviction, role changes and offline lease expiry|
|Project reference|Unavailable items are redacted per reader|Exercise revoke while Board stays open and after reconnect|
|File and folder picker|App.tsx returns the selected label as sourcePath. Neither picker supplies sourceIdentityId, but Open and Reveal require it; newly created cards also lack sourceProjectId.|High-confidence wiring defect. Verify native command outcomes with a registered fixture.|
|Local disk, NAS, Drive, OneDrive, Dropbox|Registered record IDs and raw picker cards are different paths|Provider-by-provider rename, move, original open, reveal, loss of authority, disconnect, device switch and offline reopen NOT VERIFIED. No live provider evidence supplied.|
|Remove card|deleteCanvasItem removes a Board DB row|Verify original checksum and path on each isolated provider.|
|Image picker|FileReader.readAsDataURL stores user-selected bytes in payload.src; webApiClient sends payload updates and the service writes JSONB|Define the permitted Board-owned preview boundary. Trace size rejection, persisted bytes, retention and sharing. Distinguish embedded images from source references.|
|External links, rich text, attachments|Browser media and rendered fields exist|Scheme allow-list, desktop consent, payload sizing and safe presentation require separate checks.|
|Collaboration|Comments, shares and revision-aware file/Task updates have API evidence|No proof of lossless simultaneous editing of the canvas. See report 07.|
|AI|Observed panel generates locally|Any provider must read authorised records server-side, enforce consent and meter usage.|

Use Product §5.2 and its 24 December sharing amendment, UX §20A, Technical §§22.1, 33.4 and 40, and the owner’s 27 December folder restrictions as the acceptance baseline.

