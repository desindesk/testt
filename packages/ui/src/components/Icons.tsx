/**
 * Centralized UI iconography backed by @ant-design/icons v6.3.4.
 * Unifies the Light Spectrum — Equilibrium Enhanced v1.0 icon exports with
 * existing Creative Work OS shell destination & quick-access icons.
 */
import {
  AppstoreOutlined,
  ArrowLeftOutlined,
  BellOutlined,
  BookOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  CloseOutlined,
  ContactsOutlined,
  DashboardOutlined,
  DeleteOutlined,
  DesktopOutlined,
  DownOutlined,
  EditOutlined,
  EllipsisOutlined,
  ExportOutlined,
  FileFilled,
  FileOutlined,
  FileTextFilled,
  FileTextOutlined,
  FolderFilled as AntFolderFilled,
  FolderOutlined,
  HolderOutlined,
  HomeFilled as AntHomeFilled,
  HomeOutlined,
  LayoutOutlined,
  MessageOutlined,
  MoonOutlined,
  PaperClipOutlined,
  SmileOutlined,
  LogoutOutlined,
  QuestionCircleOutlined,
  MoreOutlined,
  PlusOutlined,
  ProjectOutlined,
  PushpinFilled,
  PushpinOutlined,
  RightOutlined,
  SearchOutlined,
  SendOutlined,
  SettingFilled,
  SettingOutlined,
  SunOutlined,
  TeamOutlined,
  UpOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { CSSProperties, ComponentType, FC, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function wrap<T extends { style?: CSSProperties; className?: string }>(
  Icon: ComponentType<T>,
  defaultSize: number,
) {
  return ({ size = defaultSize, style, className }: P) => (
    <Icon
      {...({
        'aria-hidden': true,
        className,
        style: { fontSize: size, ...(style as CSSProperties) },
      } as unknown as T)}
    />
  );
}

/* ── Official Equilibrium Enhanced v1.0 centralized icon exports ── */
export const ChevronDown = wrap(DownOutlined, 14);
export const ChevronRight = wrap(RightOutlined, 14);
export const ChevronUp = wrap(UpOutlined, 14);
export const More = wrap(EllipsisOutlined, 18);
export const Bell = wrap(BellOutlined, 18);
export const FolderIcon = wrap(FolderOutlined, 18);
export const BoardsIcon = wrap(AppstoreOutlined, 18);
export const TasksIcon = wrap(CheckSquareOutlined, 18);
export const ScheduleIcon = wrap(CalendarOutlined, 18);
export const MeetingsIcon = wrap(TeamOutlined, 18);
export const PinIcon = wrap(PushpinOutlined, 18);
export const PinnedIcon = wrap(PushpinFilled, 18);
export const DeleteIcon = wrap(DeleteOutlined, 18);
export const SearchIcon = wrap(SearchOutlined, 18);
export const SendIcon = wrap(SendOutlined, 18);
export const PanelIcon = wrap(LayoutOutlined, 18);
export const PlusIcon = wrap(PlusOutlined, 18);
export const CloseIcon = wrap(CloseOutlined, 18);
export const DashboardIcon = wrap(DashboardOutlined, 18);
export const ArrowLeft = wrap(ArrowLeftOutlined, 18);
export const MoreVertical = wrap(MoreOutlined, 18);
export const ExternalSquare = wrap(ExportOutlined, 16);
export const ProfileIcon = wrap(UserOutlined, 15);
export const HelpIcon = wrap(QuestionCircleOutlined, 15);
export const SignOutIcon = wrap(LogoutOutlined, 15);
export const ProfileSettingsIcon = wrap(SettingOutlined, 15);
export const SunIcon = wrap(SunOutlined, 15);
export const MoonIcon = wrap(MoonOutlined, 15);
export const MonitorIcon = wrap(DesktopOutlined, 15);
export const EditIcon = wrap(EditOutlined, 14);
export const DragHandleIcon = wrap(HolderOutlined, 14);
export const AttachIcon = wrap(PaperClipOutlined, 18);
export const EmojiIcon = wrap(SmileOutlined, 18);
export const ChatIcon = wrap(MessageOutlined, 18);

/* ── Product AI brand mark (custom SVG retained) ── */
export const Sparkle = ({ size = 20, ...rest }: P) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    stroke="none"
    aria-hidden="true"
    focusable={false}
    {...rest}
  >
    <path d="M12 2.5c.5 4.8 2.7 7 7.5 7.5-4.8.5-7 2.7-7.5 7.5-.5-4.8-2.7-7-7.5-7.5 4.8-.5 7-2.7 7.5-7.5Z" />
    <path d="M19 15.5c.2 2 1 2.8 3 3-2 .2-2.8 1-3 3-.2-2-1-2.8-3-3 2-.2 2.8-1 3-3Z" />
  </svg>
);

/* ── Home destination and conversation icons (filled, used on pastel tiles) ── */
export const HomeFilled = wrap(AntHomeFilled, 24);
export const FolderFilled = wrap(AntFolderFilled, 24);
export const DocFilled = wrap(FileTextFilled, 24);
export const PeopleFilled = wrap(TeamOutlined, 24);
export const PersonFilled = wrap(UserOutlined, 24);
export const GearFilled = wrap(SettingFilled, 24);
export const NoteFilled = wrap(FileFilled, 24);

/* ── Formal Luminous outlined destination icons ── */
export const HomeOutlinedIcon = wrap(HomeOutlined, 22);
export const FileTextOutlinedIcon = wrap(FileTextOutlined, 22);
export const ContactsOutlinedIcon = wrap(ContactsOutlined, 22);
export const SettingOutlinedIcon = wrap(SettingOutlined, 22);

/* ── Approved Northlight Studio static geometric brand mark (reference/dev only) ── */
export const NorthlightLogoMark = ({ size = 52, ...rest }: P) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    aria-hidden="true"
    focusable={false}
    {...rest}
  >
    <rect width="48" height="48" rx="11" fill="var(--cw-brand-mark-bg, #182137)" />
    <polygon points="11.5,22.5 23.2,15.5 23.2,25.5 11.5,32.5" fill="var(--cw-brand-mark-fg, #FFFFFF)" />
    <polygon points="24.8,22.5 36.5,15.5 36.5,25.5 24.8,32.5" fill="var(--cw-brand-mark-fg, #FFFFFF)" />
  </svg>
);

/* ── Legacy-compatible CWOS shell icon wrappers (backed by @ant-design/icons) ── */
export interface IconProps {
  size?: number;
}

export const BellIcon: FC<IconProps> = ({ size = 18 }) => (
  <BellOutlined style={{ fontSize: size }} aria-hidden="true" />
);

export const ChevronIcon: FC<{ expanded?: boolean; size?: number }> = ({ expanded = false, size = 14 }) => (
  <RightOutlined
    aria-hidden="true"
    style={{
      fontSize: size,
      transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
      transition: 'transform 120ms ease',
    }}
  />
);

export const DestinationIcon: FC<{
  kind:
    | 'my_work'
    | 'projects'
    | 'library'
    | 'people'
    | 'contacts'
    | 'org_settings'
    | 'my_projects'
    | 'boards'
    | 'tasks'
    | 'schedule'
    | 'meetings'
    | 'chat'
    | 'pinned';
  size?: number;
}> = ({ kind, size = 22 }) => {
  const style: CSSProperties = { fontSize: size };
  switch (kind) {
    case 'my_work':
      return <HomeOutlined style={style} aria-hidden="true" />;
    case 'my_projects':
    case 'projects':
      return <FolderOutlined style={style} aria-hidden="true" />;
    case 'library':
      return <FileTextOutlined style={style} aria-hidden="true" />;
    case 'people':
      return <TeamOutlined style={style} aria-hidden="true" />;
    case 'contacts':
      return <ContactsOutlined style={style} aria-hidden="true" />;
    case 'org_settings':
      return <SettingOutlined style={style} aria-hidden="true" />;
    case 'boards':
      return <AppstoreOutlined style={style} aria-hidden="true" />;
    case 'tasks':
      return <CheckSquareOutlined style={style} aria-hidden="true" />;
    case 'schedule':
      return <CalendarOutlined style={style} aria-hidden="true" />;
    case 'meetings':
      return <TeamOutlined style={style} aria-hidden="true" />;
    case 'chat':
      return <MessageOutlined style={style} aria-hidden="true" />;
    case 'pinned':
      return <PushpinOutlined style={style} aria-hidden="true" />;
  }
};

export const QuickAccessObjectIcon: FC<{
  targetKind: string;
  isFolder?: boolean;
  size?: number;
}> = ({ targetKind, isFolder, size = 14 }) => {
  const style: CSSProperties = { fontSize: size, flexShrink: 0, color: 'var(--cw-text-secondary)' };
  if (targetKind === 'project') {
    return <ProjectOutlined style={style} aria-hidden="true" />;
  }
  if (targetKind === 'work_space_folder' || isFolder) {
    return <FolderOutlined style={style} aria-hidden="true" />;
  }
  if (targetKind === 'project_document') {
    return <FileTextOutlined style={style} aria-hidden="true" />;
  }
  if (targetKind === 'project_library_item' || targetKind === 'organisation_library_item') {
    return <BookOutlined style={style} aria-hidden="true" />;
  }
  return <FileOutlined style={style} aria-hidden="true" />;
};
