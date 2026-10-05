-- Remove all Saveers demonstration seed data.
-- Safe to run on a production install BEFORE real merchants/deals are added.
-- Does NOT touch platform_settings apart from the demo flag.
-- Take a backup first (see INSTALL-CPANEL.md).

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

START TRANSACTION;

DELETE r  FROM reviews r        JOIN deals d ON d.id = r.deal_id WHERE d.is_demo = 1;
DELETE s  FROM deal_schedules s JOIN deals d ON d.id = s.deal_id WHERE d.is_demo = 1;
DELETE i  FROM deal_images i    JOIN deals d ON d.id = i.deal_id WHERE d.is_demo = 1;
DELETE sd FROM saved_deals sd   JOIN deals d ON d.id = sd.deal_id WHERE d.is_demo = 1;

-- Refuses to run if a demo deal was ever ordered (protects payment records).
DELETE FROM deals
WHERE is_demo = 1
  AND id NOT IN (SELECT deal_id FROM order_items)
  AND id NOT IN (SELECT deal_id FROM vouchers);

DELETE FROM merchant_staff     WHERE merchant_id IN (SELECT id FROM merchants WHERE slug LIKE '%' AND uuid LIKE '22222222-%');
DELETE FROM merchant_locations WHERE merchant_id IN (SELECT id FROM merchants WHERE uuid LIKE '22222222-%');
DELETE FROM merchants          WHERE uuid LIKE '22222222-%';

DELETE FROM territory_owners WHERE user_id IN (SELECT id FROM users WHERE uuid LIKE '11111111-%');
DELETE FROM user_roles       WHERE user_id IN (SELECT id FROM users WHERE uuid LIKE '11111111-%');
DELETE FROM users            WHERE uuid LIKE '11111111-%';
DELETE FROM territories      WHERE slug LIKE 'demo-%';

UPDATE platform_settings SET value_text = '0' WHERE setting_key = 'demo_data_present';

COMMIT;
