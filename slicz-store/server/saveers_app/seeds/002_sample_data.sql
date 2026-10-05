-- ===========================================================================
-- SAVEERS DEMONSTRATION SEED DATA — ENTIRELY ORIGINAL AND FICTIONAL
-- Nothing here is copied from any previous backend. No real customers,
-- no real merchants, no real orders, vouchers, payments or images.
-- Every deal row is flagged is_demo = 1 so it can be removed cleanly with
-- seeds/999_remove_demo_data.sql.
-- ===========================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- --------------------------------------------------------------- territories
INSERT INTO territories (slug, name, region, country_code, timezone, latitude, longitude, is_active) VALUES
  ('demo-riverbend',  'Riverbend',  'Demo Region', 'US', 'America/Chicago',  30.267200, -97.743100, 1),
  ('demo-northgate',  'Northgate',  'Demo Region', 'US', 'America/Chicago',  30.402000, -97.720000, 1),
  ('demo-harborview', 'Harborview', 'Demo Region', 'US', 'America/New_York', 39.283300, -76.612900, 1);

-- --------------------------------------------------------------- categories
INSERT INTO categories (slug, name, description, icon, sort_order, is_active) VALUES
  ('restaurants',  'Restaurants',       'Dining, cafes and takeout',        'utensils', 10, 1),
  ('beauty-spa',   'Beauty & Spa',      'Salon, spa and grooming',          'sparkles', 20, 1),
  ('activities',   'Activities',        'Things to do and experiences',     'ticket',   30, 1),
  ('home-services','Home Services',     'Cleaning, repairs and lawn care',  'wrench',   40, 1),
  ('fitness',      'Health & Fitness',  'Gyms, studios and wellness',       'heart',    50, 1),
  ('automotive',   'Automotive',        'Car care and detailing',           'car',      60, 1);

-- --------------------------------------------------------------- demo users
-- Password hashes are intentionally NULL. Authentication is not implemented yet.
INSERT INTO users (uuid, email, full_name, status) VALUES
  ('11111111-1111-4111-8111-000000000001', 'demo.superadmin@saveers.invalid',  'Demo Super Admin',        'active'),
  ('11111111-1111-4111-8111-000000000002', 'demo.owner.riverbend@saveers.invalid', 'Demo Territory Owner', 'active'),
  ('11111111-1111-4111-8111-000000000003', 'demo.merchant1@saveers.invalid',   'Demo Merchant Owner One',  'active'),
  ('11111111-1111-4111-8111-000000000004', 'demo.merchant2@saveers.invalid',   'Demo Merchant Owner Two',  'active'),
  ('11111111-1111-4111-8111-000000000005', 'demo.staff1@saveers.invalid',      'Demo Merchant Staff',      'active');

INSERT INTO user_roles (user_id, role)
SELECT id, 'super_admin'     FROM users WHERE email = 'demo.superadmin@saveers.invalid';
INSERT INTO user_roles (user_id, role)
SELECT id, 'territory_owner' FROM users WHERE email = 'demo.owner.riverbend@saveers.invalid';
INSERT INTO user_roles (user_id, role)
SELECT id, 'merchant_owner'  FROM users WHERE email IN ('demo.merchant1@saveers.invalid','demo.merchant2@saveers.invalid');
INSERT INTO user_roles (user_id, role)
SELECT id, 'merchant_staff'  FROM users WHERE email = 'demo.staff1@saveers.invalid';

INSERT INTO territory_owners (territory_id, user_id, revenue_share, is_primary)
SELECT t.id, u.id, 10.00, 1
FROM territories t, users u
WHERE t.slug = 'demo-riverbend' AND u.email = 'demo.owner.riverbend@saveers.invalid';

-- --------------------------------------------------------------- merchants
INSERT INTO merchants (uuid, owner_user_id, territory_id, slug, name, tagline, description, logo_path, hero_image_path, website_url, public_phone, public_email, status, rating_avg, rating_count)
SELECT '22222222-2222-4222-8222-000000000001',
       (SELECT id FROM users WHERE email='demo.merchant1@saveers.invalid'),
       (SELECT id FROM territories WHERE slug='demo-riverbend'),
       'lantern-row-kitchen', 'Lantern Row Kitchen', 'Seasonal plates, slow evenings',
       'A fictional neighbourhood kitchen created for demonstration purposes only. Small plates, open hearth, rotating seasonal menu.',
       '/assets/demo/merchant-placeholder.svg', '/assets/demo/deal-placeholder.svg',
       NULL, '555-0101', 'hello@lanternrow.invalid', 'approved', 4.60, 38
UNION ALL SELECT '22222222-2222-4222-8222-000000000002',
       (SELECT id FROM users WHERE email='demo.merchant1@saveers.invalid'),
       (SELECT id FROM territories WHERE slug='demo-northgate'),
       'pebble-and-pine-spa', 'Pebble & Pine Spa', 'Quiet hours, warm stones',
       'A fictional day spa created for demonstration purposes only. Massage, facials and quiet-room packages.',
       '/assets/demo/merchant-placeholder.svg', '/assets/demo/deal-placeholder.svg',
       NULL, '555-0102', 'hello@pebbleandpine.invalid', 'approved', 4.80, 52
UNION ALL SELECT '22222222-2222-4222-8222-000000000003',
       (SELECT id FROM users WHERE email='demo.merchant2@saveers.invalid'),
       (SELECT id FROM territories WHERE slug='demo-riverbend'),
       'copperline-auto-care', 'Copperline Auto Care', 'Clean car, honest price',
       'A fictional auto detailing shop created for demonstration purposes only. Interior, exterior and ceramic packages.',
       '/assets/demo/merchant-placeholder.svg', '/assets/demo/deal-placeholder.svg',
       NULL, '555-0103', 'hello@copperlineauto.invalid', 'approved', 4.30, 21
UNION ALL SELECT '22222222-2222-4222-8222-000000000004',
       (SELECT id FROM users WHERE email='demo.merchant2@saveers.invalid'),
       (SELECT id FROM territories WHERE slug='demo-harborview'),
       'tidewater-climbing-club', 'Tidewater Climbing Club', 'Up is the only direction',
       'A fictional indoor climbing gym created for demonstration purposes only. Day passes, intro courses and gear rental.',
       '/assets/demo/merchant-placeholder.svg', '/assets/demo/deal-placeholder.svg',
       NULL, '555-0104', 'hello@tidewaterclimb.invalid', 'approved', 4.70, 44
UNION ALL SELECT '22222222-2222-4222-8222-000000000005',
       (SELECT id FROM users WHERE email='demo.merchant1@saveers.invalid'),
       (SELECT id FROM territories WHERE slug='demo-northgate'),
       'brightleaf-home-crew', 'Brightleaf Home Crew', 'Tidy house, easy week',
       'A fictional home services company created for demonstration purposes only. Deep cleans, gutter clearing and lawn work.',
       '/assets/demo/merchant-placeholder.svg', '/assets/demo/deal-placeholder.svg',
       NULL, '555-0105', 'hello@brightleafcrew.invalid', 'approved', 4.40, 17
UNION ALL SELECT '22222222-2222-4222-8222-000000000006',
       (SELECT id FROM users WHERE email='demo.merchant2@saveers.invalid'),
       (SELECT id FROM territories WHERE slug='demo-harborview'),
       'salt-and-stone-barbers', 'Salt & Stone Barbers', 'Sharp lines since never',
       'A fictional barbershop created for demonstration purposes only. Cuts, hot towel shaves and beard work.',
       '/assets/demo/merchant-placeholder.svg', '/assets/demo/deal-placeholder.svg',
       NULL, '555-0106', 'hello@saltandstonebarbers.invalid', 'approved', 4.90, 63;

-- ------------------------------------------------------- merchant locations
INSERT INTO merchant_locations (merchant_id, territory_id, label, neighborhood, address_line1, city, state, postal_code, latitude, longitude, is_primary, is_active)
SELECT m.id, m.territory_id, 'Main location', v.hood, v.addr, v.city, v.state, v.zip, v.lat, v.lng, 1, 1
FROM merchants m
JOIN (
  SELECT 'lantern-row-kitchen'     AS slug, 'Riverbend East'  AS hood, '118 Demo Lantern Row' AS addr, 'Riverbend'  AS city, 'TX' AS state, '73301' AS zip, 30.264000 AS lat, -97.740000 AS lng
  UNION ALL SELECT 'pebble-and-pine-spa',     'Northgate Green', '2204 Demo Pine Way',  'Northgate',  'TX', '73302', 30.404000, -97.718000
  UNION ALL SELECT 'copperline-auto-care',    'Riverbend South', '55 Demo Copper Lane', 'Riverbend',  'TX', '73301', 30.258000, -97.752000
  UNION ALL SELECT 'tidewater-climbing-club', 'Harbor District', '9 Demo Tidewater Ave','Harborview', 'MD', '21201', 39.286000, -76.614000
  UNION ALL SELECT 'brightleaf-home-crew',    'Northgate Green', '77 Demo Brightleaf Rd','Northgate', 'TX', '73302', 30.399000, -97.722000
  UNION ALL SELECT 'salt-and-stone-barbers',  'Harbor District', '3 Demo Stone Court',  'Harborview', 'MD', '21201', 39.281000, -76.610000
) v ON v.slug = m.slug;

INSERT INTO merchant_staff (merchant_id, user_id, staff_role, can_redeem, can_edit_deals, can_view_reports)
SELECT m.id, u.id, 'redeemer', 1, 0, 0
FROM merchants m, users u
WHERE m.slug = 'lantern-row-kitchen' AND u.email = 'demo.staff1@saveers.invalid';

-- --------------------------------------------------------------------- deals
-- claim_price is what Saveers charges (plus processing fee).
-- offer_price is paid directly to the merchant at redemption.
INSERT INTO deals (
  uuid, merchant_id, location_id, territory_id, category_id, slug, title, tagline, description, fine_print,
  claim_price, claim_price_cents, offer_price, regular_price, discount_percent,
  status, starts_at, ends_at, inventory_total, max_per_customer, hero_image_path,
  rating_avg, rating_count, is_featured, is_demo
)
SELECT
  d.uuid,
  m.id,
  (SELECT id FROM merchant_locations l WHERE l.merchant_id = m.id LIMIT 1),
  m.territory_id,
  c.id,
  d.slug, d.title, d.tagline, d.description,
  'Demonstration offer. One coupon per visit. The discounted price is paid to the merchant at redemption.',
  d.claim_price, ROUND(d.claim_price * 100), d.offer_price, d.regular_price,
  ROUND((1 - (d.offer_price / NULLIF(d.regular_price,0))) * 100),
  d.status,
  CASE d.status WHEN 'scheduled' THEN UTC_TIMESTAMP() + INTERVAL 21 DAY ELSE UTC_TIMESTAMP() - INTERVAL 7 DAY END,
  CASE d.status WHEN 'expired'   THEN UTC_TIMESTAMP() - INTERVAL 2 DAY
                WHEN 'scheduled' THEN UTC_TIMESTAMP() + INTERVAL 80 DAY
                WHEN 'draft'     THEN NULL
                ELSE UTC_TIMESTAMP() + INTERVAL 60 DAY END,
  d.inventory, 2, '/assets/demo/deal-placeholder.svg',
  d.rating, d.rating_count, d.featured, 1
FROM (
  SELECT '33333333-3333-4333-8333-000000000001' AS uuid, 'lantern-row-kitchen' AS mslug, 'restaurants' AS cslug, 'lantern-row-hearth-dinner-for-two' AS slug,
         'Hearth Dinner for Two at Lantern Row Kitchen' AS title, 'Four courses, one fire' AS tagline,
         'A demonstration offer: a four-course hearth dinner for two guests, including a shared starter and dessert.' AS description,
         1.00 AS claim_price, 39.00 AS offer_price, 78.00 AS regular_price, 'active' AS status, 200 AS inventory, 4.60 AS rating, 24 AS rating_count, 1 AS featured
  UNION ALL SELECT '33333333-3333-4333-8333-000000000002','lantern-row-kitchen','restaurants','lantern-row-weekday-lunch-plate',
         'Weekday Lunch Plate at Lantern Row Kitchen','Midday, sorted',
         'A demonstration offer: one seasonal lunch plate with a house drink, available on weekdays.',
         1.00, 9.00, 18.00, 'active', 400, 4.50, 31, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000003','pebble-and-pine-spa','beauty-spa','pebble-pine-sixty-minute-massage',
         'Sixty-Minute Massage at Pebble & Pine Spa','An hour that is actually an hour',
         'A demonstration offer: one sixty-minute full-body massage with quiet-room access before and after.',
         5.00, 55.00, 120.00, 'active', 120, 4.80, 40, 1
  UNION ALL SELECT '33333333-3333-4333-8333-000000000004','pebble-and-pine-spa','beauty-spa','pebble-pine-signature-facial',
         'Signature Facial at Pebble & Pine Spa','Skin, reset',
         'A demonstration offer: a signature facial with cleanse, exfoliation and finishing mask.',
         2.00, 44.00, 95.00, 'active', 90, 4.70, 19, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000005','copperline-auto-care','automotive','copperline-full-interior-detail',
         'Full Interior Detail at Copperline Auto Care','Like the crumbs never happened',
         'A demonstration offer: a full interior detail including vacuum, steam clean and trim conditioning.',
         5.00, 69.00, 150.00, 'active', 60, 4.30, 12, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000006','copperline-auto-care','automotive','copperline-express-wash-and-wax',
         'Express Wash and Wax at Copperline Auto Care','Twenty minutes, big difference',
         'A demonstration offer: an express exterior wash with hand-applied spray wax.',
         1.00, 15.00, 32.00, 'active', 300, 4.20, 9, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000007','tidewater-climbing-club','activities','tidewater-day-pass-with-gear',
         'Climbing Day Pass with Gear at Tidewater Climbing Club','Shoes included, courage not',
         'A demonstration offer: a full-day climbing pass including shoe and harness rental.',
         2.00, 19.00, 42.00, 'active', 250, 4.70, 28, 1
  UNION ALL SELECT '33333333-3333-4333-8333-000000000008','tidewater-climbing-club','activities','tidewater-intro-to-belay-course',
         'Intro to Belay Course at Tidewater Climbing Club','Learn to hold the rope',
         'A demonstration offer: a two-hour introductory belay course for up to two people.',
         10.00, 59.00, 140.00, 'active', 40, 4.90, 11, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000009','brightleaf-home-crew','home-services','brightleaf-deep-clean-three-rooms',
         'Deep Clean for Three Rooms by Brightleaf Home Crew','Corners included',
         'A demonstration offer: a deep clean covering three rooms, with kitchen and bathroom detail work.',
         10.00, 119.00, 260.00, 'active', 50, 4.40, 8, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000010','brightleaf-home-crew','home-services','brightleaf-seasonal-gutter-clearing',
         'Seasonal Gutter Clearing by Brightleaf Home Crew','Before the next storm',
         'A demonstration offer: single-storey gutter clearing and downspout flush for one property.',
         5.00, 79.00, 165.00, 'scheduled', 80, 0.00, 0, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000011','salt-and-stone-barbers','beauty-spa','salt-stone-cut-and-hot-towel-shave',
         'Cut and Hot Towel Shave at Salt & Stone Barbers','The full chair',
         'A demonstration offer: a precision cut followed by a traditional hot towel straight-razor shave.',
         2.00, 29.00, 65.00, 'expired', 150, 4.90, 33, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000012','salt-and-stone-barbers','fitness','salt-stone-beard-shaping-package',
         'Beard Shaping Package at Salt & Stone Barbers','Tidy, not tamed',
         'A demonstration offer: beard shaping, line-up and conditioning treatment.',
         1.00, 17.00, 38.00, 'draft', 100, 0.00, 0, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000013','lantern-row-kitchen','restaurants','lantern-row-sunday-brunch-board',
         'Sunday Brunch Board at Lantern Row Kitchen','Share it or do not',
         'A demonstration offer: a shared brunch board for two with pastries, eggs and seasonal fruit.',
         2.00, 27.00, 58.00, 'active', 180, 4.60, 22, 0
  UNION ALL SELECT '33333333-3333-4333-8333-000000000014','tidewater-climbing-club','fitness','tidewater-monthly-fitness-pass',
         'Monthly Fitness Pass at Tidewater Climbing Club','Thirty days of excuses removed',
         'A demonstration offer: one month of gym-floor and fitness-class access.',
         10.00, 49.00, 110.00, 'active', 70, 4.50, 14, 0
) d
JOIN merchants  m ON m.slug = d.mslug
JOIN categories c ON c.slug = d.cslug;

-- Deal images (local placeholder assets only — nothing hotlinked or copied)
INSERT INTO deal_images (deal_id, path, alt_text, sort_order)
SELECT id, '/assets/demo/deal-placeholder.svg', CONCAT('Demonstration image for ', title), 0 FROM deals WHERE is_demo = 1;

-- A weekday-only schedule example
INSERT INTO deal_schedules (deal_id, day_of_week, start_time, end_time)
SELECT d.id, dow.n, '11:00:00', '15:00:00'
FROM deals d JOIN (SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5) dow
WHERE d.slug = 'lantern-row-weekday-lunch-plate';

-- Published demonstration reviews (fictional authors, no customer accounts)
INSERT INTO reviews (deal_id, merchant_id, rating, title, body, author_name, status)
SELECT d.id, d.merchant_id, 5, 'Demonstration review', 'Sample review text created for demonstration purposes only.', 'Demo Guest', 'published'
FROM deals d WHERE d.is_demo = 1 AND d.status = 'active';
