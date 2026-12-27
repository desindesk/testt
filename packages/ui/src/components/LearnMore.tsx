import React, { createContext, useContext } from 'react';
import { Button } from './Button';

/** Opens one topic of Help. The app provides it; without it no link is shown. */
export const OpenHelpContext = createContext<((topic: string) => void) | null>(null);

/** A link to the Help topic about what is beside it. Not for dialogs: it leaves the page, and unsaved input would be lost. */
export const LearnMore: React.FC<{ topic: string; about: string }> = ({ topic, about }) => {
  const open = useContext(OpenHelpContext);
  return open ? <Button variant="ghost" aria-label={`Learn more about ${about}`} onClick={() => open(topic)}>Learn more</Button> : null;
};
