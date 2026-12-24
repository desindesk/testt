-- What the payment provider bills, so the seats and the length of the plan can follow the Organisation.
ALTER TABLE org_billing_subscriptions
  ADD COLUMN IF NOT EXISTS billing_interval text CHECK (billing_interval IN ('month', 'year')),
  ADD COLUMN IF NOT EXISTS external_item_id text,
  ADD COLUMN IF NOT EXISTS billed_members integer CHECK (billed_members >= 0),
  ADD COLUMN IF NOT EXISTS provider_updated_at timestamptz;

-- When an Organisation became read-only. After 90 days it goes to the 30 days in which it can still be recovered.
-- An Organisation that is read-only already starts to count today.
ALTER TABLE organisations ADD COLUMN IF NOT EXISTS restricted_since timestamptz;
UPDATE organisations SET restricted_since = now() WHERE lifecycle = 'restricted';

CREATE OR REPLACE FUNCTION set_restricted_since() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.lifecycle IS DISTINCT FROM OLD.lifecycle THEN
    NEW.restricted_since := CASE WHEN NEW.lifecycle = 'restricted' THEN now() END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS organisations_restricted_since ON organisations;
CREATE TRIGGER organisations_restricted_since BEFORE UPDATE ON organisations FOR EACH ROW EXECUTE FUNCTION set_restricted_since();
