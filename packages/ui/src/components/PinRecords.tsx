import { createContext, createElement, useContext } from 'react';
import { PinIcon, PinnedIcon } from './Icons';
import type { MenuItem } from './Overlays';

export interface PinRecord { kind: 'task' | 'project_note' | 'board' | 'meeting'; id: string; projectId: string | null; label: string }
/** What this person has pinned, and the way to change it. Null where nothing can be pinned, for example offline. */
export const PinContext = createContext<{ isPinned: (id: string) => boolean; toggle: (record: PinRecord) => void } | null>(null);

/** The Pin item for the menu of a Task, Note, Board or Meeting. Empty where it cannot work. */
export const usePinItem = () => {
  const pins = useContext(PinContext);
  return (record: PinRecord): MenuItem[] => (pins ? [{
    id: 'pin-toggle', label: pins.isPinned(record.id) ? 'Unpin' : 'Pin', icon: createElement(pins.isPinned(record.id) ? PinnedIcon : PinIcon, { size: 14 }), onSelect: () => pins.toggle(record)
  }] : []);
};
