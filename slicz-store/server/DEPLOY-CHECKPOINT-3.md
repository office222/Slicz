# Saveers staging backend — deployment handoff (Independent Checkpoint #3)

Upload-ready PHP/MySQL package for the **staging** merchant-import system.
Nothing in this checkpoint has been deployed, published or connected to the
live storefront. The Saveers site continues to read the existing hosted
(SuperCool) backend exactly as before.

---

## 1. What goes where

Two destinations. Only the second one is web-served.

```
/home/<cpanel-account>/saveers_app/            <-- OUTSIDE public_html
├── .htaccess                                  (deny-all safety net)
├── composer.json
├── config/
│   ├── .env.example                           (placeholders only)
│   ├── .env                                   (YOU create this on the server)
│   └── bootstrap.php
├── migrations/
│   ├── 001_schema.sql
│   └── 002_merchant_import.sql
├── scripts/
│   ├── migrate.php
│   ├── test-connection.php
│   └── make-admin-hash.php
├── seeds/                                     (optional fictional sample data)
├── src/
│   ├── Auth.php  Config.php  Csrf.php  Database.php  Kernel.php  RateLimiter.php
│   ├── autoload.php
│   ├── Controllers/  Http/  Repositories/  Support/
│   └── Services/
│       ├── FeeCalculator.php
│       ├── ImportPipeline.php
│       ├── MerchantImportService.php
│       └── SettingsService.php
├── tests/
└── storage/logs/                              (chmod 750, never web-served)

/home/<cpanel-account>/public_html/saveers-staging/
├── .htaccess
└── api/
    ├── _init.php
    ├── app-path.example.php
    ├── health.php
    ├── auth/      login.php  logout.php  session.php
    ├── admin/     import-preview.php  import-dry-run.php  import-commit.php
    │              import-batches.php   import-records.php  approve-record.php
    │              reject-record.php    batch-approve.php   claims.php
    └── public/    submit-claim.php  unclaimed-listing.php
```

The cPanel account name is never hardcoded. `api/_init.php` finds the private
directory in this order: `SAVEERS_APP_PATH` environment variable → optional
`api/app-path.php` → `<document root parent>/saveers_app`.

---

## 2. Upload steps (cPanel File Manager)

1. Log in to cPanel → **File Manager**.
2. Go to the account home directory (the folder that *contains* `public_html`).
3. Upload `saveers_app.zip` there and **Extract**. You should now have
   `/home/<account>/saveers_app/`.
4. Go into `public_html`, create the folder **`saveers-staging`**.
5. Upload `saveers-staging.zip` into it and **Extract**.
6. Permissions: folders `755`, files `644`, `saveers_app/storage/logs` `750`.
7. If `saveers_app` is not directly above the document root, copy
   `api/app-path.example.php` to `api/app-path.php` and set the absolute path.
8. Check PHP is 8.1 or newer: cPanel → **MultiPHP Manager**.

---

## 3. Create the private .env

Never paste the database password into chat, code, a ticket or a browser.

1. File Manager → `saveers_app/config/` → enable **Show hidden files**.
2. Copy `.env.example` to `.env` and edit it.
3. Fill in `APP_URL`, `CORS_ALLOWED_ORIGINS` and `DB_PASSWORD`.
4. Leave `DB_NAME` / `DB_USER` as `saveers_discount`.
5. Set permissions on `.env` to **600** (owner read/write only).

```
APP_ENV=staging
APP_URL=https://your-staging-host
DB_HOST=localhost
DB_PORT=3306
DB_NAME=saveers_discount
DB_USER=saveers_discount
DB_PASSWORD=<typed privately on the server>
ADMIN_PASSWORD_HASH=<generated in step 4>
SESSION_COOKIE_NAME=saveers_stage_admin
CORS_ALLOWED_ORIGINS=https://your-staging-host
```

---

## 4. Generate ADMIN_PASSWORD_HASH safely

cPanel → **Terminal** (or SSH):

```bash
cd ~/saveers_app
php scripts/make-admin-hash.php
```

The password is typed at a hidden prompt, so it never reaches shell history or
the process list. Only the hash is printed — paste that one line into `.env`.
No plaintext password is ever stored, and a plaintext value placed in
`ADMIN_PASSWORD_HASH` is refused by the login code.

No terminal access? Create a one-off file `public_html/saveers-staging/hash.php`
containing `<?php echo password_hash($_GET['p'], PASSWORD_DEFAULT);`, load it
once over HTTPS, copy the hash, then **delete the file immediately**.

---

## 5. Connection test

```bash
cd ~/saveers_app
php scripts/test-connection.php
```

Prints the environment, database name, table count and whether the admin hash
is configured. It never prints the password or the DSN.

Or, in a browser: `https://your-staging-host/saveers-staging/api/health.php`

---

## 6. Run the migrations

```bash
cd ~/saveers_app
php scripts/migrate.php --status     # shows pending files, changes nothing
php scripts/migrate.php --run        # applies them, records schema_migrations
```

The runner is idempotent and **refuses to run** when: required settings are
missing or still placeholders, the connection fails, the connected database is
not `saveers_discount`, the environment is not `staging`, or a migration file
contains a destructive statement (`DROP`, `TRUNCATE`).

No terminal? cPanel → **Cron Jobs** → add a one-time job
`cd ~/saveers_app && php scripts/migrate.php --run >> ~/saveers_app/storage/logs/migrate.log 2>&1`,
run it once, read the log, then **delete the cron job**. Alternatively import
`migrations/001_schema.sql` then `002_merchant_import.sql` through
**phpMyAdmin** and insert the two filenames into `schema_migrations` by hand.

---

## 7. Rollback

Before anything: cPanel → **Backup** → download a full `saveers_discount` dump.

- Migration failed part way: the file is *not* recorded as applied. Restore the
  dump through phpMyAdmin, fix the cause, re-run.
- Undo the whole staging database: drop and recreate `saveers_discount` in
  cPanel → MySQL Databases, re-grant the user, then re-run the migrations.
- Undo the API only: delete `public_html/saveers-staging/`. The private
  `saveers_app` folder is inert without it.
- The live storefront is unaffected in every case: it never reads this database.

---

## 8. Security checklist (confirm each one after uploading)

- [ ] `https://host/saveers-staging/../saveers_app/config/.env` → 403/404, never file contents
- [ ] `https://host/saveers_app/config/.env` → 404 (the folder is outside public_html)
- [ ] `https://host/saveers-staging/api/_init.php` → 403
- [ ] `https://host/saveers-staging/api/app-path.php` → 403
- [ ] `https://host/saveers-staging/api/` → no directory listing
- [ ] `https://host/saveers-staging/api/admin/import-batches.php` → 401 while signed out
- [ ] A POST to any admin endpoint without the CSRF header → 403
- [ ] `.sql`, `.md`, `.log` files anywhere under the staging folder → denied
- [ ] `saveers_app/storage/logs/api.log` is not reachable over HTTP
- [ ] `.env` permissions are 600 and its owner is the hosting account
- [ ] PHP error display is off (`health.php` shows no paths on failure)

---

## 9. Turning the frontend on (NOT part of this checkpoint)

The Saveers app defaults to the local browser-storage demonstration. After the
package is uploaded, `.env` exists and the migrations succeed, the API mode is
enabled by setting:

```
VITE_SAVEERS_STAGING_MODE=api
VITE_SAVEERS_STAGING_API_URL=https://your-staging-host/saveers-staging/api
```

Without an explicit API address the app always falls back to `local`.

---

## 10. Fee rule (unchanged, not activated)

Processing fee = **$0.61 + 4%** of the coupon claim price.
$1 → $0.65 / $1.65 · $2 → $0.69 / $2.69 · $5 → $0.81 / $5.81 · $10 → $1.01 / $11.01.
The discounted offer price is paid directly to the merchant at redemption.
Checkout is untouched and remains inactive in this checkpoint.
