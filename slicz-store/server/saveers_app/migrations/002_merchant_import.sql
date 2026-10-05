-- Saveers merchant import, claim and deal-authorization structures
-- Independent Checkpoint #2. Applies to the Saveers-controlled MySQL database
-- only. Nothing here touches the existing hosted (SuperCool) backend.
--
-- ABSOLUTE RULE: importing, approving, publishing or claiming a listing NEVER
-- creates a coupon, deal, discount, voucher, price or expiration. Deals require
-- a signed row in merchant_deal_authorizations first.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------------
-- Generic, Saveers-owned category artwork. Never sourced from a merchant site.
-- ---------------------------------------------------------------------------
CREATE TABLE category_placeholder_images (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_key VARCHAR(64)  NOT NULL,
  label        VARCHAR(120) NOT NULL,
  image_path   VARCHAR(255) NOT NULL,
  license      ENUM('saveers_owned','licensed_to_saveers','dev_placeholder')
               NOT NULL DEFAULT 'dev_placeholder',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_category_placeholder (category_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO category_placeholder_images (category_key, label, image_path, license) VALUES
  ('italian_restaurant',     'Italian restaurant',     '/placeholders/italian_restaurant.svg',     'dev_placeholder'),
  ('chinese_restaurant',     'Chinese restaurant',     '/placeholders/chinese_restaurant.svg',     'dev_placeholder'),
  ('greek_restaurant',       'Greek restaurant',       '/placeholders/greek_restaurant.svg',       'dev_placeholder'),
  ('american_restaurant',    'American restaurant',    '/placeholders/american_restaurant.svg',    'dev_placeholder'),
  ('coffee_shop',            'Coffee shop',            '/placeholders/coffee_shop.svg',            'dev_placeholder'),
  ('bakery',                 'Bakery',                 '/placeholders/bakery.svg',                 'dev_placeholder'),
  ('plumber',                'Plumber',                '/placeholders/plumber.svg',                'dev_placeholder'),
  ('electrician',            'Electrician',            '/placeholders/electrician.svg',            'dev_placeholder'),
  ('auto_repair',            'Auto repair',            '/placeholders/auto_repair.svg',            'dev_placeholder'),
  ('salon',                  'Salon',                  '/placeholders/salon.svg',                  'dev_placeholder'),
  ('pet_services',           'Pet services',           '/placeholders/pet_services.svg',           'dev_placeholder'),
  ('general_local_business', 'General local business', '/placeholders/general_local_business.svg', 'dev_placeholder');

-- ---------------------------------------------------------------------------
-- One uploaded CSV directory export.
-- ---------------------------------------------------------------------------
CREATE TABLE merchant_import_batches (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid              CHAR(36)     NOT NULL,
  filename          VARCHAR(255) NOT NULL,
  source_name       VARCHAR(160) NOT NULL,
  source_license_note TEXT       NULL, -- how the administrator is authorized to use it
  uploaded_by       BIGINT UNSIGNED NULL,
  dry_run           TINYINT(1)   NOT NULL DEFAULT 1,
  column_mapping    JSON         NULL,
  total_received    INT UNSIGNED NOT NULL DEFAULT 0,
  total_valid       INT UNSIGNED NOT NULL DEFAULT 0,
  total_duplicates  INT UNSIGNED NOT NULL DEFAULT 0,
  total_rejected    INT UNSIGNED NOT NULL DEFAULT 0,
  total_review      INT UNSIGNED NOT NULL DEFAULT 0,
  total_approved    INT UNSIGNED NOT NULL DEFAULT 0,
  total_published   INT UNSIGNED NOT NULL DEFAULT 0,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_import_batch_uuid (uuid),
  KEY ix_import_batch_created (created_at),
  CONSTRAINT fk_import_batch_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- One staged business record. NEVER publicly visible on its own; a row only
-- becomes a public listing after an administrator approves it and a merchants
-- row is created with listing_status = 'unclaimed'.
-- ---------------------------------------------------------------------------
CREATE TABLE merchant_import_records (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  batch_id         BIGINT UNSIGNED NOT NULL,
  source_line      INT UNSIGNED NOT NULL,
  status           ENUM('imported','needs_review','possible_duplicate','rejected',
                        'approved','unclaimed','claimed','archived')
                   NOT NULL DEFAULT 'imported',
  business_name    VARCHAR(200) NOT NULL,
  name_key         VARCHAR(200) NOT NULL,
  category_key     VARCHAR(64)  NOT NULL DEFAULT 'general_local_business',
  category_raw     VARCHAR(160) NULL,
  street_address   VARCHAR(255) NOT NULL,
  city             VARCHAR(120) NOT NULL,
  state            CHAR(2)      NOT NULL,
  zip              VARCHAR(10)  NOT NULL,
  phone_e164       VARCHAR(20)  NULL,
  website_url      VARCHAR(255) NULL,
  website_domain   VARCHAR(160) NULL,
  hours_text       VARCHAR(500) NULL,
  source_name      VARCHAR(160) NOT NULL,
  source_record_id VARCHAR(160) NULL,
  import_date      DATE         NULL,
  image_path       VARCHAR(255) NOT NULL,
  image_source     ENUM('saveers_generic_placeholder','merchant_supplied')
                   NOT NULL DEFAULT 'saveers_generic_placeholder',
  issues           JSON         NULL, -- validation / review reasons
  duplicate_reasons JSON        NULL,
  duplicate_of_id  BIGINT UNSIGNED NULL,
  merchant_id      BIGINT UNSIGNED NULL, -- set only when approved and published
  reviewed_by      BIGINT UNSIGNED NULL,
  reviewed_at      DATETIME     NULL,
  review_note      VARCHAR(500) NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_import_rec_batch (batch_id),
  KEY ix_import_rec_status (status),
  KEY ix_import_rec_phone (phone_e164),
  KEY ix_import_rec_domain (website_domain),
  KEY ix_import_rec_addr (zip, street_address(64)),
  KEY ix_import_rec_srcid (source_name, source_record_id),
  CONSTRAINT fk_import_rec_batch FOREIGN KEY (batch_id) REFERENCES merchant_import_batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_import_rec_dup   FOREIGN KEY (duplicate_of_id) REFERENCES merchant_import_records(id) ON DELETE SET NULL,
  CONSTRAINT fk_import_rec_merch FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE SET NULL,
  CONSTRAINT fk_import_rec_rev   FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Merchant listing provenance and claim state.
-- ---------------------------------------------------------------------------
ALTER TABLE merchants
  ADD COLUMN listing_status ENUM('unclaimed','claimed','archived') NOT NULL DEFAULT 'unclaimed' AFTER status,
  ADD COLUMN listing_origin ENUM('self_signup','directory_import') NOT NULL DEFAULT 'self_signup' AFTER listing_status,
  ADD COLUMN import_record_id BIGINT UNSIGNED NULL AFTER listing_origin,
  ADD COLUMN import_source_name VARCHAR(160) NULL AFTER import_record_id,
  ADD COLUMN import_source_record_id VARCHAR(160) NULL AFTER import_source_name,
  ADD COLUMN imported_at DATETIME NULL AFTER import_source_record_id,
  ADD COLUMN owner_verified_at DATETIME NULL AFTER imported_at,
  ADD COLUMN image_source ENUM('saveers_generic_placeholder','merchant_supplied')
      NOT NULL DEFAULT 'saveers_generic_placeholder' AFTER owner_verified_at,
  ADD KEY ix_merchants_listing_status (listing_status),
  ADD KEY ix_merchants_import_src (import_source_name, import_source_record_id);

-- ---------------------------------------------------------------------------
-- Claim-this-business requests. A submitted claim NEVER transfers ownership.
-- ---------------------------------------------------------------------------
CREATE TABLE merchant_claims (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid                CHAR(36)     NOT NULL,
  merchant_id         BIGINT UNSIGNED NULL,
  import_record_id    BIGINT UNSIGNED NULL,
  claimant_user_id    BIGINT UNSIGNED NULL,
  claimant_name       VARCHAR(160) NOT NULL,
  business_name       VARCHAR(200) NOT NULL,
  business_phone      VARCHAR(20)  NOT NULL,
  business_email      VARCHAR(255) NOT NULL,
  claimant_role       VARCHAR(120) NOT NULL,
  verification_method ENUM('phone_call','business_email','postcard','documents','in_person')
                      NOT NULL DEFAULT 'phone_call',
  explanation         TEXT         NULL,
  authorization_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  status              ENUM('pending','more_info_requested','approved','rejected')
                      NOT NULL DEFAULT 'pending',
  submitted_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at          DATETIME     NULL,
  decided_by          BIGINT UNSIGNED NULL,
  decision_note       VARCHAR(500) NULL,
  audit_note          TEXT         NULL,
  submitted_ip_hash   CHAR(64)     NULL, -- hashed, never the raw address
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_claim_uuid (uuid),
  KEY ix_claim_status (status),
  KEY ix_claim_merchant (merchant_id),
  CONSTRAINT fk_claim_merchant FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE,
  CONSTRAINT fk_claim_import   FOREIGN KEY (import_record_id) REFERENCES merchant_import_records(id) ON DELETE SET NULL,
  CONSTRAINT fk_claim_user     FOREIGN KEY (claimant_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_claim_decider  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Express written authorization required before ANY deal may exist or publish.
-- Structure only in this checkpoint; no deals are created.
-- ---------------------------------------------------------------------------
CREATE TABLE merchant_deal_authorizations (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid                  CHAR(36) NOT NULL,
  merchant_id           BIGINT UNSIGNED NOT NULL,
  deal_id               BIGINT UNSIGNED NULL,
  authorized_rep_name   VARCHAR(160) NOT NULL,
  authorized_rep_role   VARCHAR(120) NOT NULL,
  authorized_rep_email  VARCHAR(255) NOT NULL,
  authorization_statement TEXT NOT NULL,
  authorization_method  ENUM('signed_document','email_confirmation','in_person_signature','recorded_call')
                        NOT NULL,
  terms_approved        TEXT NOT NULL,
  authorized_at         DATETIME NOT NULL,
  expires_at            DATETIME NULL,
  withdrawn_at          DATETIME NULL,
  withdrawal_reason     VARCHAR(500) NULL,
  recorded_by           BIGINT UNSIGNED NULL,
  admin_audit_note      TEXT NULL,
  evidence_path         VARCHAR(255) NULL,
  created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deal_auth_uuid (uuid),
  KEY ix_deal_auth_merchant (merchant_id),
  KEY ix_deal_auth_deal (deal_id),
  CONSTRAINT fk_deal_auth_merchant FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE,
  CONSTRAINT fk_deal_auth_deal     FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL,
  CONSTRAINT fk_deal_auth_admin    FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
