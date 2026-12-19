# Twin Cakery

Monorepo for Twin Cakery: two Expo apps, two Vite PWAs and one Supabase backend
(backend lands in phase 6). Everything runs on stubs through phase 5.

## Layout

```
apps/
  customer/      Expo customer app (phase 2)
  ops/           Expo staff app (phase 3)
  admin-web/     Vite PWA operations center (phase 4)
  website/       Vite PWA public website (phase 5)
  backend/
    supabase/    migrations, edge function, seed (phase 6)
packages/
  theme/         colour tokens for light + dark
  domain/        statuses, pricing, lead times, cart rules, validation
  api-client/    typed client for the api function + stub adapter
  db-types/      generated Supabase types (phase 6)
docs/            architecture plan
references/      original repos, read-only (not committed)
```

## Quick start

```bash
npm install
npm run typecheck:packages
npm test
npm run dev:customer
```

The API adapter is selected by `EXPO_PUBLIC_BACKEND` (customer/ops) or
`VITE_BACKEND` (web): `stub` (default) or `supabase`.
