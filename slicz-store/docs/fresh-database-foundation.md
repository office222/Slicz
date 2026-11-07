# SLICZ fresh database foundation

## Repository baseline
- Repository: `office222/Slicz`
- Baseline branch: `main`
- Baseline commit: `9d7ec84c9241e32fa304281f10e030d672908064` (`Initial upload`, 2026-10-05)
- Working branch: `feat/fresh-database-foundation`
- Application root: `slicz-store/`

## Current source observations
- The checked-in app has no `src/lib/databaseConfig.ts`; that file was described in the source ZIP handoff but is not present in this repository tree.
- `src/lib/db.ts` creates a Supabase client using a hard-coded Databasepad URL and anonymous key.
- `src/lib/rest.ts` hard-codes the same host and key for REST calls; authenticated requests take a bearer token from the browser Supabase session.
- `src/lib/invoke.ts` calls Databasepad hosted functions through `db.functions.invoke()`.
- `src/contexts/ShopContext.tsx` expects Supabase `Session` and `User`, persists a localStorage cart under `slicz.cart.v1`, and calls the inherited deals API for favorites and commission.
- `AuthPanel.tsx` directly uses Supabase sign-up and password sign-in.
- `Account.tsx` directly calls Supabase profile metadata update and reads inherited vouchers/orders.
- `Checkout.tsx` explicitly labels itself a demonstration; it performs browser-side sample discount, shipping, and tax calculations and has no payment submission.
- `SellerDashboardDemo.tsx` uses sample metrics. Photo Studio and POD/Fulfillment have demo panels; other tabs render the sample Overview panel. Header actions have no handlers.
- `src/server.ts` is currently an SSR wrapper; it does not expose an application database/auth API.
- The checked-in `package.json` includes `@supabase/supabase-js`, React 19, TanStack Start, Vite 8 and Nitro. Do not remove Supabase package until all call sites and compatibility decisions are resolved.

## Important source mismatch
The supplied source ZIP handoff describes `databaseConfig.ts` with Vite environment overrides. That file is not in the inspected GitHub baseline. The current repository's `db.ts` and `rest.ts` instead hardcode the legacy Databasepad URL/key. The ZIP also predates newer work; compare it against the live working copy before importing any changes.

## Initial database migration
`database/migrations/0001_slicz_core.sql` creates a clean MySQL 8+ foundation for local users/sessions, platform roles, stores/memberships, products/images/variants, favorites, physical orders/items, product reviews and user settings. It is a proposed schema, not an existing schema extraction. It must only be applied to a new empty SLICZ database and never to Saveers.

## Security and implementation rules
- MySQL credentials and session signing secrets remain server-only.
- Passwords are hashed using a modern password-hashing library (Argon2id preferred); raw passwords and raw session tokens are never stored.
- Browser sessions use opaque random tokens in HttpOnly, Secure (production), SameSite cookies; database stores only a SHA-256 token hash. Logout revokes the row and clears the cookie.
- Every private query derives the user identity from the validated server session. Never accept owner/user IDs from the browser as authority.
- Platform-admin grants are separate from store membership. No public first-user admin claim route.
- Seller ownership is checked in server code for every store/product mutation and private read.
- Order creation and line insertion run in one transaction; totals are recomputed from database prices. No paid status without verified payment-provider confirmation.
- No payment, recurring subscription, fulfillment, or storage-provider integration is activated by this migration.
- Preserve the cart key and option identity in the browser until the cart is migrated deliberately; line identity must include product/deal ID, size, color, personalization and coupon label.

## Legacy API disposition (initial)
- Replace: browser Databasepad REST in `rest.ts` with same-origin authenticated server endpoints, after the full call-site inventory is complete.
- Replace: direct `db.auth.*` in `AuthPanel.tsx`, `ShopContext.tsx`, and `Account.tsx` with the new server auth contract.
- Replace: `db.functions.invoke()` in `invoke.ts` with same-origin server routes for each retained operation.
- Retain temporarily: `dealsApi.ts` only as a compatibility inventory; no blind port of merchant/deal/voucher tables into the new physical-product schema.
- Remove only after replacement and tests: legacy Supabase client dependency and Databasepad constants.
- Resolve separately: inherited 0.3 commission fallback. It is not approved SLICZ pricing and is not copied into the new schema.

## Not yet verified
- Full server-function implementations and all RPC/edge-function behavior.
- Complete call-site inventory, including every `dealsApi.ts` operation.
- Newer Rendobar source: **not located; existence unconfirmed**. Do not block database/auth work while searching. The reported Namecheap key is configuration only and remains unverified.
- Namecheap MySQL version, database/user credentials, and hosting runtime constraints.
- Email delivery provider/configuration for verification and password recovery.
- Intended subscription plans/entitlements.
- Payment provider and webhook requirements.
- Product image storage provider/bucket replacement for legacy `deal-photos`.

## First milestone sequence
1. Confirm hosting/runtime constraints and obtain a current source snapshot for comparison.
2. Complete call-site and auth/session contract inventory.
3. Implement server-only MySQL connection/configuration and health/readiness endpoint.
4. Implement signup/login/session/current-user/logout/profile endpoints with rate limits and CSRF/origin protections.
5. Wire frontend auth and remove direct browser Databasepad dependency.
6. Add controlled owner bootstrap through a one-time server-only command/secret, not a public claim endpoint.
7. Implement seller store/product/settings endpoints and ownership tests.
8. Wire public catalog to published products only.
9. Leave physical checkout disabled until a payment provider is explicitly selected and verified webhooks exist.
10. Build, test, produce preview, and obtain Craig's approval before production deployment.


## Rendobar / Namecheap deployment note (2026-11-07)
- User reports the Namecheap Node environment-variable name is exactly `Rendobar API Keys`. Do not record or request its secret value in Git, chat, source files, or build artifacts.
- Newer Rendobar source status is **not located; existence unconfirmed**. Continue database/auth work independently; this uncertainty is not a blocker.
- Treat Rendobar as **configured but unverified**. An environment variable being present does not prove the deployed app reads it or that requests reach Rendobar.
- The connected development-branch tree has no `app.cjs`, no Rendobar-named source file, and no checked-in `.env` file. GitHub code searches for `Rendobar` and `process.env` returned no matches. This is a finding about the checked-in branch only; it does not inspect the Namecheap runtime or any unpushed local source.
- If code is later added to read this exact key, the lookup must use the exact spelling, for example `process.env["Rendobar API Keys"]`; do not silently substitute a normalized key name. Verify the hosting panel accepts that exact key and that the Node process receives it without logging its value.
- User reports the deployed `app.cjs` was manually created in cPanel and contains only the original startup wrapper. Do not replace or overwrite it based on assumptions. Before any replacement, obtain and inspect the actual deployed file and build/output directory, identify the current startup target and runtime, compare the deployed build with the candidate build, and preserve a rollback copy. This inspection has **not** yet been performed.
- Rendobar source comparison remains **OPEN**; source is **not located; existence unconfirmed**. No Rendobar integration is verified.
- Deployment inspection remains **OPEN**. The actual cPanel `app.cjs` and deployed build/output have not been inspected. Do not replace them until inspected and compared; retain a rollback copy.
- Production deployment requires the user's explicit approval.


## Next implementation checkpoint (2026-11-07)
The next meaningful acceptance checkpoint is registration, login, current-session validation, logout/revocation, and session-expiry tests against a newly provisioned empty SLICZ database. Work toward this checkpoint on `feat/fresh-database-foundation`; do not wait for Rendobar source discovery. The migration has not been applied and no fresh database has been provisioned yet, so live database tests cannot be reported until the user supplies/provisions the isolated SLICZ database and server-only connection settings. Never use the Saveers database. Keep production deployment and deployed-build replacement out of scope without explicit approval.
