BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enums
DO $$ BEGIN
  CREATE TYPE marketplace_enum AS ENUM ('etsy', 'shopify', 'amazon');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE import_status_enum AS ENUM ('pending', 'success', 'failed', 'rate_limited');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE sync_status_enum AS ENUM ('pending', 'success', 'partial', 'failed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE sync_event_type_enum AS ENUM ('sync.started', 'sync.completed', 'sync.failed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE event_source_enum AS ENUM ('api', 'worker');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE delivery_status_enum AS ENUM ('pending', 'success', 'failed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Organizations
CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Per-organization callback target
CREATE TABLE IF NOT EXISTS organization_callbacks (
  organization_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  callback_url text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organization_callbacks_url_chk CHECK (callback_url ~ '^https?://')
);

-- Stores (unique store identity by organization + marketplace + external id)
CREATE TABLE IF NOT EXISTS stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  marketplace marketplace_enum NOT NULL,
  external_store_id text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  store_name text NOT NULL,
  access_token text NOT NULL,
  currency char(3) NOT NULL,
  sync_token text NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
  last_sync_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stores_unique_id_sync_token UNIQUE (id, sync_token),
  CONSTRAINT stores_currency_chk CHECK (currency ~ '^[A-Z]{3}$')
);

CREATE INDEX IF NOT EXISTS idx_stores_org_marketplace_external
  ON stores (organization_id, marketplace, external_store_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_stores_active_org_marketplace_external
  ON stores (organization_id, marketplace, external_store_id)
  WHERE is_active = true;

-- Sync logs validation records
DO $$ BEGIN
  IF to_regclass('public.order_imports') IS NOT NULL
     AND to_regclass('public.sync_logs') IS NULL THEN
    ALTER TABLE order_imports RENAME TO sync_logs;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS sync_logs (
  id bigserial PRIMARY KEY,
  store_id uuid NOT NULL,
  sync_token text NOT NULL,
  receipt text NOT NULL,
  validation_status import_status_enum NOT NULL DEFAULT 'pending',
  order_id text,
  amount numeric(14,2),
  currency char(3),
  imported_at_utc timestamptz,
  attempt_count integer NOT NULL DEFAULT 0,
  next_retry_at timestamptz,
  last_error_code text,
  last_error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sync_logs_store_sync_fk
    FOREIGN KEY (store_id, sync_token)
    REFERENCES stores(id, sync_token)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT sync_logs_currency_chk CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$'),
  CONSTRAINT sync_logs_success_payload_chk CHECK (
    validation_status <> 'success'
    OR (
      order_id IS NOT NULL
      AND amount IS NOT NULL
      AND currency IS NOT NULL
      AND imported_at_utc IS NOT NULL
    )
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sync_logs_store_receipt ON sync_logs (store_id, receipt);

-- High-volume processing indexes
CREATE INDEX IF NOT EXISTS idx_sync_logs_status_retry ON sync_logs (validation_status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_sync_logs_store_created ON sync_logs (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_logs_sync_token_created ON sync_logs (sync_token, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_logs_created_brin ON sync_logs USING brin (created_at);
CREATE INDEX IF NOT EXISTS idx_sync_logs_pending_retry_only
  ON sync_logs (next_retry_at)
  WHERE validation_status IN ('pending', 'failed', 'rate_limited');

-- Sync status projection per store (fast endpoint reads)
CREATE TABLE IF NOT EXISTS store_sync_state (
  store_id uuid PRIMARY KEY,
  sync_token text NOT NULL UNIQUE,
  last_sync_at timestamptz,
  imported_order_count bigint NOT NULL DEFAULT 0,
  sync_status sync_status_enum NOT NULL DEFAULT 'pending',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_sync_state_store_sync_fk
    FOREIGN KEY (store_id, sync_token)
    REFERENCES stores(id, sync_token)
    ON UPDATE CASCADE
    ON DELETE CASCADE
);

-- Domain events for callback + reporting
CREATE TABLE IF NOT EXISTS sync_events (
  id bigserial PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  event_type sync_event_type_enum NOT NULL,
  source event_source_enum NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sync_events_org_day_marketplace
  ON sync_events (organization_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sync_events_store_created
  ON sync_events (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_events_payload_marketplace
  ON sync_events ((payload->>'marketplace'));

-- Callback delivery attempts
CREATE TABLE IF NOT EXISTS callback_deliveries (
  id bigserial PRIMARY KEY,
  event_id bigint NOT NULL REFERENCES sync_events(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  target_url text NOT NULL,
  status delivery_status_enum NOT NULL DEFAULT 'pending',
  attempt_count integer NOT NULL DEFAULT 0,
  next_retry_at timestamptz,
  last_http_status integer,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT callback_deliveries_unique_event_target UNIQUE (event_id, target_url),
  CONSTRAINT callback_deliveries_url_chk CHECK (target_url ~ '^https?://')
);

CREATE INDEX IF NOT EXISTS idx_callback_deliveries_status_retry
  ON callback_deliveries (status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_callback_deliveries_event
  ON callback_deliveries (event_id);

-- Backfill/align constraints for existing databases where tables already exist
ALTER TABLE stores
  ALTER COLUMN sync_token SET DEFAULT gen_random_uuid()::text;

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE stores
  DROP CONSTRAINT IF EXISTS stores_unique_org_marketplace_external;

DROP INDEX IF EXISTS stores_unique_org_marketplace_external;
CREATE UNIQUE INDEX IF NOT EXISTS uq_stores_active_org_marketplace_external
  ON stores (organization_id, marketplace, external_store_id)
  WHERE is_active = true;

ALTER TABLE sync_logs
  ADD COLUMN IF NOT EXISTS last_error_message text;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stores_unique_id_sync_token'
      AND conrelid = 'stores'::regclass
  ) THEN
    ALTER TABLE stores
      ADD CONSTRAINT stores_unique_id_sync_token UNIQUE (id, sync_token);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sync_logs_store_sync_fk'
      AND conrelid = 'sync_logs'::regclass
  ) THEN
    ALTER TABLE sync_logs
      ADD CONSTRAINT sync_logs_store_sync_fk
      FOREIGN KEY (store_id, sync_token)
      REFERENCES stores(id, sync_token)
      ON UPDATE CASCADE
      ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sync_logs_success_payload_chk'
      AND conrelid = 'sync_logs'::regclass
  ) THEN
    ALTER TABLE sync_logs
      ADD CONSTRAINT sync_logs_success_payload_chk CHECK (
        validation_status <> 'success'
        OR (
          order_id IS NOT NULL
          AND amount IS NOT NULL
          AND currency IS NOT NULL
          AND imported_at_utc IS NOT NULL
        )
      );
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'store_sync_state_store_sync_fk'
      AND conrelid = 'store_sync_state'::regclass
  ) THEN
    ALTER TABLE store_sync_state
      ADD CONSTRAINT store_sync_state_store_sync_fk
      FOREIGN KEY (store_id, sync_token)
      REFERENCES stores(id, sync_token)
      ON UPDATE CASCADE
      ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'callback_deliveries_unique_event_target'
      AND conrelid = 'callback_deliveries'::regclass
  ) THEN
    ALTER TABLE callback_deliveries
      ADD CONSTRAINT callback_deliveries_unique_event_target UNIQUE (event_id, target_url);
  END IF;
END $$;

-- Generic updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_updated_at_organizations ON organizations;
CREATE TRIGGER trg_set_updated_at_organizations
BEFORE UPDATE ON organizations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_set_updated_at_organization_callbacks ON organization_callbacks;
CREATE TRIGGER trg_set_updated_at_organization_callbacks
BEFORE UPDATE ON organization_callbacks
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_set_updated_at_stores ON stores;
CREATE TRIGGER trg_set_updated_at_stores
BEFORE UPDATE ON stores
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_set_updated_at_sync_logs ON sync_logs;
CREATE TRIGGER trg_set_updated_at_sync_logs
BEFORE UPDATE ON sync_logs
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_set_updated_at_store_sync_state ON store_sync_state;
CREATE TRIGGER trg_set_updated_at_store_sync_state
BEFORE UPDATE ON store_sync_state
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_set_updated_at_callback_deliveries ON callback_deliveries;
CREATE TRIGGER trg_set_updated_at_callback_deliveries
BEFORE UPDATE ON callback_deliveries
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
