# Twin Cakery Supabase backend

This is the Twin Cakery Supabase project (`apps/backend/supabase`). Run all Supabase CLI commands from `twin-cakery/apps/backend/`.

## Run locally

1. Install Docker (already running) and the Supabase CLI (installed at `~/bin/supabase.exe`).
2. Copy `supabase/.env.local.example` to `supabase/.env.local` and fill in the keys printed by `supabase start`.
3. From `twin-cakery/apps/backend/`:
   - `supabase start` (first run pulls images; uses ports 54331-54334 to avoid clashing with the gabfix backend)
   - `supabase db reset` (applies `migrations/` + `seed.sql`)
   - `supabase functions serve api --env-file supabase/.env.local --no-verify-jwt`
4. Point the apps at it: set `BACKEND=supabase` (or `VITE_BACKEND`/`EXPO_PUBLIC_BACKEND`) and `*_SUPABASE_URL=http://127.0.0.1:54331` plus the anon key from `supabase start`.

## Image storage

All apps read images from Supabase Storage. The local stack already runs a Storage service and already exposes S3-style endpoints at `http://127.0.0.1:54331/storage/v1/s3`.

- Bucket: `twin-cakery-images` — one public bucket, used by the website, customer app, ops app and admin-web dashboard
- Apps should build image URLs from the Supabase Storage public URL for the file, for example `http://127.0.0.1:54331/storage/v1/object/public/twin-cakery-images/<path>`. In this repo, the website app uses `SUPABASE_STORAGE_BASE` from `apps/website/src/lib/storage.ts`, and the mobile apps read the logo from `mobile/twin-cakery-logo.jpg` when Supabase is configured.
- Setting up the bucket locally:
  ```bash
  supabase start
  supabase storage create twin-cakery-images \
    --public \
    --config '{ "allowed_mime_types": ["image/png","image/jpeg","image/webp","image/gif"] }'
  ```
- Upload the brand and marketing images you still want bundled from the local repo into that bucket. After that, replace hardcoded path lookups with the returned Supabase Storage URL.

## Layout

- `config.jsonc` — local stack config (project `twin-cakery`, ports shifted)
- `migrations/0001_init.sql` — consolidated schema + RLS + `confirm_order` RPC
- `seed.sql` — demo data matching the stub adapter
- `functions/api/index.js` — Hono edge function in JavaScript
- `functions/api/index.ts` — shim so the CLI finds the entrypoint
- `.env.local.example` — function env vars

## Fix a corrupt local database volume

```bash
supabase stop
docker volume ls --filter "name=twin-cakery"
docker volume rm supabase_db_twin-cakery
supabase start
```
