import React from 'react';
import {
  ArchiveIcon,
  CopyIcon,
  DeleteIcon,
  DisconnectIcon,
  EditIcon,
  ExternalSquare,
  HideIcon,
  LinkIcon,
  MoveIcon,
  PinIcon,
  PlusIcon,
  PreviewIcon,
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
 * Resolves a meaningful official Ant Design icon for a single-action button when
 * an overflow menu collapses to one action and the caller did not pass an explicit icon.
 */
export function inferActionIcon(action: ActionIconCandidate, size = 15): React.ReactNode {
  const key = `${action.id} ${action.label}`.toLowerCase();
  if (/\b(source|sources|storage|storages|disk|nas|drive)\b/.test(key)) return <StorageIcon size={size} />;
  if (/\b(section|sections|subsection|subsections)\b/.test(key)) return <SectionIcon size={size} />;
  if (/\b(delete|trash|remove|clear|purge)\b/.test(key) || action.danger || action.destructive) return <DeleteIcon size={size} />;
  if (/\b(archive|unarchive)\b/.test(key)) return <ArchiveIcon size={size} />;
  if (/\b(restore|undo|recover)\b/.test(key)) return <RestoreRecordIcon size={size} />;
  if (/\b(edit|rename)\b/.test(key)) return <EditIcon size={size} />;
  if (/\b(pin|unpin)\b/.test(key)) return <PinIcon size={size} />;
  if (/\b(copy link|link)\b/.test(key)) return <LinkIcon size={size} />;
  if (/\b(copy|duplicate)\b/.test(key)) return <CopyIcon size={size} />;
  if (/\b(hide|mute)\b/.test(key)) return <HideIcon size={size} />;
  if (/\b(preview|show|view|details)\b/.test(key)) return <PreviewIcon size={size} />;
  if (/\b(open|export|location|desktop)\b/.test(key)) return <ExternalSquare size={size} />;
  if (/\b(add|new|create|invite)\b/.test(key)) return <PlusIcon size={size} />;
  if (/\b(search|find)\b/.test(key)) return <SearchIcon size={size} />;
  if (/\b(refresh|retry|reload|sync)\b/.test(key)) return <RefreshIcon size={size} />;
  if (/\b(disconnect|revoke|leave)\b/.test(key)) return <DisconnectIcon size={size} />;
  if (/\b(move|cut)\b/.test(key)) return <MoveIcon size={size} />;
  return <SettingsIcon size={size} />;
}
