# Saveers backend — cPanel installation guide

This package contains the **new, independent Saveers database and public catalog
service**. It is completely separate from the current hosted backend that the
Saveers website still uses. Installing it changes nothing about the live site.

---

## 1. Requirements

| Item | Minimum | Recommended |
|---|---|---|
| PHP | 8.1 | 8.2 or 8.3 |
| PHP extensions | `pdo`, `pdo_mysql`, `json`, `mbstring` | same |
| MySQL | 8.0 | 8.0 |
| MariaDB (alternative) | 10.5 | 10.6 |
| Apache modules | `mod_rewrite` | `mod_rewrite`, `mod_headers` |

Composer is **not** required — the package uses its own small autoloader.

---

## 2. What goes where

```
/home/USER/
├── saveers_app/            <-- OUTSIDE public_html. Never web-accessible.
│   ├── config/.env         <-- created by you, from .env.example
│   ├── src/
│   ├── migrations/
│   ├── seeds/
│   ├── cron/
│   ├── tests/
│   └── storage/logs/       <-- created automatically, keep outside public_html
└── public_html/
    └── api/                <-- ONLY these files are public
        ├── index.php
        ├── .htaccess
        └── assets/demo/*.svg
```

Upload `server/saveers_app/` to `/home/USER/saveers_app` and the contents of
`server/public_api/` to `/home/USER/public_html/api`.

---

## 3. Create the database

1. cPanel → **MySQL® Databases**.
2. Create a database, e.g. `saveers` (cPanel prefixes it: `USER_saveers`).
3. Create a database user, e.g. `USER_saveers`, with a long random password.
4. Add the user to the database with **ALL PRIVILEGES**.
5. Record the names — the password goes only into `.env`, never into any file
   in `public_html` and never into version control.

---

## 4. Import the schema and seed data

cPanel → **phpMyAdmin** → select the database → **Import**, in this order:

1. `saveers_app/migrations/001_schema.sql`
2. `saveers_app/seeds/001_platform_settings.sql`  *(required — fee settings)*
3. `saveers_app/seeds/002_sample_data.sql`  *(optional demonstration data)*

Or over SSH:

```bash
mysql -u USER_saveers -p USER_saveers < ~/saveers_app/migrations/001_schema.sql
mysql -u USER_saveers -p USER_saveers < ~/saveers_app/seeds/001_platform_settings.sql
mysql -u USER_saveers -p USER_saveers < ~/saveers_app/seeds/002_sample_data.sql
```

---

## 5. Create the `.env` file

```bash
cp ~/saveers_app/config/.env.example ~/saveers_app/config/.env
nano ~/saveers_app/config/.env
```

Set at minimum: `APP_ENV=production`, `APP_DEBUG=false`, `DB_NAME`, `DB_USER`,
`DB_PASS`, and `CORS_ALLOWED_ORIGINS` (the exact site origin, e.g.
`https://www.saveers.com`). Leave the Stripe, mail and JWT entries commented
out — those features are not implemented yet.

---

## 6. File permissions

```bash
chmod 750 ~/saveers_app
chmod 640 ~/saveers_app/config/.env
find ~/saveers_app -type d -exec chmod 750 {} \;
find ~/saveers_app -type f -name '*.php' -exec chmod 640 {} \;
mkdir -p ~/saveers_app/storage/logs && chmod 750 ~/saveers_app/storage/logs
chmod 644 ~/public_html/api/index.php ~/public_html/api/.htaccess
```

CloudLinux/CageFS keeps each account isolated; no directory outside the account
is referenced. Never set 777 on anything.

---

## 7. Test the service

```bash
curl -s https://www.example.com/api/health
```

Expected: `{"success":true,"data":{"status":"ok", ...}}`

Then the catalog endpoints:

```bash
curl -s "https://www.example.com/api/categories"
curl -s "https://www.example.com/api/territories"
curl -s "https://www.example.com/api/deals?per_page=5"
curl -s "https://www.example.com/api/deals?q=massage"
curl -s "https://www.example.com/api/deals?q=lantern%20row"        # merchant name
curl -s "https://www.example.com/api/deals?category=restaurants&sort=price_low"
curl -s "https://www.example.com/api/deals?min_price=1&max_price=5&min_rating=4"
curl -s "https://www.example.com/api/deals/lantern-row-hearth-dinner-for-two"
curl -s "https://www.example.com/api/merchants/pebble-and-pine-spa/deals"
```

Verify the fee engine on the server:

```bash
php ~/saveers_app/tests/run_tests.php
```

If Cloudflare is proxying the domain, add a cache rule that bypasses cache for
`/api/*` while testing.

---

## 8. Removing the demonstration data

```bash
mysql -u USER_saveers -p USER_saveers < ~/saveers_app/seeds/999_remove_demo_data.sql
```

This removes every demo merchant, deal, image, review, territory and demo user,
and sets `demo_data_present` to `0`. It refuses to delete any deal that was ever
ordered, so payment records are never orphaned. Take a backup first.

---

## 9. Backups

- cPanel → **Backup** → *Download a MySQL Database Backup* before every import.
- Or on the command line:
  `mysqldump -u USER_saveers -p --single-transaction USER_saveers > ~/backups/saveers_$(date -u +%F).sql`
- Keep backups **outside** `public_html`.
- Back up `config/.env` separately and privately — it holds the database password.

---

## 10. Rollback

This installation is additive and isolated. The Saveers website is still served
by its current backend and does not know this API exists.

To roll back completely:

1. Delete `public_html/api/` (the API disappears; the website is unaffected).
2. Drop the new database in cPanel → MySQL Databases.
3. Delete `/home/USER/saveers_app`.

Nothing in the live site's configuration is touched at any point, so no rollback
step involves the existing site.

---

## 11. Not implemented yet (deliberate)

The following are **pending** and are not faked anywhere in this package:

- authentication, sessions and password handling
- CSRF protection
- role and territory permission enforcement
- any write endpoint (orders, vouchers, reviews, merchant or admin actions)
- payment processing and Stripe integration
- email delivery
- scheduled cron activation

The database schema is already shaped for all of them.
