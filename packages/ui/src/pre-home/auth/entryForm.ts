import { useRef, useState } from 'react';

export interface EntryFormProps {
  email: string;
  onEmailChange: (value: string) => void;
  submitting: boolean;
  isOffline: boolean;
  errorMessage: string | null;
}

/** What signing in and signing up share: the two fields, every mistake at once beside its own field, and the first one in focus. */
export function useEntryForm({ email, onEmailChange, submitting, isOffline }: EntryFormProps, isNew: boolean, send: (email: string, password: string) => Promise<void>, name?: string) {
  const [password, setPassword] = useState('');
  const [wrong, setWrong] = useState<{ name?: string; email?: string; password?: string }>({});
  const form = useRef<HTMLFormElement>(null);
  return {
    form, password, wrong,
    clear: (field: 'name') => setWrong((now) => ({ ...now, [field]: undefined })),
    setEmail: (value: string) => { onEmailChange(value); setWrong((now) => ({ ...now, email: undefined })); },
    setPassword: (value: string) => { setPassword(value); setWrong((now) => ({ ...now, password: undefined })); },
    submit: async (event: React.FormEvent) => {
      event.preventDefault();
      if (submitting || isOffline) return;
      const address = email.trim();
      const found = {
        // Without a name colleagues would see an email address everywhere.
        ...(isNew && !name?.trim() ? { name: 'Enter your name.' } : {}),
        ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? {} : { email: address ? 'This is not a full email address, for example name@studio.com.' : 'Enter your email.' }),
        ...(!password ? { password: isNew ? 'Choose a password.' : 'Enter your password.' } : isNew && password.length < 8 ? { password: 'Use at least 8 characters.' } : {})
      };
      setWrong(found);
      if (found.name || found.email || found.password) form.current?.querySelector<HTMLElement>(found.name ? '#cw-auth-name' : found.email ? '#cw-auth-email' : '#cw-auth-password')?.focus();
      else await send(address, password);
    }
  };
}
