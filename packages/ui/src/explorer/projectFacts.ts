/** What is really known about a Project from its Work Space files. A Project has no Stage or Progress of its own. */
export interface ProjectFacts {
  createdBy: string | null;
  files: number;
  complete: number;
  /** Stages in use, the most used first. */
  stages: Array<{ label: string; count: number }>;
  storage: string[];
  storageReady: boolean;
}

export type ProjectColumn = 'description' | 'stage' | 'progress' | 'owner' | 'storage' | 'state';

export interface ProjectsViewPreferences {
  viewMode?: 'details' | 'tiles';
  sortBy?: 'name' | 'stage' | 'progress' | 'owner';
  sortDirection?: 'asc' | 'desc';
  hiddenColumns?: ProjectColumn[];
  columnWidths?: Record<string, number>;
  /** Folded Sections and Subsections. */
  collapsed?: string[];
}
