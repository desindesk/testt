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
  /** Opens the authorised Project and Library picker. Absent where files in storage cannot be read. */
  pickFromWorkspace?: () => Promise<ComposerFile[]>;
  submit: (query: string, files: ComposerFile[]) => void;
}

export const ComposerAttachmentsContext = createContext<ComposerAttachments | null>(null);
