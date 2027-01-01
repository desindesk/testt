import React from 'react';
import {
  ArchiveIcon,
  BoardsIcon,
  CopyIcon,
  DeleteIcon,
  DisconnectIcon,
  EditIcon,
  ExternalSquare,
  FolderIcon,
  HideIcon,
  LinkIcon,
  MoveIcon,
  PanelIcon,
  PinIcon,
  PlusIcon,
  PreviewIcon,
  ProjectTileIcon,
  RefreshIcon,
  RestoreRecordIcon,
  SearchIcon,
  SectionIcon,
  SettingsIcon,
  StorageIcon
} from './Icons';

export interface ActionIconCandidate {
  id: string;
  label: string;
  danger?: boolean;
  destructive?: boolean;
}

/**
 * Universal Action Icon Registry: resolves the canonical official Ant Design icon
 * strictly from the action's semantic label (never from module-prefixed IDs like
 * `boards-ctx-*`) so every action uses its own distinct action-specific icon.
 */
export function inferActionIcon(action: ActionIconCandidate, size = 15): React.ReactNode {
  const label = action.label.toLowerCase();
  if (/\b(refresh|retry|reload|sync)\b/.test(label)) return <RefreshIcon size={size} />;
  if (/\b(source location|open source|show source|external|export|desktop)\b/.test(label)) return <ExternalSquare size={size} />;
  if (/\b(manage storage|storage|storages|disk|nas|drive)\b/.test(label)) return <StorageIcon size={size} />;
  if (/\b(template|templates)\b/.test(label)) return <PanelIcon size={size} />;
  if (/\b(customize|customise|settings)\b/.test(label)) return <SettingsIcon size={size} />;
  if (/\b(delete|trash|remove|clear|purge)\b/.test(label) || action.danger || action.destructive) return <DeleteIcon size={size} />;
  if (/\b(archive|unarchive)\b/.test(label)) return <ArchiveIcon size={size} />;
  if (/\b(restore|undo|recover)\b/.test(label)) return <RestoreRecordIcon size={size} />;
  if (/\b(edit|rename)\b/.test(label)) return <EditIcon size={size} />;
  if (/\b(pin|unpin)\b/.test(label)) return <PinIcon size={size} />;
  if (/\b(copy link|share|link)\b/.test(label)) return <LinkIcon size={size} />;
  if (/\b(manage groups|group|groups|subgroup|subgroups|section|sections|subsection|subsections)\b/.test(label)) return <SectionIcon size={size} />;
  if (/\b(add to board)\b/.test(label)) return <BoardsIcon size={size} />;
  if (/\b(add to project|convert to project)\b/.test(label)) return <ProjectTileIcon size={size} />;
  if (/\b(copy|duplicate|paste)\b/.test(label)) return <CopyIcon size={size} />;
  if (/\b(hide|mute)\b/.test(label)) return <HideIcon size={size} />;
  if (/\b(find|search)\b/.test(label)) return <SearchIcon size={size} />;
  if (/\b(preview|show|view|details|info)\b/.test(label)) return <PreviewIcon size={size} />;
  if (/\b(add|new|create|invite)\b/.test(label)) return <PlusIcon size={size} />;
  if (/\b(open|folder)\b/.test(label)) return <FolderIcon size={size} />;
  if (/\b(disconnect|revoke|leave)\b/.test(label)) return <DisconnectIcon size={size} />;
  if (/\b(move|cut)\b/.test(label)) return <MoveIcon size={size} />;
  return <SettingsIcon size={size} />;
}
