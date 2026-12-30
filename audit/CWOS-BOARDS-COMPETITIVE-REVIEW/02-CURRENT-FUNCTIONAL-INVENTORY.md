# Current functional inventory

The live pages are /my-work/boards and /my-work/boards/:boardId. App.tsx mounts VisualBoardStudio with the active workspace, org membership, API callbacks and native bridge. The older section/placement contract coexists with the visual canvas. A source entry below means NOT VERIFIED individually unless the associated scenario is marked WORKING.

## Creation tools

| Kind | Display name | Ant icon |
|---|---|---|
| note | Note | FormOutlined |
| sticky_note | Coloured note | SnippetsOutlined |
| text | Text | FontSizeOutlined |
| todo_list | Checklist | CheckSquareOutlined |
| column | Section | InsertRowRightOutlined |
| nested_board | Board inside | AppstoreOutlined |
| connector | Arrow | RiseOutlined |
| image | Image | PictureOutlined |
| file_ref | File | FileOutlined |
| folder_ref | Folder | FolderOutlined |
| link | Web link | LinkOutlined |
| swatch | Colour | BgColorsOutlined |
| table | Table | TableOutlined |
| drawing | Sketch | HighlightOutlined |
| shape | Shape | BorderOutlined |
| document | Long text | FileTextOutlined |
| video | Video | VideoCameraOutlined |
| audio | Audio | SoundOutlined |
| map | Place | EnvironmentOutlined |
| divider | Divider | MinusOutlined |
| comment_pin | Comment | CommentOutlined |

## Board component and control register


### AddToBoardDialog.tsx

Add to Board, Board, Choose a Board

### BoardAiAssistPanel.tsx

Board AI Assist, Close AI Assist

### boardAutosave.ts

Internal component or logic; no static control labels.

### BoardPicture.tsx

Internal component or logic; no static control labels.

### BoardsWorkspace.tsx

Board name, Untitled Board, Board description, Optional description…, Add an optional description…, This Board is empty, New section name, Section name, Rename section, ADD ITEMS, Search Creative Work OS, Search Creative Work OS..., Boards overflow actions, No recently deleted Boards, No private Boards yet, Rename board

### freePlace.ts

Internal component or logic; no static control labels.

### RecordPicker.tsx

Add records, Kind of record

### VisualBoardCardRenderer.tsx

Sticky note text, Write a sticky note…, Text label, Type heading or label…, The same Note is on several Boards, To-do list title, Convert checklist item to a Creative Work OS Task, + Add checklist item…, Pick swatch colour, Colour name, Material / finish note…, Add caption…, Website title…, https://example.com, Site address or parcel…, Shape label, Add file note / caption…, Divider, Divider label, Leave visual feedback…

### VisualBoardsHome.tsx

Boards, Boards found, No Boards yet, New Board, Board name, Description, Start from a template, Trash

### VisualBoardStudio.tsx

Locked, Click then click another card to connect with an arrow, Connect arrow from this card, Drag to resize, Back to Boards, Board name, Find on this Board, Undo (Ctrl+Z), Undo, Redo (Ctrl+Y), Redo, Board AI Assist (preview before adding), Board creation tools, Chosen on the Board, Words on the arrow, Bold, Italic, Zoom, Zoom out, Reset zoom to 100%, Back to 100%, Zoom in, Show everything, Fit selected content, Set aside, Close, A thought or a link, Comments, Share Board, Save a copy or print, Save Board as Template, Template name, Category (e.g. Architecture, Interiors), Move to another Board

## HTTP routes

| Method | Route |
|---|---|
| Get | v1/boards |
| Get | v1/boards/trash |
| Get | v1/boards/picker-browse |
| Post | v1/boards/reorder |
| Post | v1/boards/:boardId/sections/reorder |
| Post | v1/boards/:boardId/restore-section |
| Post | v1/boards |
| Get | v1/boards/:boardId |
| Patch | v1/boards/:boardId |
| Post | v1/boards/:boardId/duplicate |
| Delete | v1/boards/:boardId |
| Post | v1/boards/:boardId/restore |
| Post | v1/boards/:boardId/sections |
| Patch | v1/boards/:boardId/sections/:sectionId |
| Delete | v1/boards/:boardId/sections/:sectionId |
| Post | v1/boards/:boardId/placements |
| Patch | v1/boards/:boardId/placements/:placementId/move |
| Patch | v1/boards/:boardId/placements/:placementId/progress |
| Delete | v1/boards/:boardId/placements/:placementId |

| Method | Route |
|---|---|
| Get | v1/pins |
| Post | v1/pins |
| Post | v1/pins/reorder |
| Delete | v1/pins/by-target/:targetKind/:targetId |
| Delete | v1/pins/:pinId |

| Method | Route |
|---|---|
| Get | v1/visual-boards |
| Get | v1/visual-boards/templates |
| Post | v1/visual-boards/templates/instantiate |
| Get | v1/visual-boards/search |
| Get | v1/visual-boards/:boardId/workspace |
| Patch | v1/visual-boards/:boardId/meta |
| Post | v1/visual-boards/:boardId/items |
| Post | v1/visual-boards/:boardId/items/batch |
| Post | v1/visual-boards/:boardId/items/move-to-board |
| Patch | v1/visual-boards/:boardId/items/:itemId |
| Delete | v1/visual-boards/:boardId/items/:itemId |
| Post | v1/visual-boards/:boardId/connectors |
| Patch | v1/visual-boards/:boardId/connectors/:connectorId |
| Delete | v1/visual-boards/:boardId/connectors/:connectorId |
| Post | v1/visual-boards/:boardId/shares |
| Delete | v1/visual-boards/:boardId/shares/:accountId |
| Post | v1/visual-boards/:boardId/comments |
| Post | v1/visual-boards/:boardId/comments/:commentId/reactions |
| Post | v1/visual-boards/:boardId/save-template |


## Persisted models

0017_phase16_boards_sections_and_pins.sql — board_sections

0020_milanote_visual_boards.sql — board_canvas_items, board_connectors, board_shares, board_comments, board_templates

0024_terms_onboarding_ai_usage.sql — terms_acceptances, ai_usage_events

0039_board_divider_kind.sql — 

Canvas items hold coordinates, bounds, stacking order, group/column identity, source references, payload and revision. Connectors have endpoint identity and style. Scope, local queue, server writes, revision behavior and access levels are detailed in reports 07 and 11. Current UI tests cover the list, opening, placement, contextual actions and pins. Other entries are a source inventory, not individual behavioral passes.