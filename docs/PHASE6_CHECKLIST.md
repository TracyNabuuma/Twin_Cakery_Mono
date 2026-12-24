# Phase 6 checklist (Supabase backend)

Date: 18 December 2026

## Done

- [x] Local Supabase project is in `apps/backend/supabase` (project `twin-cakery`, ports `54331-54334`).
- [x] `migrations/0001_init.sql` has the schema, RLS on all tables, and public read policies for catalogue data.
- [x] `seed.sql` has demo data (customer `cust-demo`, product `prod-vanilla`, options `oc-van-small/medium/large`, staff codes).
- [x] Edge function `functions/api/index.js` covers auth, catalogue, addresses, orders, payments, ops, deliveries, custom requests, chat, notifications, rewards, admin, public, and `/health`.
- [x] `packages/api-client/src/supabase/index.ts` matches the API routes and methods.
- [x] `packages/api-client/src/index.ts` selects stub or Supabase safely (`configureApi` only creates stub when backend is stub).
- [x] All 4 app boot files read Supabase env values. `.env` and `.env.example` are set to `BACKEND=supabase` with the local publishable key.
- [x] `db reset` applied migration + seed on the local stack.
- [x] Smoke checks passed earlier: `/health`, catalogue list, auth OTP, order quote, and anon RLS (products readable, orders not readable).
- [x] Bug fixed in edge function: guest checkout no longer saves a fake `address_id` that breaks the `orders.address_id` foreign key.
- [x] Missing ops routes added to the edge function: `/ops/today`, `/ops/orders`, `/ops/jobs`, `/ops/startJob`, `/ops/decorateJob`, `/ops/logMaterials`, `/ops/logWastage`, `/ops/readyJob`, `/ops/inventory`, `/ops/adjustStock`.
- [x] New tests added (run only when `LIVE_BACKEND=1`): `tests/live-backend.test.ts` and `tests/rls.test.ts`. Both pass against the local stack.

## Not done yet (next steps)

- [x] Start Docker Desktop and wait until `docker ps` works.
- [x] Start Supabase:
  - `cd twin-cakery/apps/backend`
  - `supabase start`
  - `supabase db reset`
- [x] Serve the edge function with the local env (needed after code changes):
  - `supabase functions serve api --env-file supabase/.env.local --no-verify-jwt`
- [x] Run the live parity test:
  - `cd twin-cakery`
  - `LIVE_BACKEND=1 npx vitest run tests/live-backend.test.ts` (2 passed)
- [x] Run the RLS test:
  - `LIVE_BACKEND=1 npx vitest run tests/rls.test.ts` (5 passed)
- [x] Fix any test failures, then run the normal tests:
  - `npm test` (10 passed, 7 skipped without env)
- [x] Run type checks:
  - `npm run typecheck:packages && npm run typecheck:customer && npm run typecheck:ops && npm run typecheck:admin && npm run typecheck:website` (all passed 22 Dec 2026)
- [x] End-to-end order flow with `BACKEND=supabase` at API level: customer places order, ops confirms, admin sees order (live-backend test, 22 Dec 2026).
- [ ] Do one end-to-end screen check on a device with `BACKEND=supabase` (customer place order, ops confirm, admin sees order).
- [x] Add a real auth plan for production (current dev auth is stub OTP `1234`). See `docs/PRODUCTION_AUTH_PLAN.md`.
- [x] Move secrets out of app `.env` files before any shared deploy (use local secrets only). `.gitignore` already ignores `.env` and `.env.*` (keeps `.env.example`).

## Current block

- (none) Docker and Supabase are running now. Live tests and RLS tests pass.
- Product images: all 17 remote products now have images in the `twin-cakery-images` bucket (uploaded 22 Dec 2026).
- Auth (23 Dec 2026): edge function now uses Supabase Auth (GoTrue) sessions for customers and staff, protects `/admin/*` and `/ops/*`, hashes staff codes, and signs OTP challenges. Remote secrets `AUTH_ADMIN_KEY` and `AUTH_ANON_KEY` are set. The test OTP `1234` is still on while `DEV_AUTH=1`. See `docs/PRODUCTION_AUTH_PLAN.md`.
- Remaining: real SMS provider (then `DEV_AUTH=0`), customer route ownership checks, and the device screen check with `BACKEND=supabase` (customer app).

## Commands to resume (copy/paste)

```bash
# 1) After Docker Desktop is running
cd "D:/Twin Cakery/twin-cakery/apps/backend"
supabase start
supabase db reset
supabase functions serve api --env-file supabase/.env.local --no-verify-jwt

# 2) In a new terminal
cd "D:/Twin Cakery/twin-cakery"
LIVE_BACKEND=1 npx vitest run tests/live-backend.test.ts tests/rls.test.ts
npm test
```

## Notes

- Local Supabase URL: `http://127.0.0.1:54331`
- Publishable key (local): `sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH`
- Dev OTP code: `1234`
- Edge function base: `http://127.0.0.1:54331/functions/v1/api`