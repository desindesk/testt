# 12 — Navigation & Route Map

Creative Work OS uses **state-based shell navigation** in `apps/web/src/App.tsx` combined with deep-link URL parsing (`packages/domain/src/auth/prehome-routing.ts`).

```mermaid
flowchart TD
    Entry["Pre-Home Entry (Sign In / Sign Up / Verify / Create Org / Invite)"] --> Home["Home Hub (Standalone Landing: Greeting, AI & Search, 5 Shortcuts)"]
    Home --> MyWork["My Work (Sidebar Shell)"]
    Home --> Projects["Global Projects Browser"]
    Home --> Library["Organisation Library"]
    Home --> Chat["Chat Workspace"]
    Home --> Storage["Connections & Storage"]
    MyWork --> MyProjects["My Projects"]
    MyWork --> Boards["Personal Boards & Visual Studio"]
    MyWork --> Tasks["My Tasks"]
    MyWork --> Schedule["Schedule (Calendar + Reminders)"]
    MyWork --> Meetings["Meetings"]
    MyWork --> ChatSidebar["Chat (Sidebar below Meetings)"]
    MyWork --> PinSidebar["Pinned (Conditional Sidebar when >=1 pin)"]
    Projects --> ProjectShell["Full Project Shell"]
    ProjectShell --> Dashboard["Project Dashboard (Prominent Control)"]
    ProjectShell --> WorkSpace["Work Space (Fixed 1st Section)"]
    ProjectShell --> Overview["Overview (About, Notes, Documents)"]
    ProjectShell --> PTasks["Project Tasks"]
    ProjectShell --> PSchedule["Project Schedule"]
    ProjectShell --> PMeetings["Project Meetings"]
    ProjectShell --> PLibrary["Project Library"]
    ProjectShell --> PMore["More: Project Team & Project Contacts"]
    Header["Global Header"] --> People["People & Teams"]
    Header --> Contacts["Organisation Contacts"]
    Header --> OrgSettings["Organisation Settings (Admin/Owner)"]
    Header --> Profile["Profile & Account Menu"]
    Header --> Notifs["Notifications Panel"]
    Header --> Help["Help & Guides"]
    Float["Bottom-Right FloatButton"] --> FloatAI["Floating AI & Search / AI Window"]
```
