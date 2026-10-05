-- Saveers platform settings (required — not demonstration data)
-- Saveers collects: coupon claim price + processing fee (+ tax when enabled).
-- PROCESSING FEE = $0.61 + 4% of the coupon claim price.

SET NAMES utf8mb4;

INSERT INTO platform_settings (setting_key, value_text, value_type, description, is_public) VALUES
  ('currency',                    'USD',             'string',  'Platform currency', 1),
  ('claim_prices_allowed',        '[100,200,500,1000]', 'json', 'Allowed standard claim prices in cents ($1,$2,$5,$10)', 1),
  ('claim_price_default',         '100',             'int',     'Default claim price in cents', 1),
  ('custom_claim_prices_enabled', '0',               'bool',    'Allow premium custom claim prices (Super Admin only)', 0),
  ('custom_claim_price_min',      '100',             'int',     'Minimum custom claim price in cents when enabled', 0),
  ('custom_claim_price_max',      '5000',            'int',     'Maximum custom claim price in cents when enabled', 0),
  ('processing_fee_fixed_cents',  '61',              'int',     'Fixed processing component: $0.61', 1),
  ('processing_fee_percent',      '4.00',            'decimal', 'Percentage processing component: 4% of claim price', 1),
  ('tax_enabled',                 '0',               'bool',    'Tax collection DISABLED by default — pending professional tax advice', 1),
  ('tax_rate_percent',            '0.00',            'decimal', 'Tax rate applied to Saveers charges when tax_enabled = 1', 1),
  ('tax_applies_to',              'saveers_charges', 'string',  'Tax base: Saveers claim price + processing fee only', 0),
  ('voucher_default_expiry_days', '180',             'int',     'Default voucher validity in days', 1),
  ('demo_data_present',           '1',               'bool',    'Set to 0 after running seeds/999_remove_demo_data.sql', 0)
ON DUPLICATE KEY UPDATE
  value_text = VALUES(value_text),
  value_type = VALUES(value_type),
  description = VALUES(description),
  is_public = VALUES(is_public);
