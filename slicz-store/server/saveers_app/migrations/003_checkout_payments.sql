-- ---------------------------------------------------------------------------
-- Saveers migration 003 — claim-price checkout, payment boundary, voucher
-- snapshots and redemption safety.
--
-- Idempotent: every ALTER is guarded against information_schema so the file can
-- be re-applied safely. No data is created, changed or deleted.
-- ---------------------------------------------------------------------------

-- orders: idempotency + payment verification state -------------------------

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE orders ADD COLUMN idempotency_key VARCHAR(80) NULL AFTER order_number',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'idempotency_key');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE orders ADD UNIQUE KEY uq_orders_idem (idempotency_key)',
  'DO 0') FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'uq_orders_idem');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  "ALTER TABLE orders ADD COLUMN payment_status ENUM('unpaid','awaiting_activation','pending','verified','failed') NOT NULL DEFAULT 'unpaid' AFTER status",
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'payment_status');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE orders ADD COLUMN payment_provider VARCHAR(40) NULL AFTER payment_status',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'payment_provider');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE orders ADD COLUMN payment_reference VARCHAR(191) NULL AFTER payment_provider',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'payment_reference');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE orders ADD COLUMN paid_at DATETIME NULL AFTER placed_at',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'paid_at');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

-- transactions: one verified charge per payment reference -------------------

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE transactions ADD UNIQUE KEY uq_tx_provider_ref_unique (provider, provider_reference)',
  'DO 0') FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'transactions' AND INDEX_NAME = 'uq_tx_provider_ref_unique');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

-- vouchers: immutable snapshot ---------------------------------------------

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE vouchers ADD COLUMN deal_title VARCHAR(255) NULL AFTER deal_id',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vouchers' AND COLUMN_NAME = 'deal_title');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE vouchers ADD COLUMN merchant_name VARCHAR(255) NULL AFTER merchant_id',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vouchers' AND COLUMN_NAME = 'merchant_name');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE vouchers ADD COLUMN processing_fee_cents INT UNSIGNED NOT NULL DEFAULT 0 AFTER claim_price_cents',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vouchers' AND COLUMN_NAME = 'processing_fee_cents');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE vouchers ADD COLUMN regular_price_cents INT UNSIGNED NOT NULL DEFAULT 0 AFTER offer_price_cents',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vouchers' AND COLUMN_NAME = 'regular_price_cents');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE vouchers ADD COLUMN terms_text TEXT NULL AFTER regular_price_cents',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vouchers' AND COLUMN_NAME = 'terms_text');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

-- one voucher per order item ------------------------------------------------

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE vouchers ADD COLUMN item_sequence INT UNSIGNED NOT NULL DEFAULT 1 AFTER order_item_id',
  'DO 0') FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vouchers' AND COLUMN_NAME = 'item_sequence');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;

SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE vouchers ADD UNIQUE KEY uq_voucher_item_seq (order_item_id, item_sequence)',
  'DO 0') FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vouchers' AND INDEX_NAME = 'uq_voucher_item_seq');
PREPARE s FROM @ddl;
EXECUTE s;
DEALLOCATE PREPARE s;
