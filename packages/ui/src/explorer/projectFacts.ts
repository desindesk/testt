/** What is really known about a Project from its files. */
export interface ProjectFacts {
  storage: string[];
}

export interface ProjectsViewPreferences {
  viewMode?: 'details' | 'tiles';
  /** Both are off until a person asks for them. */
  showDescription?: boolean;
  showStorage?: boolean;
  /** Folded Sections and Subsections. */
  collapsed?: string[];
}
