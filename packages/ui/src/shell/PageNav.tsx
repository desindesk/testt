import React from 'react';

export interface PageNavProps {
  /** Retained optional for API compatibility; standalone Up button removed per §25. */
  onUp?: () => void;
  /** Retained optional for API compatibility; visible breadcrumbs removed per §10. */
  trail: Array<{ label: string; onOpen?: () => void }>;
}

/**
 * Visible breadcrumbs and standalone Up buttons have been removed per §10 & §25.
 * Navigation history and Back navigation are preserved in the shell header.
 */
export const PageNav: React.FC<PageNavProps> = () => null;
