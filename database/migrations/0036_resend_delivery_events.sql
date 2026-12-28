CREATE TABLE email_delivery_events (
  event_id text PRIMARY KEY,
  provider_message_id text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('sent', 'delivered', 'deferred', 'bounced', 'complained', 'failed', 'rejected')),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX email_delivery_events_message_idx ON email_delivery_events (provider_message_id, occurred_at DESC);
