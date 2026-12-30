# Card and element audit

The screenshots below are actual Chromium renders of isolated API-created fixtures. Blank media controls show the creation state. They do not prove playback or native retrieval. General interaction contract: select a card on its surface, edit its own fields, drag the outer card, use its resize handle and contextual toolbar. Delete affects the placement. Owner/edit may change the canvas while restricted/offline mode disables editing. Server record rights are separate. For each type, save, sync, delete and undo inherit the command-specific limits in report 07; individual restart, resize and Undo checks are NOT VERIFIED unless stated.

### Note

Title and multiline body. Bold and italic apply at card level. Rapid cross-field edit failed reload. [Actual fixture](screenshots/current/note.png)

### Sticky Note

Tinted note with editable text. Check readable contrast for chosen colours. [Actual fixture](screenshots/current/sticky_note.png)

### Text

Heading starts bold at 22px. Text and heading share one model. [Actual fixture](screenshots/current/text.png)

### Todo List

Rows have completion state; conversion to a real Task requires separate authority. [Actual fixture](screenshots/current/todo_list.png)

### Column

Section title, collapse and child order. Test moving children across collapsed sections. [Actual fixture](screenshots/current/column.png)

### Nested Board

Child Board card; parent cycle guard is API tested. [Actual fixture](screenshots/current/nested_board.png)

### Board Shortcut

Points to another Board. Test access after sharing changes. [Actual fixture](screenshots/current/board_shortcut.png)

### Image

Local picker, caption and stroke annotation. Data URL enters payload; require an approved preview strategy. [Actual fixture](screenshots/current/image.png)

### File Ref

Desktop chooser card. New picker result lacks the ID for Open original. [Actual fixture](screenshots/current/file_ref.png)

### Folder Ref

Desktop folder card. Verify reveal after reconnect and rename. [Actual fixture](screenshots/current/folder_ref.png)

### Link

Editable URL and title. Keep attribution visible and test external consent. [Actual fixture](screenshots/current/link.png)

### Swatch

Named colour and description. Each is an individual sample. [Actual fixture](screenshots/current/swatch.png)

### Table

Editable headings, rows and formula-style values. Keep project accounting outside Boards. [Actual fixture](screenshots/current/table.png)

### Drawing

Stroke sketch. Test undo and touch drawing separately from pan. [Actual fixture](screenshots/current/drawing.png)

### Shape

Label and shape appearance. Use for spatial explanation. [Actual fixture](screenshots/current/shape.png)

### Document

Long text with an expanded editor. Same cross-field debounce risk as note. [Actual fixture](screenshots/current/document.png)

### Video

URL and browser player for supported media. Playback was not tested. [Actual fixture](screenshots/current/video.png)

### Audio

URL and browser audio controls. Playback was not tested. [Actual fixture](screenshots/current/audio.png)

### Map

Site label and location fields. Mapping accuracy unverified. [Actual fixture](screenshots/current/map.png)

### Divider

Label and orientation; separate from connectors. [Actual fixture](screenshots/current/divider.png)

### Comment Pin

Spatial comment text. Check distinction from Board comment thread. [Actual fixture](screenshots/current/comment_pin.png)

### Other requested elements

Tasks, Projects, Library items, Notes, Meetings and registered files appear through cwos_record and the record picker. The desktop browser scenario shows the file and Task cards together [on the Board](screenshots/current/V2-board.png). PDF is a file reference; no dedicated PDF annotation tool was established. Groups use groupId. Arrows are separate connector rows. Palettes can be composed from swatches. Rich text is limited to card-wide presentation in the note editor. Generated proposals become ordinary cards after approval. See report 03 for creative comparisons and report 10 for the proposal mechanism.