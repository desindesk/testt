# Ant Design 6.7.4 Component Coverage Register

| Category | Components | CWOS Usage | Status |
|---|---|---|---|
| Foundation | `ConfigProvider`, `App`, `theme` (`defaultAlgorithm`, `darkAlgorithm`, `getDesignToken`) | Centralised in `DesignSystemProvider.tsx` & `antdTokenBridge.ts` | Used through wrapper |
| General | `Button`, `Typography`, `Icon` (`@ant-design/icons@6.3.4`), `FloatButton` | Shell, Home, Floating AI & Search, all workspaces | Used directly / wrapper |
| Layout | `Layout`, `Flex`, `Grid`, `Space`, `Divider` | Application shell, cards, forms, workspaces | Used directly |
| Navigation | `Menu`, `Dropdown`, `Tabs`, `Segmented`, `Breadcrumb` | Header, Sidebar, Chat 4 categories, Profile/Settings | Used directly |
| Data Entry | `Form`, `Input`, `Select`, `Checkbox`, `Radio`, `Switch`, `DatePicker`, `Upload` | Composer, Task Reassignment, Storage Connection, Filters | Used directly |
| Data Display | `Table`, `Tree`, `Card`, `Descriptions`, `Avatar`, `Badge`, `Tag`, `Tooltip`, `Popover`, `Empty` | Flexible Workspace Table, Connections & Storage, Boards, People | Used directly |
| Feedback | `Alert`, `Modal`, `Drawer`, `Popconfirm`, `Message`, `Notification`, `Progress`, `Spin`, `Skeleton` | Reassignment Modal, Floating Drawer, Inline Stages, Banners | Used directly |
| Not Applicable | `QRCode`, `Carousel`, `Tour`, `Watermark`, `Rate` | No matching CWOS product requirement | Not applicable |
