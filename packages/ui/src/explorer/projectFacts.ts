/** What is really known about a Project from its files. */
export interface ProjectFacts {
  storage: string[];
  /** When something in it last changed: a file, a Task, a Note, a Meeting or an Event, or the Project itself. */
  changedAt?: string | null;
}

export interface ProjectsViewPreferences {
  viewMode?: 'details' | 'tiles';
  /** Both are off until a person asks for them. */
  showDescription?: boolean;
  showStorage?: boolean;
  /** Folded Sections and Subsections. */
  collapsed?: string[];
}
