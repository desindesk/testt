declare module '@electric-sql/pglite/contrib/citext' {
  import type { Extension } from '@electric-sql/pglite';
  export const citext: Extension;
}

declare module '@electric-sql/pglite/contrib/pgcrypto' {
  import type { Extension } from '@electric-sql/pglite';
  export const pgcrypto: Extension;
}
