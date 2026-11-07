# SLICZ isolated authentication test package

Branch: `feat/fresh-database-foundation`. Do not deploy to production.

## Current implementation scope
- Server-only MariaDB pool, explicitly using utf8mb4.
- Same-origin `/api/auth` GET (current session), POST (register/login), DELETE (logout).
- Passwords use Node's built-in scrypt; sessions use random opaque tokens, store only SHA-256 token hashes, expire after 14 days, and are revocable.
- Cookie is HttpOnly, SameSite=Lax, Secure when NODE_ENV=production.
- Registration normalizes email and handles duplicate-key races.
- No email verification, password reset, rate limiting, account lockout, admin bootstrap, payment, or seller authorization is implemented in this milestone. Do not treat this as production-ready until these controls are added and reviewed.

## Dependency
The source imports `mysql2/promise`. The package manifest/lockfile update is not yet complete; install and lock the exact mysql2 version from the app root before running. Do not deploy until `bun install --frozen-lockfile` succeeds.

## cPanel setup
1. In cPanel > Setup Node.js App, create/use a **separate test application**. Do not change the live SLICZ app or its `app.cjs`.
2. Set application root to a new isolated directory, e.g. `/home/xsprnnco/slicz-auth-test`. Keep the production app root `/home/xsprnnco/slicz-app` unchanged.
3. Select Node.js 22.23.4.
4. Upload/extract this branch's `slicz-store` project into the test directory, preserving its package files and source layout.
5. Set server-side environment variables in the Node app panel:
   - `SLICZ_DB_HOST`: Namecheap database host (confirm with hosting panel/support; do not assume).
   - `SLICZ_DB_PORT`: database port (normally 3306; confirm).
   - `SLICZ_DB_NAME`: `xsprnnco_slicz_test` (full cPanel name).
   - `SLICZ_DB_USER`: `xsprnnco_craig` (full cPanel name).
   - `SLICZ_DB_PASSWORD`: the password already saved privately.
   - `SLICZ_SESSION_SECRET`: generate at least 32 random bytes; keep server-only. Current opaque DB-backed sessions do not consume this variable; retain it for the next signed-token/CSRF enhancement rather than believing it currently protects sessions.
   - `NODE_ENV`: `production` for the HTTPS test host.
6. Runtime DB user should retain only SELECT, INSERT, UPDATE, DELETE on this test DB. No DDL or global privileges.
7. Install dependencies using the package manager after its lockfile is complete. Build using the repository's documented build script. Start only the isolated test application.
8. Verify `GET /api/auth` returns `{"user":null}` before registration.
9. Test registration, duplicate registration, login success/failure, session persistence, logout, and replay of revoked cookie. Also test expiry by setting a test session expiry in the isolated database only.
10. Never use Saveers DB. Do not copy secrets into Git, browser-exposed VITE variables, or chat.

## Blocked checks
- mysql2 exact pin and Bun lockfile generation: blocked pending Bun package resolution; do not run with an unlocked dependency.
- Typecheck/build/lint and Bun tests: not run in this environment.
- Live MariaDB connection and end-to-end auth tests: blocked until non-secret host/port and server environment variables are configured in the isolated cPanel app.
- Rate limiting, email verification, CSRF hardening beyond same-origin Origin checking, and production security review remain required before production use.
