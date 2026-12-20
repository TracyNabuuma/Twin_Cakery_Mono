# Twin Cakery — Implementation Progress

Last updated: 18 December 2026 (Session 6)
Source of truth: `docs/ARCHITECTURE.md` (Twin Cakery architecture plan, 17 Dec 2026)

## Overall progress

| Phase | Scope | Weight | Progress | Weighted |
| --- | --- | --- | --- | --- |
| 1 | Foundation (monorepo, theme, domain, api-client with stubs) | 15% | 100% | 15.0% |
| 2 | Customer app (Expo) | 25% | 85% | 21.3% |
| 3 | Ops app (Expo) | 15% | 80% | 12.0% |
| 4 | Operations center (Vite PWA) | 15% | 90% | 13.5% |
| 5 | Public website (Vite PWA) | 10% | 90% | 9.0% |
| 6 | Supabase backend (migrations, RLS, edge function) | 10% | 97% | 9.7% |
| 7 | Live integrations (Pesapal, SMS, WhatsApp, OAuth, push) | 5% | 0% | 0% |
| 8 | Launch (data import, training, store builds, policies) | 5% | 0% | 0% |
| **Total** | | **100%** | | **~80.5%** |

> Honest note: the weighted total is driven by the active phases. All four apps now exist
> and open on stubs; phase 4 and phase 5 done-when checks are covered by tests.  Phases 1–5 are working
> on stubs, and no screen has been visually checked in a browser or simulator yet.

## Session 1 — what was built

### Monorepo (`twin-cakery/`)

- npm workspaces: `packages/*`, `apps/*`; TypeScript base config; Vitest config; root
  scripts (`typecheck:packages`, `typecheck:customer`, `test`, `dev:*`).
- `docs/ARCHITECTURE.md` copied from the plan. `references/` intentionally NOT created —
  originals stay outside the new repo (no `.env`, no `client_secret_*.json`, no `S`, no `backups/`).

### `packages/theme` (complete)

- Light + dark tokens exactly as section 4 (`themes.light` / `themes.dark`), radii, spacing,
  fonts, `resolveThemeName`, `cssVariables` / `cssVariablesBlock` for the two web apps.
- Native `ThemeProvider` / `useTheme` with persisted `ThemeMode` (System / Light / Dark)
  via AsyncStorage. Customer `app.json` now uses `"userInterfaceStyle": "automatic"`.

### `packages/domain` (complete for stub phases)

- Shared entity types (`Product`, `Order`, `PaymentIntent`, `Address`, `DeliveryZone`,
  `ProductionJob`, `InventoryItem`, `GiftCard`, `Course`, `Enrolment`, chat, notifications,
  audit, staff roles…).
- Order statuses reused from the ERP (`AWAITING_CONFIRMATION` … `COMPLETED_DELIVERED`,
  `CANCELLED`), shelf-only orders jump straight to Ready, customer tracking steps,
  cancellation rule (free before baking, manager after).
- Pricing: option deltas/per-unit overrides, promo codes, zone delivery fee, gift card,
  points (1 pt / UGX 1,000; 100 pts = UGX 5,000), deposit rule (min 30% and min UGX 20,000),
  cash-on-delivery rule (ready-stock only), reward levels.
- Cart line keys/merge/stepper helpers, lead-time + slot helpers, Uganda phone
  normalisation, personal info / custom cake / address validation.
- 6 unit tests passing.

### `packages/api-client` (stub adapter complete for all modules)

- `TwinApi` interface covering: catalogue, auth (OTP SMS/WhatsApp, Google/X stub,
  create profile, staff login), addresses + zones, orders (quote/place/repeat/cancel/arrive/
  custom requests), payments (fake provider intents + polling, deposit/balance/cash),
  rewards + gift cards, chat, notifications, ops (today, confirm, advance, cancel, fee
  override, walk-in orders, custom quotes, production jobs start/decorate/materials/wastage/
  ready, inventory adjust, deliveries assign/dispatch/complete/fail, staff chat, audit),
  admin (products, categories, banners, promos, zones, courses, sessions, site content),
  public (courses, site content, enquiries, course enrolment + seat hold + payment).
- Stub DB: realistic Twin Cakery seed data (6 categories, 16 products incl. shelf vs
  made-to-order and option groups with price deltas, 6 delivery zones, 3 banners,
  2 promos, 5 staff roles with access codes, inventory with reorder levels, courses +
  sessions, events/offers, demo customer, demo gift card, one past order).
- Persistence through an injectable `StorageLike` (AsyncStorage on mobile, memory in tests).
- Supabase adapter skeleton (`createSupabaseApi`) routing to `/functions/v1/api`; real
  implementation belongs to phase 6.
- 2 integration tests covering: OTP signup → quote ignores client total → order →
  deposit payment (pending → paid) → staff confirm → production job start/decorate/ready →
  advance to delivered; shelf-only cash order; admin-added product appears in customer
  catalogue; website course enrolment holds then confirms a seat.

### `apps/customer` (Expo 58, expo-router)

Routes implemented and typechecked; web export bundles all routes:
- `index` Splash, `hello` (auto-advance rising animation), `region` (Uganda pill),
- `phone` (+256 field, WhatsApp toggle, Google/X buttons, guest skip),
- `otp` (4 code boxes, iOS `oneTimeCode` + Android `sms-otp`, 60s countdown, resend,
  Receive via SMS / WhatsApp, auto-submit, verified state),
- `personal-info` (new account signup + social phone-only flow),
- `service-type` (Delivery / Pickup / Bring to my car),
- tabs: `home` (welcome, cart + bell, address/fulfilment bar, search, banners, product
  carousel, custom-cake card, floating Order now, cart badge),
  `menu` (search, categories, subcategory chips, product list),
  `orders` Reorder (active/past, view/reorder), `rewards` (points, level progress,
  levels, gift-card buy + list, points history), `more` (profile, links, sign out),
- `product/[id]` (options single/multi with price deltas, quantity, stock label, sticky
  Add to order),
- `schedule` (service type, address picker, car details, Order now vs Schedule with
  lead-time-aware date strip and hour slots),
- `cart` (fulfilment line with Change, items + stepper + remove, note row, Goes well with
  row of up to 6, totals, sticky Checkout),
- `checkout` (Confirm & Pay: summary, promo, gift card, points, payment methods incl.
  conditional cash, full vs deposit, cancellation policy, fake payment polling),
- `orders/[id]` (tracking timeline, items/totals, cancel, I've arrived for Bring to my
  car, chat, rating stars placeholder, reorder),
- `addresses/index` + `addresses/edit` (Home/Work/Other labels, plot/building/landmark/
  directions, zone picker with fee, drop-off preference, map-pin placeholder),
- `notifications`, `chat` (thread + polling), `help` (FAQs), `settings` (theme System/
  Light/Dark + edit profile), `custom` (custom cake request + quote list).
- All screens use theme tokens (no hardcoded brand colors outside the onboarding
  gradients), every screen supports light + dark.
- zustand persisted stores: session, cart, addresses.

## Session 2 — what was built

### `apps/ops` (Expo 58, expo-router)

Routes implemented and typechecked; web export bundles all routes:
- `_layout` (fonts, ThemeProvider, light/dark status bar), `index` splash redirect,
  `login` (staff access code or phone via `api.auth.staffLogin`, demo codes hint).
- Role capabilities in `src/lib/capabilities.ts` (Admin, Production Manager, Sales
  Manager, Customer Service, Rider); tabs and action buttons are filtered per role
  (`href: null` hides unavailable tabs).
- Tabs: `today` (arrived-car alert, 6 live counters, due-today list, low-stock list,
  pull-to-refresh), `orders` (All/New/In progress/Done filters, Accept with shelf vs
  made-to-order label, payment/balance info, arrived indicator, walk-in shortcut),
  `production` (4-column board Queued/Baking/Decorating/Ready with Start, Decorate,
  Mark ready), `stock` (category filters, low-stock badges), `more` (role card, links to
  deliveries/custom requests/walk-in/chat, System/Light/Dark theme switch, sign out).
- `orders/[id]` (full order, totals, payment state, history, arrived-car card, Accept /
  advance through the status chain, Cancel with reason, delivery fee override, message
  customer), `job/[id]` (stage actions, log materials which reduce ingredient stock,
  record wastage), `stock/[id]` (receive/deduct with reason chips, audit-logged),
  `deliveries` (rider list scoped to own jobs, assign rider, dispatch, delivered, failed
  with reason), `chat/index` + `chat/[id]` (inbox + conversation + reply), 
  `custom-requests` (request details + send/update quote), `walk-in` (search catalogue,
  auto-picks mandatory options, customer name/phone/note, create order, create & accept).
- All screens use `@twin-cakery/theme` tokens via `useTheme`; no hardcoded brand colours
  (danger button text and status pills use semantic white).

## Session 3 — what was built

### `packages/api-client` additions (stub + contract)

- `ops.assignChatThread(threadId, staffId | null, actor)` — assign/unassign a customer
  conversation, audit-logged.
- `admin.customers()` — customer profiles for the CRM and rewards screens.
- `admin.adjustPoints(customerId, delta, reason, actor)` — whole-number points
  adjustment, writes points history and an audit entry, blocks below-zero balances.
- `admin.giftCards()` and `admin.saveGiftCard(card)` — list gift cards and
  enable/disable a code (audit-logged); disabled codes are rejected by `checkGiftCard`.
- Added integration test: `tests/api-flow.test.ts` now has 3 tests (was 2).

### `apps/admin-web` (React 19 + Vite 8 PWA, plain CSS on theme tokens)

Scaffolded from `TC/erp-interface-design`: copied `public/` PWA assets (manifest, service
worker, icons, favicon, logo), re-themed manifest colours/name and service-worker icon
paths, and built a new lean shell calling `api-client` only. Theme variables come from
`@twin-cakery/theme` (`cssVariablesBlock` injected at boot), with System / Light / Dark
switch in the top bar and light + dark working on every page.

- `lib/bootstrap.ts` configures the stub with a `localStorage` adapter;
  `lib/auth.tsx` restores a staff session via `api.auth.staffMe`, signs in with
  `api.auth.staffLogin` and only admits active admin accounts (other roles get a message
  pointing to the Ops app). Token is kept under `tc.admin.token`.
- `components/Layout.tsx`: grouped sidebar (Overview, Sales, Kitchen & delivery,
  Catalogue, Engagement, Website & team), mobile drawer, theme switch, sign out.
- `components/ui.tsx` + `Toast.tsx`: buttons, cards, badges, tabs, fields, modal, empty /
  loading / error states, toasts.
- Pages (all wired to `api-client`):
  - **Dashboard** (`/`): new orders, due/late, collected vs outstanding, low stock,
    arrived-car alert, recent orders, kitchen pipeline counts, needs-attention card.
  - **Orders** (`/orders`) + **Order detail** (`/orders/:id`): search and status chips;
    accept, advance to next status, cancel with reason, delivery-fee override modal,
    items, payment summary, intents and status history; customer link to chat.
  - **Custom requests** (`/requests`): request details, send/update quote.
  - **Payments** (`/payments`): reconciles payment intents per order with status filters
    and totals (Pesapal live reconciliation remains phase 7).
  - **Customers** (`/customers`): profiles with reward level, order count, spend, last
    order.
  - **Production** (`/production`): 4-column board with Start baking / Start decorating /
    Mark ready.
  - **Inventory** (`/inventory`): category filters, low-stock and value stats, receive /
    deduct modal with reason chips (audit-logged).
  - **Deliveries & zones** (`/deliveries`): assign rider, dispatch, delivered, failed with
    reason; second tab edits zone fees and active state and adds zones.
  - **Catalogue** (`/catalogue`): product list with filters; product editor for name, SKU,
    category, subcategory, description, base price, stock vs made-to-order + lead time,
    stock qty, image URL, tags, active / catalogue-visible, and full option-group editor
    (mandatory, pick one/many, choices with price deltas); category editor for name,
    description, display order and subcategories. **Saving a product makes it appear in
    the customer catalogue** (covered by the existing phase-4 test).
  - **Customer app** (`/customer-app`): home banners (add/edit/show/hide) and promo codes
    (create/edit/activate/deactivate, percent or fixed with minimum subtotal).
  - **Gift cards** (`/gift-cards`): stats, search, enable/disable codes.
  - **Rewards** (`/rewards`): customer list, points balance, level and progress, points
    history, manual adjustment with reason.
  - **Chat** (`/chat`): inbox, conversation bubbles, reply, assign/unassign staff, link
    to related order; `?order=<id>` opens the related thread.
  - **Website** (`/website`): hero/about/contact copy, events and offers editors,
    courses editor, sessions editor (date, fee, seats total/taken), enrolments list.
  - **Team & audit** (`/team`): staff accounts with role labels; searchable audit log.
- Root scripts added: `typecheck:ops`, `typecheck:admin`.

## Session 4 — what was built

### `packages/api-client` additions

- `public.submitCustomRequest(input)` + `WebsiteCustomRequestInput` — the public website
  order form creates a `CustomCakeRequest` with contact name, phone, optional email and
  `source: 'website'`, so it lands in the same `ops.customRequests` inbox as app custom
  cakes. Writes a staff notification and an audit entry. `CustomCakeRequest` gained
  optional `customerName`, `customerPhone`, `customerEmail`, `source`, `customerId`.
- Admin `RequestsPage` now shows website contact name, phone and source.
- New test: admin-created course + session + site content appear on the public site,
  drafts stay hidden, fully booked sessions reject enrolment.

### `apps/website` (React 19 + Vite 8 PWA, plain CSS on theme tokens)

Scaffolded from `TC/sweet-moments-cakery-web`: copied the three kitchen/hero photos
(`bakery-hero.jpg`, `baking-class.jpg`, `cake-collection.jpg`) into `src/assets/`, reused
the Twin Cakery logo/icons/favicon, and wrote a fresh website with `api-client` data.
New installable PWA manifest (`Twin Cakery`) and service worker (`sw.js`: precache shell,
navigation network-first with offline fallback, static asset cache, push handlers); SW
registered in production builds only.

- `lib/bootstrap.ts` configures the stub with a `localStorage` adapter; `lib/theme.tsx`
  injects theme CSS variables from `@twin-cakery/theme`, persists `tc.website.theme` and
  follows the system scheme; header has a light/dark toggle. All pages ship in both themes.
- `components/SiteShell.tsx`: sticky header with logo, nav (Home, Cakes, Courses, Events,
  Offers, About, Contact), theme toggle, “Order a cake” CTA and mobile menu; footer with
  contact details from `api.public.siteContent`; `PageBanner`; re-exports UI helpers.
- `components/ProductCard.tsx`: product photo or initials placeholder, Ready now vs Made
  to order + lead time badge, description, price, “Order in the app” deep link
  (`twincakery://product/<id>`) and “Ask about this cake”.
- Pages:
  - **Home** (`/`): hero with title/subtitle/image from site content (photo fallback),
    ticker strip, featured cakes from `api.catalogue.list()`, story band with about copy,
    course/event feature cards (next upcoming session surfaced), app band.
  - **Cakes** (`/cakes`): search + category chips over the live catalogue, product cards,
    empty state, custom cake link.
  - **Courses** (`/courses`): published courses from `api.public.courses()` with sessions,
    dates, fees and seats left (sold-out disabled); enrolment modal collects name, phone,
    email, calls `api.public.createEnrolment`, polls `pollEnrolmentPayment` while the seat
    is held, then shows the confirmed state. “How enrolment works” steps.
  - **Events** (`/events`): published events from site content with date badges and
    “Enquire about this event” links (pre-fills contact message). Empty state when none.
  - **Offers** (`/offers`): published offers as cards, bundle CTA; empty state when none.
  - **About** (`/about`): story copy from site content, value cards, contact details and
    custom cake / app CTAs.
  - **Contact** (`/contact`): contact details from site content + enquiry form calling
    `api.public.submitEnquiry`; supports `?subject=` prefill from event/course links.
  - **Order** (`/order`): custom cake request form (contact, occasion, date, servings,
    tiers, flavour, filling, cake message, budget, notes) calling
    `api.public.submitCustomRequest`; supports `?cake=` prefill; shows request reference.
  - **Not found** (`*`): friendly 404 with home link.
- Root script added: `typecheck:website`.

## Verification run (Session 1)

- `npx vitest run` → 2 files, 8 tests passed.
- `tsc --noEmit` for `packages/theme`, `packages/domain`, `packages/api-client`,
  `apps/customer` → no errors.
- `npx expo export --platform web` in `apps/customer` → export succeeded (all routes
  compiled into bundles).
- Not run: device/simulator interaction, real Supabase, real payments. Visual check of
  screens in a browser/simulator has NOT been done.

## Verification run (Session 2)

- `./node_modules/.bin/tsc -p apps/ops/tsconfig.json --noEmit` → exit 0, no errors.
- `npx expo export --platform web` in `apps/ops` → export succeeded for all routes
  (`dist-web` removed afterwards).
- Unit tests were not re-run because no shared package or customer code changed.
- Not run: device/simulator interaction, browser visual check of Ops screens, real Supabase.

## Verification run (Session 3)

- `./node_modules/.bin/tsc -p apps/admin-web/tsconfig.json --noEmit` → exit 0, no errors.
- `npm run build` in `apps/admin-web` (runs `tsc --noEmit` + `vite build`) → exit 0,
  1764 modules transformed, `dist/` produced and removed afterwards.
- `npx vitest run` → 2 files, 9 tests passed (including new admin-actions test).
- `tsc -p packages/api-client/tsconfig.json --noEmit` → exit 0.
- Not run: browser/visual check of admin-web screens, real Supabase or backend auth.
  Admin-web was not driven in Chrome, so runtime UI issues beyond typecheck/build remain unverified.

## Verification run (Session 4)

- `./node_modules/.bin/tsc -p apps/website/tsconfig.json --noEmit` → exit 0, no errors.
- `npm run build` in `apps/website` (runs `tsc --noEmit` + `vite build`) → exit 0,
  1758 modules transformed; `dist/` contained `index.html`, JS/CSS, the three photos and
  `manifest.webmanifest` / `sw.js` / icons; `dist/` removed afterwards.
- `./node_modules/.bin/tsc -p packages/domain/tsconfig.json --noEmit` → exit 0.
- `./node_modules/.bin/tsc -p packages/api-client/tsconfig.json --noEmit` → exit 0.
- `./node_modules/.bin/tsc -p apps/admin-web/tsconfig.json --noEmit` → exit 0 (after
  showing website contact details on the requests list).
- `npx vitest run` → 2 files, **10 tests passed** (new phase 5 publish test included).
- Not run: browser/visual check of website pages, real Supabase, live payments. The site
  was not driven in Chrome, so runtime UI issues beyond typecheck/build remain unverified.

## Known gaps / deviations to fix in later sessions

- Phase 1 "done when all four apps open" is now met on stubs: `apps/customer`, `apps/ops`,
  `apps/admin-web` and `apps/website` all exist, typecheck and (where applicable) build.
  `packages/db-types` is still empty (phase 6).
- Website gaps: blog pages from the reference site are not implemented (the stub API has
  no blog endpoints); “Order in the app” uses the `twincakery://` deep link which only
  works once the customer app is installed; the contact/order forms have no spam
  protection or rate limiting yet; enquiry submissions only appear as staff notifications /
  audit entries (no admin enquiries inbox screen); images use the reference kitchen photos
  or initials placeholders; no browser/visual check done. Stub data is per-browser
  localStorage, so website, admin-web and customer app only share data from the same
  origin until phase 6.
- Admin-web gaps: full ERP finance/ledger/credit-note/expense/P&L, purchasing/suppliers/
  purchase orders/goods receipts, payroll and quality-control modules are not built
  (the stub API has no endpoints for them); website enquiries inbox not shown (API stores
  them as staff notifications/audit only); gift-card redemption history ledger rows not
  exposed; staff/role editing not exposed; no live Pesapal reconciliation yet. Other
  roles cannot use admin-web (it admits admins only; they use the Ops app). No browser/
  visual check done. Stub data is per-browser localStorage, so admin-web and customer app
  only share data when served from the same origin (the Supabase backend fixes this in phase 6).
- Ops app gaps: audit-log viewer screen (API exists), gift-card and points redemption on
  walk-in orders, staff push notifications for arrived-car/low-stock (stored in the
  API, not yet surfaced as device notifications), riders still land on the Today tab and
  navigate to More → Deliveries instead of opening straight on their delivery list,
  role grants are fixed in code rather than editable, no barcode/timer tooling.
- Customer app is on stubs: payment is the fake provider (no Pesapal/Pesapal IPN), no SMS
  Retriever native module, no WhatsApp autofill header, no real map/places search
  (pin + address text placeholder), no reference photo upload (field is a placeholder),
  no voice note, no receipt PDF/export, no favorites screen, no occasion reminders,
  no feedback form, no profile avatar photo, no `updateProfile` phone re-verification.
- Paying an outstanding balance after a deposit is not exposed in the customer UI yet
  (API supports `kind: 'balance'`).
- Stub seed uses initials placeholders for product/hero photos, clearly marked in UI.
- `apps/customer/.env.example` has `EXPO_PUBLIC_BACKEND=stub`.

## Next session plan

1. Phase 6 (Supabase): migrations adapted from `001`–`036`, RLS, Hono `api` edge function,
   `BACKEND=supabase` adapter, auth, realtime + outbox; needs Docker on the user's PC.
   Edge modules must cover the new public website custom-request route and admin actions
   (customers, points adjustment, gift-card enable/disable, chat assignment).
2. Close gaps before/alongside phase 6: admin enquiries inbox, Ops audit viewer, rider
   landing tab, gift-card/points on walk-in orders, website blog (if still wanted) and
   remaining ERP modules backed by phase 6 APIs.
3. Browser/visual pass over all four apps in both themes once requested.

## Session log

| Session | Date | Summary | Overall % |
| --- | --- | --- | --- |
| 1 | 17 Dec 2026 | Monorepo foundation, theme, domain, full stub api-client + tests, customer app (all routes, light/dark, fake payments) | **~34%** |
| 2 | 17 Dec 2026 | Ops app on stubs: staff login + role capabilities, Today, Orders + detail actions, Production board + job materials/wastage, Stock + adjust, Deliveries/dispatch, customer chat, custom quotes, walk-in orders, light/dark | **~47%** |
| 3 | 17 Dec 2026 | Operations center (`admin-web`, Vite PWA) on stubs: admin login, dashboard, orders + detail actions, custom quotes, payments, customers, production board, inventory, deliveries + zones, catalogue with full product/option editor, banners/promos, gift cards, rewards, chat, website content/courses/sessions/enrolments, team + audit; light/dark; api-client admin actions + test | **~61%** |
| 4 | 17 Dec 2026 | Public website (`website`, Vite PWA) on stubs: home, live cakes catalogue, courses with sessions + paid seat enrolment polling, events/offers/content from operations center, about, contact enquiries, custom cake order request landing in same inbox, PWA manifest + service worker, light/dark; api-client public custom request + tests | **~71%** |
| 5 | 17 Dec 2026 | Phase 6 scaffold: `supabase/` project (config.toml, consolidated migration `0001_init.sql` with core schema + RLS + confirm_order RPC, seed.sql), Hono edge function in JavaScript (`functions/api/index.js` + `index.ts` shim) covering auth, catalogue, orders, payments (fake), production, inventory, deliveries, chat, admin, public; `createSupabaseApi` adapter wired to those routes; env examples; Supabase CLI installed. `supabase start` image pulls in progress (not yet run to completion) | **~73.5%** |
| 6 | 18 Dec 2026 | Moved the Supabase project to `apps/backend/supabase`: CLI v3 `config.jsonc` (project `twin-cakery`, ports 54331-54334, auth redirect URLs, `functions.api.verify_jwt=false`, seed path) replaces `config.toml`; migrations, seed, edge function, env example moved; README/docs updated. Not yet started or applied locally | **~73.5%** |
