-- Saveers platform schema
-- MySQL 8.0 / MariaDB 10.5+  |  InnoDB  |  utf8mb4  |  all timestamps stored UTC
-- Money: DECIMAL(10,2) for display/business values; *_cents INT UNSIGNED for
-- immutable payment records (orders, transactions, vouchers).
--
-- IMPORTANT: Saveers charges ONLY the coupon claim price + processing fee
-- (+ tax when enabled). The discounted offer price is paid by the customer
-- directly to the merchant at redemption and is never collected by Saveers.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------------
-- Identity and access
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid              CHAR(36)        NOT NULL,
  email             VARCHAR(255)    NOT NULL,
  email_verified_at DATETIME        NULL,
  password_hash     VARCHAR(255)    NULL, -- populated only when auth is implemented
  full_name         VARCHAR(160)    NULL,
  phone             VARCHAR(40)     NULL,
  status            ENUM('active','suspended','pending') NOT NULL DEFAULT 'pending',
  last_login_at     DATETIME        NULL,
  created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_uuid (uuid),
  UNIQUE KEY uq_users_email (email),
  KEY ix_users_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_roles (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  role        ENUM('super_admin','territory_owner','merchant_owner','merchant_staff','customer') NOT NULL,
  granted_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  granted_by  BIGINT UNSIGNED NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_role (user_id, role),
  KEY ix_user_roles_role (role),
  CONSTRAINT fk_user_roles_user   FOREIGN KEY (user_id)    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_roles_grantr FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Territories
-- ---------------------------------------------------------------------------

CREATE TABLE territories (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug          VARCHAR(120)  NOT NULL,
  name          VARCHAR(160)  NOT NULL,
  region        VARCHAR(120)  NULL,
  country_code  CHAR(2)       NOT NULL DEFAULT 'US',
  timezone      VARCHAR(64)   NOT NULL DEFAULT 'UTC',
  latitude      DECIMAL(9,6)  NULL,
  longitude     DECIMAL(9,6)  NULL,
  is_active     TINYINT(1)    NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_territories_slug (slug),
  KEY ix_territories_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE territory_owners (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  territory_id  BIGINT UNSIGNED NOT NULL,
  user_id       BIGINT UNSIGNED NOT NULL,
  revenue_share DECIMAL(5,2) NOT NULL DEFAULT 0.00, -- percent
  is_primary    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_territory_owner (territory_id, user_id),
  CONSTRAINT fk_terr_owner_terr FOREIGN KEY (territory_id) REFERENCES territories(id) ON DELETE CASCADE,
  CONSTRAINT fk_terr_owner_user FOREIGN KEY (user_id)      REFERENCES users(id)       ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

CREATE TABLE customer_profiles (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id             BIGINT UNSIGNED NOT NULL,
  display_name        VARCHAR(160) NULL,
  home_territory_id   BIGINT UNSIGNED NULL,
  marketing_opt_in    TINYINT(1) NOT NULL DEFAULT 0,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at          DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_customer_user (user_id),
  CONSTRAINT fk_cust_user FOREIGN KEY (user_id)           REFERENCES users(id)       ON DELETE CASCADE,
  CONSTRAINT fk_cust_terr FOREIGN KEY (home_territory_id) REFERENCES territories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customer_locations (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       BIGINT UNSIGNED NOT NULL,
  label         VARCHAR(80)  NULL,
  address_line1 VARCHAR(200) NULL,
  address_line2 VARCHAR(200) NULL,
  city          VARCHAR(120) NULL,
  state         VARCHAR(80)  NULL,
  postal_code   VARCHAR(20)  NULL,
  country_code  CHAR(2)      NOT NULL DEFAULT 'US',
  latitude      DECIMAL(9,6) NULL,
  longitude     DECIMAL(9,6) NULL,
  is_default    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  PRIMARY KEY (id),
  KEY ix_cust_loc_user (user_id),
  CONSTRAINT fk_cust_loc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Merchants
-- ---------------------------------------------------------------------------

CREATE TABLE merchants (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid            CHAR(36)     NOT NULL,
  owner_user_id   BIGINT UNSIGNED NULL,
  territory_id    BIGINT UNSIGNED NULL,
  slug            VARCHAR(160) NOT NULL,
  name            VARCHAR(200) NOT NULL,
  tagline         VARCHAR(255) NULL,
  description     TEXT         NULL,
  logo_path       VARCHAR(255) NULL,
  hero_image_path VARCHAR(255) NULL,
  website_url     VARCHAR(255) NULL,
  public_phone    VARCHAR(40)  NULL,
  public_email    VARCHAR(255) NULL,
  -- private columns: never returned by the public catalog API
  billing_email   VARCHAR(255) NULL,
  internal_notes  TEXT         NULL,
  payout_reference VARCHAR(120) NULL,
  status          ENUM('pending','approved','suspended','rejected') NOT NULL DEFAULT 'pending',
  rating_avg      DECIMAL(3,2) NOT NULL DEFAULT 0.00,
  rating_count    INT UNSIGNED NOT NULL DEFAULT 0,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_merchants_uuid (uuid),
  UNIQUE KEY uq_merchants_slug (slug),
  KEY ix_merchants_status (status),
  KEY ix_merchants_territory (territory_id),
  KEY ix_merchants_name (name),
  CONSTRAINT fk_merch_owner FOREIGN KEY (owner_user_id) REFERENCES users(id)       ON DELETE SET NULL,
  CONSTRAINT fk_merch_terr  FOREIGN KEY (territory_id)  REFERENCES territories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE merchant_locations (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  merchant_id   BIGINT UNSIGNED NOT NULL,
  territory_id  BIGINT UNSIGNED NULL,
  label         VARCHAR(120) NULL,
  neighborhood  VARCHAR(120) NULL,
  address_line1 VARCHAR(200) NULL,
  address_line2 VARCHAR(200) NULL,
  city          VARCHAR(120) NULL,
  state         VARCHAR(80)  NULL,
  postal_code   VARCHAR(20)  NULL,
  country_code  CHAR(2)      NOT NULL DEFAULT 'US',
  latitude      DECIMAL(9,6) NULL,
  longitude     DECIMAL(9,6) NULL,
  is_primary    TINYINT(1)   NOT NULL DEFAULT 0,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  PRIMARY KEY (id),
  KEY ix_mloc_merchant (merchant_id),
  KEY ix_mloc_territory (territory_id),
  CONSTRAINT fk_mloc_merchant FOREIGN KEY (merchant_id)  REFERENCES merchants(id)   ON DELETE CASCADE,
  CONSTRAINT fk_mloc_terr     FOREIGN KEY (territory_id) REFERENCES territories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE merchant_staff (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  merchant_id   BIGINT UNSIGNED NOT NULL,
  user_id       BIGINT UNSIGNED NOT NULL,
  location_id   BIGINT UNSIGNED NULL, -- NULL = all locations
  staff_role    ENUM('manager','redeemer','analyst') NOT NULL DEFAULT 'redeemer',
  can_redeem    TINYINT(1) NOT NULL DEFAULT 1,
  can_edit_deals TINYINT(1) NOT NULL DEFAULT 0,
  can_view_reports TINYINT(1) NOT NULL DEFAULT 0,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_staff (merchant_id, user_id),
  CONSTRAINT fk_staff_merchant FOREIGN KEY (merchant_id) REFERENCES merchants(id)          ON DELETE CASCADE,
  CONSTRAINT fk_staff_user     FOREIGN KEY (user_id)     REFERENCES users(id)              ON DELETE CASCADE,
  CONSTRAINT fk_staff_loc      FOREIGN KEY (location_id) REFERENCES merchant_locations(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------

CREATE TABLE categories (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  parent_id   BIGINT UNSIGNED NULL,
  slug        VARCHAR(120) NOT NULL,
  name        VARCHAR(160) NOT NULL,
  description VARCHAR(255) NULL,
  icon        VARCHAR(64)  NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_slug (slug),
  KEY ix_categories_parent (parent_id),
  CONSTRAINT fk_cat_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE deals (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid               CHAR(36)     NOT NULL,
  merchant_id        BIGINT UNSIGNED NOT NULL,
  location_id        BIGINT UNSIGNED NULL,
  territory_id       BIGINT UNSIGNED NULL,
  category_id        BIGINT UNSIGNED NULL,
  slug               VARCHAR(200) NOT NULL,
  title              VARCHAR(255) NOT NULL,
  tagline            VARCHAR(255) NULL,
  description        TEXT         NULL,
  fine_print         TEXT         NULL,
  internal_notes     TEXT         NULL, -- never public
  -- Money. Saveers collects claim_price (+ processing fee) only.
  claim_price        DECIMAL(10,2) NOT NULL DEFAULT 1.00,  -- $1 / $2 / $5 / $10
  claim_price_cents  INT UNSIGNED  NOT NULL DEFAULT 100,
  offer_price        DECIMAL(10,2) NOT NULL DEFAULT 0.00,  -- paid to merchant at redemption
  regular_price      DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  discount_percent   TINYINT UNSIGNED NULL,
  status             ENUM('draft','pending','scheduled','active','paused','expired','rejected','archived') NOT NULL DEFAULT 'draft',
  starts_at          DATETIME NULL,
  ends_at            DATETIME NULL,
  inventory_total    INT UNSIGNED NULL,
  inventory_claimed  INT UNSIGNED NOT NULL DEFAULT 0,
  max_per_customer   INT UNSIGNED NOT NULL DEFAULT 2,
  hero_image_path    VARCHAR(255) NULL,
  rating_avg         DECIMAL(3,2) NOT NULL DEFAULT 0.00,
  rating_count       INT UNSIGNED NOT NULL DEFAULT 0,
  is_featured        TINYINT(1) NOT NULL DEFAULT 0,
  is_demo            TINYINT(1) NOT NULL DEFAULT 0,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at         DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deals_uuid (uuid),
  UNIQUE KEY uq_deals_slug (slug),
  KEY ix_deals_status_window (status, starts_at, ends_at),
  KEY ix_deals_merchant (merchant_id),
  KEY ix_deals_category (category_id),
  KEY ix_deals_territory (territory_id),
  KEY ix_deals_claim_price (claim_price),
  KEY ix_deals_rating (rating_avg),
  FULLTEXT KEY ft_deals_text (title, tagline, description),
  CONSTRAINT fk_deals_merchant FOREIGN KEY (merchant_id) REFERENCES merchants(id)          ON DELETE CASCADE,
  CONSTRAINT fk_deals_location FOREIGN KEY (location_id) REFERENCES merchant_locations(id) ON DELETE SET NULL,
  CONSTRAINT fk_deals_terr     FOREIGN KEY (territory_id) REFERENCES territories(id)       ON DELETE SET NULL,
  CONSTRAINT fk_deals_cat      FOREIGN KEY (category_id)  REFERENCES categories(id)        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE deal_images (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  deal_id    BIGINT UNSIGNED NOT NULL,
  path       VARCHAR(255) NOT NULL,
  alt_text   VARCHAR(255) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY ix_dimg_deal (deal_id),
  CONSTRAINT fk_dimg_deal FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE deal_schedules (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  deal_id     BIGINT UNSIGNED NOT NULL,
  day_of_week TINYINT UNSIGNED NOT NULL, -- 0=Sunday
  start_time  TIME NOT NULL,
  end_time    TIME NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME NULL,
  PRIMARY KEY (id),
  KEY ix_dsched_deal (deal_id),
  CONSTRAINT fk_dsched_deal FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE saved_deals (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    BIGINT UNSIGNED NOT NULL,
  deal_id    BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_saved (user_id, deal_id),
  CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_deal FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Cart, orders and payments (money in integer minor units)
-- ---------------------------------------------------------------------------

CREATE TABLE carts (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid        CHAR(36) NOT NULL,
  user_id     BIGINT UNSIGNED NULL,
  guest_token CHAR(64) NULL,
  status      ENUM('open','converted','abandoned') NOT NULL DEFAULT 'open',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_carts_uuid (uuid),
  KEY ix_carts_user (user_id),
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cart_items (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cart_id          BIGINT UNSIGNED NOT NULL,
  deal_id          BIGINT UNSIGNED NOT NULL,
  quantity         INT UNSIGNED NOT NULL DEFAULT 1,
  claim_price_cents INT UNSIGNED NOT NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at       DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cart_deal (cart_id, deal_id),
  CONSTRAINT fk_ci_cart FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_deal FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE orders (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid                   CHAR(36) NOT NULL,
  order_number           VARCHAR(32) NOT NULL,
  user_id                BIGINT UNSIGNED NULL,
  email                  VARCHAR(255) NOT NULL,
  territory_id           BIGINT UNSIGNED NULL,
  status                 ENUM('pending','paid','failed','refunded','cancelled') NOT NULL DEFAULT 'pending',
  currency               CHAR(3) NOT NULL DEFAULT 'USD',
  -- immutable payment snapshot, integer cents
  claim_subtotal_cents   INT UNSIGNED NOT NULL DEFAULT 0,
  processing_fixed_cents INT UNSIGNED NOT NULL DEFAULT 0,
  processing_pct_cents   INT UNSIGNED NOT NULL DEFAULT 0,
  processing_total_cents INT UNSIGNED NOT NULL DEFAULT 0,
  tax_cents              INT UNSIGNED NOT NULL DEFAULT 0,
  total_charged_cents    INT UNSIGNED NOT NULL DEFAULT 0,
  merchant_due_cents     INT UNSIGNED NOT NULL DEFAULT 0, -- informational: paid to merchant at redemption
  placed_at              DATETIME NULL,
  created_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at             DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_uuid (uuid),
  UNIQUE KEY uq_orders_number (order_number),
  KEY ix_orders_user (user_id),
  KEY ix_orders_status (status),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id)      REFERENCES users(id)       ON DELETE SET NULL,
  CONSTRAINT fk_orders_terr FOREIGN KEY (territory_id) REFERENCES territories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE order_items (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id               BIGINT UNSIGNED NOT NULL,
  deal_id                BIGINT UNSIGNED NOT NULL,
  merchant_id            BIGINT UNSIGNED NOT NULL,
  deal_title             VARCHAR(255) NOT NULL, -- snapshot
  quantity               INT UNSIGNED NOT NULL DEFAULT 1,
  claim_price_cents      INT UNSIGNED NOT NULL,
  processing_fee_cents   INT UNSIGNED NOT NULL DEFAULT 0,
  tax_cents              INT UNSIGNED NOT NULL DEFAULT 0,
  line_total_cents       INT UNSIGNED NOT NULL,
  offer_price_cents      INT UNSIGNED NOT NULL DEFAULT 0, -- due to merchant at redemption
  created_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_oi_order (order_id),
  KEY ix_oi_deal (deal_id),
  CONSTRAINT fk_oi_order    FOREIGN KEY (order_id)    REFERENCES orders(id)    ON DELETE CASCADE,
  CONSTRAINT fk_oi_deal     FOREIGN KEY (deal_id)     REFERENCES deals(id)     ON DELETE RESTRICT,
  CONSTRAINT fk_oi_merchant FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE transactions (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid               CHAR(36) NOT NULL,
  order_id           BIGINT UNSIGNED NULL,
  kind               ENUM('charge','refund','adjustment') NOT NULL DEFAULT 'charge',
  status             ENUM('pending','succeeded','failed') NOT NULL DEFAULT 'pending',
  amount_cents       INT UNSIGNED NOT NULL,
  currency           CHAR(3) NOT NULL DEFAULT 'USD',
  provider           VARCHAR(40) NOT NULL DEFAULT 'stripe',
  provider_reference VARCHAR(191) NULL, -- never exposed publicly
  failure_message    VARCHAR(255) NULL,
  processed_at       DATETIME NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tx_uuid (uuid),
  KEY ix_tx_order (order_id),
  KEY ix_tx_provider_ref (provider_reference),
  CONSTRAINT fk_tx_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stripe_events (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id      VARCHAR(191) NOT NULL,
  event_type    VARCHAR(120) NOT NULL,
  payload       JSON NULL,
  processed_at  DATETIME NULL,
  process_error VARCHAR(255) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_stripe_event (event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Vouchers
-- ---------------------------------------------------------------------------

CREATE TABLE vouchers (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid              CHAR(36) NOT NULL,
  code              VARCHAR(40) NOT NULL,
  order_id          BIGINT UNSIGNED NOT NULL,
  order_item_id     BIGINT UNSIGNED NULL,
  deal_id           BIGINT UNSIGNED NOT NULL,
  merchant_id       BIGINT UNSIGNED NOT NULL,
  user_id           BIGINT UNSIGNED NULL,
  status            ENUM('issued','redeemed','expired','refunded','void') NOT NULL DEFAULT 'issued',
  claim_price_cents INT UNSIGNED NOT NULL,
  offer_price_cents INT UNSIGNED NOT NULL DEFAULT 0,
  issued_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at        DATETIME NULL,
  redeemed_at       DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_vouchers_uuid (uuid),
  UNIQUE KEY uq_vouchers_code (code),
  KEY ix_vouchers_status (status),
  KEY ix_vouchers_merchant (merchant_id),
  KEY ix_vouchers_user (user_id),
  CONSTRAINT fk_v_order    FOREIGN KEY (order_id)      REFERENCES orders(id)      ON DELETE CASCADE,
  CONSTRAINT fk_v_oitem    FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE SET NULL,
  CONSTRAINT fk_v_deal     FOREIGN KEY (deal_id)       REFERENCES deals(id)       ON DELETE RESTRICT,
  CONSTRAINT fk_v_merchant FOREIGN KEY (merchant_id)   REFERENCES merchants(id)   ON DELETE RESTRICT,
  CONSTRAINT fk_v_user     FOREIGN KEY (user_id)       REFERENCES users(id)       ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE voucher_redemptions (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  voucher_id        BIGINT UNSIGNED NOT NULL,
  merchant_id       BIGINT UNSIGNED NOT NULL,
  location_id       BIGINT UNSIGNED NULL,
  redeemed_by_user_id BIGINT UNSIGNED NULL,
  method            ENUM('staff_code','qr','manual') NOT NULL DEFAULT 'staff_code',
  offer_paid_cents  INT UNSIGNED NOT NULL DEFAULT 0,
  notes             VARCHAR(255) NULL,
  redeemed_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_redemption_voucher (voucher_id),
  KEY ix_vr_merchant (merchant_id),
  CONSTRAINT fk_vr_voucher  FOREIGN KEY (voucher_id)  REFERENCES vouchers(id)           ON DELETE CASCADE,
  CONSTRAINT fk_vr_merchant FOREIGN KEY (merchant_id) REFERENCES merchants(id)          ON DELETE RESTRICT,
  CONSTRAINT fk_vr_loc      FOREIGN KEY (location_id) REFERENCES merchant_locations(id) ON DELETE SET NULL,
  CONSTRAINT fk_vr_user     FOREIGN KEY (redeemed_by_user_id) REFERENCES users(id)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Reviews, points, contacts, settings, audit
-- ---------------------------------------------------------------------------

CREATE TABLE reviews (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  deal_id       BIGINT UNSIGNED NOT NULL,
  merchant_id   BIGINT UNSIGNED NOT NULL,
  user_id       BIGINT UNSIGNED NULL,
  voucher_id    BIGINT UNSIGNED NULL,
  rating        TINYINT UNSIGNED NOT NULL,
  title         VARCHAR(160) NULL,
  body          TEXT NULL,
  author_name   VARCHAR(120) NULL, -- public display name only
  status        ENUM('pending','published','rejected') NOT NULL DEFAULT 'pending',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  PRIMARY KEY (id),
  KEY ix_reviews_deal (deal_id),
  KEY ix_reviews_status (status),
  CONSTRAINT fk_rev_deal     FOREIGN KEY (deal_id)     REFERENCES deals(id)     ON DELETE CASCADE,
  CONSTRAINT fk_rev_merchant FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE,
  CONSTRAINT fk_rev_user     FOREIGN KEY (user_id)     REFERENCES users(id)     ON DELETE SET NULL,
  CONSTRAINT fk_rev_voucher  FOREIGN KEY (voucher_id)  REFERENCES vouchers(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE points_accounts (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       BIGINT UNSIGNED NOT NULL,
  balance       INT NOT NULL DEFAULT 0,
  lifetime_earned INT NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_points_user (user_id),
  CONSTRAINT fk_pa_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE points_ledger (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  account_id   BIGINT UNSIGNED NOT NULL,
  delta        INT NOT NULL,
  reason       VARCHAR(120) NOT NULL,
  order_id     BIGINT UNSIGNED NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_pl_account (account_id),
  CONSTRAINT fk_pl_account FOREIGN KEY (account_id) REFERENCES points_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_pl_order   FOREIGN KEY (order_id)   REFERENCES orders(id)          ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE contacts (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(160) NULL,
  email       VARCHAR(255) NULL,
  phone       VARCHAR(40)  NULL,
  subject     VARCHAR(200) NULL,
  message     TEXT NULL,
  source      VARCHAR(60) NOT NULL DEFAULT 'contact_form',
  status      ENUM('new','in_progress','closed') NOT NULL DEFAULT 'new',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME NULL,
  PRIMARY KEY (id),
  KEY ix_contacts_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE platform_settings (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  setting_key VARCHAR(120) NOT NULL,
  value_text  TEXT NULL,
  value_type  ENUM('string','int','decimal','bool','json') NOT NULL DEFAULT 'string',
  description VARCHAR(255) NULL,
  is_public   TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_setting_key (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_log (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id    CHAR(32) NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  actor_role    VARCHAR(40) NULL,
  action        VARCHAR(120) NOT NULL,
  entity_type   VARCHAR(80)  NULL,
  entity_id     BIGINT UNSIGNED NULL,
  ip_address    VARBINARY(16) NULL,
  user_agent    VARCHAR(255) NULL,
  metadata      JSON NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_audit_actor (actor_user_id),
  KEY ix_audit_entity (entity_type, entity_id),
  KEY ix_audit_created (created_at),
  CONSTRAINT fk_audit_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE rate_limits (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  bucket_key  VARCHAR(191) NOT NULL,
  window_start DATETIME NOT NULL,
  hits        INT UNSIGNED NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bucket_window (bucket_key, window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
