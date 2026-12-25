import { createContext } from 'react';

/** A chosen file, and where it came from when it is already in Creative Work OS. */
export interface ComposerFile {
  key: string;
  file: File;
  inclusionId?: string;
}

/** A record of the workspace, by its real id. The server reads it again with this person's access when the question is sent. */
export interface ComposerRecord {
  kind: string;
  id: string;
  name: string;
  /** "Task", "Note" … and the Project it is in. */
  about: string;
  projectId?: string;
}

/** What someone has begun but not sent. */
export interface ComposerDraft {
  text: string;
  files: ComposerFile[];
  records: ComposerRecord[];
}
export const EMPTY_DRAFT: ComposerDraft = { text: '', files: [], records: [] };

/** What can be attached to a question. */
export interface ComposerAttachments {
  enabled: boolean;
  /** Why nothing can be attached right now. */
  reason: string | null;
  providerName: string;
  accept: string[];
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
}

/** A record that fits what is being typed. */
export interface ComposerSuggestion {
  id: string;
  title: string;
  /** "Task · Courtyard House" */
  about: string;
  icon: React.ReactNode;
  open: () => void;
}

/** What every AI & Search field needs from the app, so no page has to pass it on. */
export interface ComposerServices {
  attachments: ComposerAttachments | null;
  /** An answer is written. Without it a question finds records only, and the field says Search. */
  asks: boolean;
  suggest: (query: string, inProject: boolean, signal: AbortSignal) => Promise<ComposerSuggestion[]>;
  attachFromWorkspace: () => Promise<{ files: ComposerFile[]; records: ComposerRecord[] }>;
  /** Unsent questions by field. They outlive the page they were typed on, and belong to one account. */
  drafts: Map<string, ComposerDraft>;
}

export const ComposerServicesContext = createContext<ComposerServices | null>(null);

/** "PDF · 1.2 MB · Ready": the file type, its size and where it stands. */
export function attachmentDetail(name: string, size: string, status: string): string {
  const ext = name.includes('.') ? name.split('.').pop()!.toUpperCase() : 'File';
  return `${ext} · ${size} · ${status}`;
}
