-- ---------------------------------------------------------------------------
-- Saveers migration 004 — storefront→MySQL catalog synchronisation, order-time
-- snapshots, inventory integrity and verifiable payment events.
--
-- Idempotent: every change is guarded against information_schema, so the file
-- can be re-applied safely. No data is created, changed or deleted.
-- ---------------------------------------------------------------------------

-- merchants: stable source mapping ------------------------------------------

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE merchants ADD COLUMN source_system VARCHAR(40) NULL AFTER slug',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'merchants' AND COLUMN_NAME = 'source_system');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE merchants ADD COLUMN source_record_id VARCHAR(191) NULL AFTER source_system',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'merchants' AND COLUMN_NAME = 'source_record_id');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE merchants ADD COLUMN synced_at DATETIME NULL AFTER source_record_id',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'merchants' AND COLUMN_NAME = 'synced_at');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE merchants ADD UNIQUE KEY uq_merchants_source (source_system, source_record_id)',
  'DO 0') FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'merchants' AND INDEX_NAME = 'uq_merchants_source');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

-- deals: stable source mapping + explicit checkout eligibility ---------------

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE deals ADD COLUMN source_system VARCHAR(40) NULL AFTER slug',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'deals' AND COLUMN_NAME = 'source_system');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE deals ADD COLUMN source_record_id VARCHAR(191) NULL AFTER source_system',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'deals' AND COLUMN_NAME = 'source_record_id');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE deals ADD COLUMN synced_at DATETIME NULL AFTER source_record_id',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'deals' AND COLUMN_NAME = 'synced_at');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE deals ADD COLUMN checkout_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER synced_at',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'deals' AND COLUMN_NAME = 'checkout_enabled');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE deals ADD UNIQUE KEY uq_deals_source (source_system, source_record_id)',
  'DO 0') FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'deals' AND INDEX_NAME = 'uq_deals_source');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

-- order_items: complete order-time snapshot ---------------------------------

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE order_items ADD COLUMN merchant_name VARCHAR(255) NULL AFTER merchant_id',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_items' AND COLUMN_NAME = 'merchant_name');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE order_items ADD COLUMN deal_slug VARCHAR(200) NULL AFTER deal_title',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_items' AND COLUMN_NAME = 'deal_slug');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE order_items ADD COLUMN regular_price_cents INT UNSIGNED NOT NULL DEFAULT 0 AFTER offer_price_cents',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_items' AND COLUMN_NAME = 'regular_price_cents');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE order_items ADD COLUMN terms_text TEXT NULL AFTER regular_price_cents',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_items' AND COLUMN_NAME = 'terms_text');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE order_items ADD COLUMN expires_at DATETIME NULL AFTER terms_text',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_items' AND COLUMN_NAME = 'expires_at');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

-- payment_events: idempotent, signature-verified provider events -------------

CREATE TABLE IF NOT EXISTS payment_events (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  provider      VARCHAR(40)  NOT NULL DEFAULT 'stripe',
  event_id      VARCHAR(191) NOT NULL,
  event_type    VARCHAR(120) NOT NULL,
  order_id      BIGINT UNSIGNED NULL,
  payment_intent VARCHAR(191) NULL,
  currency      CHAR(3)      NULL,
  amount_cents  INT UNSIGNED NULL,
  signature_verified TINYINT(1) NOT NULL DEFAULT 0,
  processed_at  DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payment_events (provider, event_id),
  KEY ix_payment_events_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
