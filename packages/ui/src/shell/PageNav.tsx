import React from 'react';

export interface PageNavProps {
  /** Retained optional for API compatibility; visible breadcrumbs and standalone Up buttons are universally removed. */
  onUp?: () => void;
  /** Retained for internal navigation contracts; visible breadcrumbs are universally disabled. */
  trail: Array<{ label: string; onOpen?: () => void }>;
}

/** Universal Design System Rule: visible breadcrumb bars are removed across the entire product. */
export const PageNav: React.FC<PageNavProps> = () => null;
