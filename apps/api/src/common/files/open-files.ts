import { DomainError } from '@cwos/domain';
import type { AuthenticatedRequestContext } from '../auth/auth-context.guard';

type Reader = Pick<AuthenticatedRequestContext, 'activeMembership'>;
const readerOf = (auth: Reader) => {
  const id = auth.activeMembership?.membershipId ?? '';
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new DomainError('FORBIDDEN', 'You are not in this Organisation any more.');
  return `'${id}'::uuid`;
};

/**
 * The files this person may open, to stand in a query where the table `source_inclusions` would. It leaves out what is in a folder
 * that is closed to them (migration 0034). Access to the Project is checked beside it, as before.
 */
export const openFiles = (auth: Reader): string => `open_files(${readerOf(auth)})`;
/** Whether the file a Pin, a card or an answer points to is in a folder closed to this person. `column` is part of the query, never input. */
export const isClosedFile = (auth: Reader, column: string): string => `is_closed_file(${readerOf(auth)}, ${column})`;
