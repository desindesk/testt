/** What is really known about a Project from its files. */
export interface ProjectFacts {
  storage: string[];
  /** When something in it last changed: a file, a Task, a Note, a Meeting or an Event, or the Project itself. */
  changedAt?: string | null;
  storageReady?: boolean;
}

export type ProjectsSortBy = 'name' | 'created_at' | 'modified_at' | 'storage';
export type TrashSortBy = 'name' | 'deleted_at' | 'remaining';

export interface ProjectsViewPreferences {
  viewMode?: 'details' | 'tiles';
  /** Both are off until a person asks for them. */
  showDescription?: boolean;
  showStorage?: boolean;
  sortBy?: ProjectsSortBy;
  sortDirection?: 'asc' | 'desc';
  /** Folded Sections and Subsections. */
  collapsed?: string[];
  trashViewMode?: 'details' | 'tiles';
  trashSortBy?: TrashSortBy;
  trashSortDirection?: 'asc' | 'desc';
  trashShowDescription?: boolean;
  trashShowStorage?: boolean;
  trashShowOriginalSection?: boolean;
}
