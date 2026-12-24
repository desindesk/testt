import { createContext } from 'react';

/** A chosen file, and where it came from when it is already in Creative Work OS. */
export interface ComposerFile {
  key: string;
  file: File;
  inclusionId?: string;
}

/**
 * Lets every AI & Search bar take files without each screen passing the same props down.
 * Null means the bar takes text only.
 */
export interface ComposerAttachments {
  enabled: boolean;
  /** Why files cannot be attached right now. */
  reason: string | null;
  providerName: string;
  accept: string[];
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  /**
   * Opens the authorised picker at the current Project's files or at the Organisation Library.
   * Absent where files in storage cannot be read (the web app), so those options are not offered there.
   */
  pickFromWorkspace?: (source: 'project' | 'library') => Promise<ComposerFile[]>;
  submit: (query: string, files: ComposerFile[]) => void;
}

export const ComposerAttachmentsContext = createContext<ComposerAttachments | null>(null);

const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.heic', '.tif', '.tiff'];

/** Image types the AI service accepts, so Attach Image appears only when it can be used. */
export const acceptedImageTypes = (accept: string[]) => accept.filter((ext) => IMAGE_EXTENSIONS.includes(ext.toLowerCase()));

/** "PDF · 1.2 MB · Ready": the file type, its size and where it stands. */
export function attachmentDetail(name: string, size: string, status: string): string {
  const ext = name.includes('.') ? name.split('.').pop()!.toUpperCase() : 'File';
  return `${ext} · ${size} · ${status}`;
}
