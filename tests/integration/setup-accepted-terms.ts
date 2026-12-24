import { DatabaseService } from '@cwos/api';

// Tests run the scheduler themselves, with their own clock.
process.env.CWOS_MAINTENANCE = 'off';

/**
 * Test accounts inserted straight into the database stand for people who already accepted the current terms.
 * Accounts created through a real sign-up or sign-in always carry `primary_auth_method`, so they are not touched
 * and must accept the terms like everyone else.
 */
const init = DatabaseService.prototype.init;
DatabaseService.prototype.init = async function (this: DatabaseService, ...args: Parameters<typeof init>) {
  await init.apply(this, args);
  await this.db.exec(`
    CREATE OR REPLACE FUNCTION test_accept_terms() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      INSERT INTO terms_acceptances (account_id, terms_version) VALUES (NEW.id, 'draft') ON CONFLICT DO NOTHING;
      RETURN NEW;
    END $$;
    DROP TRIGGER IF EXISTS test_accept_terms ON accounts;
    CREATE TRIGGER test_accept_terms AFTER INSERT ON accounts FOR EACH ROW
      WHEN (NEW.primary_auth_method IS NULL) EXECUTE FUNCTION test_accept_terms();
  `);
};
