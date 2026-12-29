-- Organisation Home Page Branding: optional Organisation Name display below the logo (default OFF).
ALTER TABLE organisations ADD COLUMN IF NOT EXISTS show_org_name_on_home boolean NOT NULL DEFAULT false;
