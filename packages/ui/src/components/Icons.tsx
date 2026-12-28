/**
 * Every application icon, from the official @ant-design/icons 6.3.4 set only. No custom SVG icons.
 */
import {
  AppleFilled,
  ApartmentOutlined,
  AppstoreOutlined,
  FolderAddOutlined,
  FolderOpenOutlined,
  HistoryOutlined,
  InboxOutlined,
  SortAscendingOutlined,
  SortDescendingOutlined,
  SubnodeOutlined,
  UsbOutlined,
  LockOutlined,
  UsergroupAddOutlined,
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  ColumnHeightOutlined,
  VerticalAlignMiddleOutlined,
  OrderedListOutlined,
  UnorderedListOutlined,
  FilePdfOutlined,
  FileImageOutlined,
  FileExcelOutlined,
  FileWordOutlined,
  FilePptOutlined,
  BellOutlined,
  BookOutlined,
  CheckOutlined,
  CopyOutlined,
  FilterOutlined,
  LeftOutlined,
  MailOutlined,
  BankOutlined,
  CreditCardOutlined,
  MacCommandOutlined,
  DoubleRightOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PhoneOutlined,
  RetweetOutlined,
  RollbackOutlined,
  WarningOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  CloseOutlined,
  CloudOutlined,
  ClusterOutlined,
  ContactsOutlined,
  DashboardOutlined,
  DeleteOutlined,
  DesktopOutlined,
  DownOutlined,
  DropboxOutlined,
  EditOutlined,
  EllipsisOutlined,
  ExportOutlined,
  FileFilled,
  FileOutlined,
  PictureOutlined,
  FileTextFilled,
  FileTextOutlined,
  FolderFilled as AntFolderFilled,
  FolderOutlined,
  GoogleOutlined,
  HddOutlined,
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
  LaptopOutlined,
  RobotOutlined,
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
  BorderOutlined, DisconnectOutlined, MinusOutlined, SafetyCertificateOutlined, StopOutlined, SwitcherOutlined, EyeInvisibleOutlined, EyeOutlined, InfoCircleOutlined, LinkOutlined, ScissorOutlined, ReloadOutlined, TagOutlined,
  WindowsOutlined
} from '@ant-design/icons';
import type { CSSProperties, ComponentType, FC, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function wrap<T extends { style?: CSSProperties; className?: string }>(
  Icon: ComponentType<T>,
  defaultSize: number,
) {
  return ({ size = defaultSize, style, className, 'aria-label': label }: P) => (
    <Icon
      {...({
        // An icon beside its own words is decoration. One that stands alone carries a name.
        ...(label ? { 'aria-label': label, role: 'img' } : { 'aria-hidden': true }),
        className,
        style: { fontSize: size, ...(style as CSSProperties) },
      } as unknown as T)}
    />
  );
}

/* ── Shared icon exports ── */
export const ChevronDown = wrap(DownOutlined, 14);
export const ChevronRight = wrap(RightOutlined, 14);
export const ChevronUp = wrap(UpOutlined, 14);
export const ChevronLeft = wrap(LeftOutlined, 14);
export const RepeatIcon = wrap(RetweetOutlined, 12);
export const WarningIcon = wrap(WarningOutlined, 12);
export const MenuFoldIcon = wrap(MenuFoldOutlined, 16);
export const MenuUnfoldIcon = wrap(MenuUnfoldOutlined, 16);
export const HidePanelIcon = wrap(DoubleRightOutlined, 14);
export const CheckIcon = wrap(CheckOutlined, 14);
export const FilterIcon = wrap(FilterOutlined, 14);
export const PhoneIcon = wrap(PhoneOutlined, 14);
export const MailIcon = wrap(MailOutlined, 14);
export const CopyIcon = wrap(CopyOutlined, 14);
export const More = wrap(EllipsisOutlined, 18);
export const Bell = wrap(BellOutlined, 18);
export const BulletListIcon = wrap(UnorderedListOutlined, 16);
export const NumberListIcon = wrap(OrderedListOutlined, 16);
export const FolderIcon = wrap(FolderOutlined, 18);
export const FileIcon = wrap(FileOutlined, 18);
export const PictureIcon = wrap(PictureOutlined, 18);
export const BoardsIcon = wrap(AppstoreOutlined, 18);
export const TasksIcon = wrap(CheckSquareOutlined, 18);
export const ScheduleIcon = wrap(CalendarOutlined, 18);
export const LockIcon = wrap(LockOutlined, 12);
export const GroupIcon = wrap(UsergroupAddOutlined, 18);
export const MeetingsIcon = wrap(TeamOutlined, 18);
export const PinIcon = wrap(PushpinOutlined, 18);
export const PinnedIcon = wrap(PushpinFilled, 18);
export const DeleteIcon = wrap(DeleteOutlined, 18);
export const SearchIcon = wrap(SearchOutlined, 18);
export const ReplyIcon = wrap(RollbackOutlined, 18);
export const SendIcon = wrap(SendOutlined, 18);
export const PanelIcon = wrap(LayoutOutlined, 18);
export const PlusIcon = wrap(PlusOutlined, 18);
export const CloseIcon = wrap(CloseOutlined, 18);
export const DashboardIcon = wrap(DashboardOutlined, 18);
export const ArrowLeft = wrap(ArrowLeftOutlined, 18);
export const ArrowRight = wrap(ArrowRightOutlined, 18);
export const ArrowUpIcon = wrap(ArrowUpOutlined, 14);
export const ArrowDownIcon = wrap(ArrowDownOutlined, 14);
export const ExpandAllIcon = wrap(ColumnHeightOutlined, 14);
export const CollapseAllIcon = wrap(VerticalAlignMiddleOutlined, 14);
export const DetailsViewIcon = wrap(UnorderedListOutlined, 14);
export const TilesViewIcon = wrap(AppstoreOutlined, 14);
export const PdfFileIcon = wrap(FilePdfOutlined, 18);
export const ImageFileIcon = wrap(FileImageOutlined, 18);
export const SheetFileIcon = wrap(FileExcelOutlined, 18);
export const WordFileIcon = wrap(FileWordOutlined, 18);
export const SlidesFileIcon = wrap(FilePptOutlined, 18);
export const TextFileIcon = wrap(FileTextOutlined, 18);
export const ProjectTileIcon = wrap(ProjectOutlined, 16);
export const DisconnectIcon = wrap(DisconnectOutlined, 14);
/** The buttons of a window, as the computer draws them. */
export const MinimizeIcon = wrap(MinusOutlined, 14);
export const MaximizeIcon = wrap(BorderOutlined, 14);
export const RestoreIcon = wrap(SwitcherOutlined, 14);
export const StopIcon = wrap(StopOutlined, 16);
export const RetryIcon = wrap(ReloadOutlined, 14);
export const ShieldIcon = wrap(SafetyCertificateOutlined, 14);
export const HideIcon = wrap(EyeInvisibleOutlined, 14);
export const PreviewIcon = wrap(EyeOutlined, 14);
export const InfoIcon = wrap(InfoCircleOutlined, 14);
export const LinkIcon = wrap(LinkOutlined, 14);
export const MoveIcon = wrap(ScissorOutlined, 14);
export const RefreshIcon = wrap(ReloadOutlined, 14);
export const StageIcon = wrap(TagOutlined, 14);
export const MoreVertical = wrap(MoreOutlined, 18);
export const ExternalSquare = wrap(ExportOutlined, 16);
export const ProfileIcon = wrap(UserOutlined, 15);
export const KeyboardIcon = wrap(MacCommandOutlined, 15);
export const BillingIcon = wrap(CreditCardOutlined, 15);
export const OrganisationIcon = wrap(BankOutlined, 15);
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
export const StorageIcon = wrap(HddOutlined, 18);
export const ExternalDriveIcon = wrap(UsbOutlined, 16);
export const CloudStorageIcon = wrap(CloudOutlined, 16);
export const ArchiveIcon = wrap(InboxOutlined, 16);
export const OpenFolderIcon = wrap(FolderOpenOutlined, 14);
export const AddSubsectionIcon = wrap(FolderAddOutlined, 14);
export const SectionIcon = wrap(ApartmentOutlined, 15);
export const SubsectionIcon = wrap(SubnodeOutlined, 14);
export const RestoreRecordIcon = wrap(HistoryOutlined, 14);
export const SortAscIcon = wrap(SortAscendingOutlined, 14);
export const SortDescIcon = wrap(SortDescendingOutlined, 14);
export const SettingsIcon = wrap(SettingOutlined, 16);
export const ComputerIcon = wrap(DesktopOutlined, 20);
export const NetworkIcon = wrap(ClusterOutlined, 20);
export const GoogleIcon = wrap(GoogleOutlined, 20);
export const MicrosoftIcon = wrap(WindowsOutlined, 20);
export const AppleIcon = wrap(AppleFilled, 20);
/** Ant Design has no OneDrive mark, so its plain cloud stands beside the name. */
export const OneDriveIcon = wrap(CloudOutlined, 20);
export const DropboxIcon = wrap(DropboxOutlined, 20);

/* ── AI & Search (official RobotOutlined) ── */
export const Sparkle = wrap(RobotOutlined, 20);

/* ── Home destination and conversation icons (filled) ── */
export const HomeFilled = wrap(AntHomeFilled, 24);
export const FolderFilled = wrap(AntFolderFilled, 24);
export const DocFilled = wrap(FileTextFilled, 24);
export const PeopleFilled = wrap(TeamOutlined, 24);
export const PersonFilled = wrap(UserOutlined, 24);
export const GearFilled = wrap(SettingFilled, 24);
export const NoteFilled = wrap(FileFilled, 24);

/* ── Outlined destination icons ── */
export const HomeOutlinedIcon = wrap(HomeOutlined, 22);
export const FileTextOutlinedIcon = wrap(FileTextOutlined, 22);
export const ContactsOutlinedIcon = wrap(ContactsOutlined, 22);
export const SettingOutlinedIcon = wrap(SettingOutlined, 22);

/* ── Shell icon helpers ── */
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
      transition: 'transform var(--cw-motion-fast) var(--cw-ease)',
    }}
  />
);

export const DestinationIcon: FC<{
  kind:
    | 'home'
    | 'my_work'
    | 'projects'
    | 'library'
    | 'people'
    | 'contacts'
    | 'settings'
    | 'org_settings'
    | 'boards'
    | 'tasks'
    | 'schedule'
    | 'meetings'
    | 'chat'
    | 'storage'
    | 'notifications'
    | 'help'
    | 'pinned';
  size?: number;
}> = ({ kind, size = 22 }) => {
  const style: CSSProperties = { fontSize: size };
  switch (kind) {
    case 'home':
      return <HomeOutlined style={style} aria-hidden="true" />;
    case 'my_work':
      return <LaptopOutlined style={style} aria-hidden="true" />;
    case 'projects':
      return <FolderOutlined style={style} aria-hidden="true" />;
    case 'library':
      return <FileTextOutlined style={style} aria-hidden="true" />;
    case 'people':
      return <TeamOutlined style={style} aria-hidden="true" />;
    case 'contacts':
      return <ContactsOutlined style={style} aria-hidden="true" />;
    case 'settings':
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
    case 'storage':
      return <HddOutlined style={style} aria-hidden="true" />;
    case 'notifications':
      return <BellOutlined style={style} aria-hidden="true" />;
    case 'help':
      return <QuestionCircleOutlined style={style} aria-hidden="true" />;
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
  if (targetKind === 'task') return <CheckSquareOutlined style={style} aria-hidden="true" />;
  if (targetKind === 'board') return <AppstoreOutlined style={style} aria-hidden="true" />;
  if (targetKind === 'meeting') return <TeamOutlined style={style} aria-hidden="true" />;
  if (targetKind === 'project_document' || targetKind === 'project_note') {
    return <FileTextOutlined style={style} aria-hidden="true" />;
  }
  if (targetKind === 'project_library_item' || targetKind === 'organisation_library_item') {
    return <BookOutlined style={style} aria-hidden="true" />;
  }
  return <FileOutlined style={style} aria-hidden="true" />;
};
