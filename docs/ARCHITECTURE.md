# Twin Cakery architecture plan

Dec 17, 2026 · @Tracy Nabuuma

## 0. Brief for the coding agent

You are building Twin Cakery from this document: two Expo apps, two Vite PWAs and one Supabase backend. Read this section first, then sections 1 to 12. Section 13 records the owner’s decisions.

### Inputs

Ask the owner for these three archives if they are not already in your workspace. Unzip them into `references/` and treat them as read-only.

| Archive | Contents | Referred to as |
| --- | --- | --- |
| `twin_cakery_production-main` | Current ERP, Express server, public website | `TC` |
| `gabfix-eco-main` | Expo customer and staff apps, admin web, Supabase backend | `GF` |
| `assets` | Reference screenshots and the logo, under `refs/` | `refs/` |

Source paths for each feature are in section 11. Open the source file before writing anything that section marks Copy or Adapt.

### Which screenshot is which screen

Open the image before building its screen. Files are in `refs/`. The `.webp` files are App Store marketing shots, useful for overall feel only. `Unconfirmed 852708.crdownload` is a broken download; ignore it.

| Screen to build | File |
| --- | --- |
| Splash | `Cafe Javas_ (3).jpg` |
| Hello | `Cafe Javas_ (6).jpg` |
| Choose region | `Cafe Javas_ (13).jpg` |
| Phone number, WhatsApp toggle off / on / loading | `Cafe Javas_ (16).jpg`, `Cafe Javas_ (23).jpg`, `Cafe Javas_ (24).jpg` |
| Code entry, empty / verified | `Cafe Javas_ (8).jpg`, `Cafe Javas_ (22).jpg` |
| WhatsApp code with “Receive via SMS” (Glovo) | `5843876195823456944.jpg` |
| Social button styling reference (Glovo) | `5843876195823456962.jpg` |
| Personal info, empty / filled / submitting | `Cafe Javas_ (2).jpg`, `Cafe Javas_ (15).jpg`, `Cafe Javas_ (17).jpg` |
| Service type | `Cafe Javas_ (11).jpg` |
| Order now or schedule / date and time sheet | `Cafe Javas_ (1).jpg`, `Cafe Javas_ (20).jpg` |
| Home, guest / signed in | `Cafe Javas_ (7).jpg`, `Cafe Javas_ (4).jpg` |
| Home header with top-right cart (8 to 8) | `8 to 8.jpg` |
| Menu | `Cafe Javas_ (9).jpg` |
| Category / subcategory lists | `Cafe Javas_ (25).jpg`, `Cafe Javas_ (18).jpg` |
| Product list with chips | `cafe javas (2).jpg` |
| Product page with extras | `Cafe Javas_ (12).jpg`, `5843876195823456963.jpg` |
| Product page stock label (8 to 8) | `Eight to 8.jpg` |
| Continue ordering | `Cafe Javas_ (21).jpg` |
| Cart / verify order | `cafe javas (5).jpg` |
| Confirm & Pay, summary / payment methods | `cafe javas.jpg`, `cafe javas (3).jpg` |
| Location permission denied | `Cafe Javas_ (5).jpg` |
| Map pin | `Cafe Javas_ (19).jpg` |
| Address details / notes and drop-off preferences | `5843876195823456956.jpg`, `cafe javas (4).jpg` |
| Rewards | `cafe javas (1).jpg` |
| More | `Cafe Javas_ (14).jpg` |
| Edit profile | `5843876195823456928.jpg` |
| Logo and brand colors | `Twin Cakery Logo.jpg` |

### Rules

1. Build in the phase order in section 12. Finish a phase’s “Done when” check before starting the next.
2. Stay on stubs through phase 5. Screens call `packages/api-client` only, never Supabase or `fetch` directly.
3. Copy or adapt existing code wherever section 11 names a source. Write new code only for items marked New.
4. Every screen ships in light and dark, using the tokens in section 4. No hardcoded colors.
5. Follow the references for layout and Twin Cakery for branding. Do not ship Cafe Javas, Glovo or 8 to 8 names, logos, photos or colors.
6. Prices, delivery fees, payment amounts and order status changes are computed or validated server-side. Never trust a client-supplied amount.
7. Do not copy secrets, `.env` files, `client_secret_*.json`, the file named `S` or `TC/backups/` into the new repo.
8. Code snippets in this plan show the intended shape and are not tested. Verify library APIs before using them; `smsRetriever` in 5.3, for example, is a placeholder name.
9. If something is undecided, or two references conflict and section 13 does not settle it, ask the owner. Do not pick silently.

### Decisions that are easy to miss

- Sign-in is phone, WhatsApp, Google and X. No Instagram and no Apple login in version 1.
- Fulfillment is Delivery, Pickup or Bring to my car. Bring to my car needs car details at checkout and an “I’ve arrived” action that notifies staff. There are no reference screens for those two parts.
- Cash on delivery is offered only when every item is ready stock. Custom cakes take a deposit first.
- Delivery fee is by zone. Zone rates are editable at any time, and staff can override the fee on one order, with an audit log entry.
- Version 1 includes rewards points, gift cards, in-app chat and online payment for course seats. No customer wallet.
- One branch at launch, with a schema that can take more.

### Not supplied yet

- The Cafe Javas onboarding video. Build onboarding from the stills and keep animations simple until it arrives.
- Twin Cakery product and hero photos. Use clearly marked placeholders.
- 8 to 8 checkout screens. Not needed: checkout follows Cafe Javas.

## 1. Overview

Twin Cakery becomes a product business on four interfaces and one Supabase backend. The existing ERP supplies the business logic, Gabfix supplies the app-to-backend wiring and payments, and Cafe Javas supplies the look and layout.

| Interface | Stack | Who uses it | What it does |
| --- | --- | --- | --- |
| Twin Cakery (customer app) | Expo React Native, iOS + Android | Customers | Browse cakes, pastries and other products; order now, schedule, or book a custom cake; pay; track the order |
| Twin Cakery Ops (internal app) | Expo React Native, iOS + Android | Owners, bakers, sales, customer service, riders | Day-to-day work: accept orders, run the production board, adjust stock, dispatch and complete deliveries |
| Operations center (web dashboard) | Vite + React + TypeScript, PWA | Owners and office staff | Everything in Ops plus CRM, catalogue, recipes, purchasing, finance, analytics, staff and roles, and control of the website |
| Public website | Vite + React + TypeScript, PWA | Anyone | Brand, catalogue, courses, events, blog, enquiries. All content is managed from the operations center |

Two rules hold across all four:

- **One source of truth.** A product, price, order or customer exists once, in Supabase. No interface keeps its own copy.
- **Lift before writing.** If working code exists in either repo, it is copied and adapted. New code is written only where neither repo has the feature. Section 11 lists the source path for each part.

## 2. References and what each one decides

Where two references disagree and the choice isn’t already made in the brief, the item is listed in section 13 for a decision.

| Reference | It decides | Taken from it | Not taken |
| --- | --- | --- | --- |
| `twin_cakery_production` repo | Business logic and data model | Orders, quotations, catalogue, recipes, production, inventory, purchasing, deliveries, finance ledger, CRM, RBAC, website pages, blog | Express server, custom JWT auth, direct Postgres, in-memory store |
| `gabfix-eco-main` repo | How apps talk to the backend | Supabase edge `api` function, auth and OTP flow, payments with Pesapal, addresses and places search, Expo push, realtime, offline queue | Service concepts: technicians, cleaners, job scope, inspections, laundry |
| Cafe Javas screenshots | Layout, aesthetic, onboarding | Splash, onboarding cards, service type, schedule sheet, home, menu, product page, order review, address book and map, account page, bottom tab bar | Their colors, their clutter in the cart (upsell banners, cutlery toggle, membership ads) |
| 8 to 8 screenshots | Cart placement, shop feel | Persistent cart icon at top right, search under the header, product cards with price and discount badge, stock label on product page | Multi-vendor “Visit Shop”, navy color scheme |
| Glovo screenshots | Selected auth and address details | “Continue with WhatsApp” button, WhatsApp code screen with “Receive via SMS” fallback, Home / Work / Other address labels | Glovo branding and marketplace model |
| Twin Cakery logo | Colors | Chocolate brown and honey gold, sampled from the logo file |  |

Two references mentioned in the brief are not in the upload: the **Cafe Javas onboarding video** and any **8 to 8 checkout screenshots** (the two 8 to 8 images are home and product detail). Onboarding below is reconstructed from the stills, and checkout from Cafe Javas until those arrive.

## 3. System architecture and monorepo

Reads go from the apps to Supabase under row-level security. Any write that moves money, stock or an order status goes through the edge function, which is the pattern Gabfix already uses.

*Diagram: Four interfaces share one Supabase backend (system architecture)*

### Monorepo layout

```text
twin-cakery/
  apps/
    customer/        Expo  <- gabfix client-app as the starting shell
    ops/             Expo  <- gabfix erp-app as the starting shell
    admin-web/       Vite PWA <- twin cakery erp-interface-design
    website/         Vite PWA <- twin cakery sweet-moments-cakery-web
    backend/
      supabase/
        migrations/
        functions/api/   Hono router, split by module
        seed.sql
        config.jsonc
  packages/
    api-client/      typed client for the api function + stub adapter
    domain/          statuses, pricing, lead times, validation (pure TS)
    theme/           color tokens for light + dark, shared by all four
    db-types/        generated Supabase types
  docs/
    ARCHITECTURE.md  this plan
  references/        both original repos, read-only, for lifting code
```

### Stubs until Supabase is installed

The instruction is to **use stubs for now**. All four interfaces are built and clickable before Docker is on the PC. Screens never call Supabase directly; they call `api-client`, which has two implementations switched by one env variable.

```ts
// packages/api-client/src/index.ts
export interface TwinApi {
  catalogue: { list(q: CatalogueQuery): Promise<Product[]> };
  orders: {
    place(input: PlaceOrderInput, idempotencyKey: string): Promise<Order>;
    get(id: string): Promise<Order>;
  };
  payments: {
    start(orderId: string, method: PayMethod): Promise<PaymentIntent>;
    poll(intentId: string): Promise<PaymentIntent>;
  };
  // auth, addresses, production, inventory, deliveries, notifications ...
}

export const api: TwinApi =
  env.BACKEND === 'supabase' ? createSupabaseApi(env) : createStubApi();
```

Going live is then `BACKEND=supabase` plus the Supabase URL and key. No screen changes.

## 4. Design system

The logo has two colors, chocolate `#2A1009` and honey gold `#E0982C`. Gold plays the role Cafe Javas gives its sage green (buttons, active tab, header tint) and chocolate plays the role of their navy (text, strong call to action).

### Color tokens

| Token | Used for | Light | Dark |
| --- | --- | --- | --- |
| `bg` | Screen background | `#FFFBF5` | `#15100D` |
| `surface` | Cards, sheets, inputs | `#FFFFFF` | `#221914` |
| `header` | Top header band, sticky bars | `#F6E7CC` | `#2E2119` |
| `primary` | Main buttons, Add, active tab | `#E0982C` | `#EDAA45` |
| `onPrimary` | Text and icons on primary | `#2A1009` | `#1C0B05` |
| `strong` | Checkout and Pay buttons | `#2A1009` | `#F6E7CC` |
| `onStrong` | Text on strong | `#FFFBF5` | `#2A1009` |
| `text` | Headings and body | `#2A1009` | `#F7EEE4` |
| `textMuted` | Descriptions, hints | `#6E5A4E` | `#BFAE9F` |
| `accentText` | Gold-toned links and prices on light surfaces | `#8A5A0A` | `#EDAA45` |
| `border` | Card and input outlines | `#EADFD2` | `#3D2E24` |
| `success` / `danger` | Paid, delivered / errors, cancel | `#2E7D4F` / `#B3362C` | `#5BBE84` / `#EF7B70` |

One rule: `#E0982C` is never used as text on a white or cream background, because it is too light to read. Gold text uses `accentText`.

### Theme code

```ts
// packages/theme/src/tokens.ts
export const themes = {
  light: {
    bg: '#FFFBF5', surface: '#FFFFFF', header: '#F6E7CC',
    primary: '#E0982C', onPrimary: '#2A1009',
    strong: '#2A1009', onStrong: '#FFFBF5',
    text: '#2A1009', textMuted: '#6E5A4E', accentText: '#8A5A0A',
    border: '#EADFD2', success: '#2E7D4F', danger: '#B3362C',
  },
  dark: {
    bg: '#15100D', surface: '#221914', header: '#2E2119',
    primary: '#EDAA45', onPrimary: '#1C0B05',
    strong: '#F6E7CC', onStrong: '#2A1009',
    text: '#F7EEE4', textMuted: '#BFAE9F', accentText: '#EDAA45',
    border: '#3D2E24', success: '#5BBE84', danger: '#EF7B70',
  },
} as const;

export type ThemeMode = 'system' | 'light' | 'dark';
export type Theme = (typeof themes)['light' | 'dark'];
```

Mobile reads these through a `useTheme()` hook; the two web apps get the same values as CSS variables under `:root` and `[data-theme='dark']`. The Gabfix client app is locked to light mode (`"userInterfaceStyle": "light"` in `app.json`), so every lifted screen has its hardcoded colors replaced with tokens and the setting changes to `automatic`.

### Shape and type

- Corners: 16 px on cards, 24 px on sheets and onboarding cards, fully rounded on buttons and chips.
- Onboarding cards are frosted glass over full-screen photography, as in Cafe Javas. Photos are Twin Cakery’s own cakes and bakes.
- Headings in a rounded geometric sans (Nunito Sans or similar), body in Inter. The logo lettering is used only in the logo.
- Theme switch lives in More > Settings: System, Light, Dark.

## 5. Customer app

The customer app looks and moves like Cafe Javas, in Twin Cakery colors, with the cart pinned to the top right on every shopping screen.

### 5.1 Onboarding and sign-in

1. **Splash.** Twin Cakery logo centered over a faded photo of bakes.
2. **Hello.** Full-screen photo with rising animation: “Hello. Start your Twin Cakery journey with something sweet today.” Advances by itself after about 2 seconds.
3. **Choose your region.** Frosted card with the Uganda flag pill.
4. **Enter your phone number.** Frosted card: `+256` prefix, number field, “Send code via WhatsApp” toggle (SMS by default), **Next**. Under it, “or continue with” and the social buttons. At the bottom, “Skip, continue as guest”.
5. **Enter the code.** Four boxes, masked number, 60-second countdown, Resend, and “Receive via SMS” when the code went to WhatsApp. Submits by itself on the last digit and shows the green “verified” toast.
6. **Personal info** (new accounts only). First name, last name, email, date of birth (optional, powers birthday offers), **Sign up**. After a social sign-in the name and email come prefilled and only the phone is asked for.
7. **Select service type.** Delivery, Pickup or Bring to my car, with Skip.
8. **When would you like it?** Order now, or Schedule order, which opens the date and time sheet.
9. **Home.**

### 5.2 Sign-in methods

| Button | How it works | Status |
| --- | --- | --- |
| Continue with phone (SMS) | Lift Gabfix `POST /auth/otp/request` and `/auth/otp/verify` | Code exists. SMS sending is stubbed in Gabfix, with the Zavu integration commented out ready to restore |
| Continue with WhatsApp | Same OTP flow, delivered over the WhatsApp Business API with an approved authentication template. WhatsApp has no “log in with” OAuth | New delivery channel; needs a WhatsApp Business account |
| Continue with Google | Lift Gabfix `use-google-sign-in.ts`, `google-auth.ts`, `/auth/google` | Code exists |
| Continue with X | Supabase Auth has a built-in `x` provider (OAuth 2.0) ([docs](https://supabase.com/docs/guides/auth/social-login/auth-twitter)) | New, small. Needs an X developer app |
| Continue with Instagram | **Not possible for ordinary customers.** Meta shut down the only API for personal Instagram logins on 4 December 2024 ([Meta](https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api)) | Dropped, with no replacement |
| Continue with Apple (iOS only) | Supabase Auth `apple` provider | Not in version 1. Add it if App Store review asks for it under guideline 4.8 |

### 5.3 Code autofill

- **iOS:** `textContentType="oneTimeCode"`. Already in the Gabfix `code-input.tsx`; the keyboard offers the code above the keys.
- **Android, SMS:** `autoComplete="sms-otp"` is already there, but reliable fill needs Google’s SMS Retriever API (zero tap) in a development build, with the app hash appended to the SMS.
- **WhatsApp codes:** one-tap fill uses the autofill button on Meta’s authentication template, Android only. On iOS the customer copies the code.

```tsx
// apps/customer/src/features/auth/use-otp-autofill.ts
export function useOtpAutofill(length: number, onCode: (code: string) => void) {
  useEffect(() => {
    if (Platform.OS !== 'android') return; // iOS is handled by textContentType
    const sub = smsRetriever.listen((message) => {
      const match = message.match(new RegExp(`\\b\\d{${length}}\\b`));
      if (match) onCode(match[0]);
    });
    return () => sub.remove();
  }, [length, onCode]);
}
```

### 5.4 Screens and routes

| Screen | Route | Layout from | Content |
| --- | --- | --- | --- |
| Home | `(tabs)/home` | Cafe Javas home + 8 to 8 header | Avatar and welcome, logo, bell and **cart** at right; address and Delivery/Pickup pill; search; promo carousel; “You may like this” cards with + Add; floating Order now |
| Menu | `(tabs)/menu` | Cafe Javas menu | Search, category cards with photo (Celebration cakes, Cupcakes, Pastries, ...), then subcategory chips and product rows |
| Product | `product/[id]` | Cafe Javas product + 8 to 8 stock label | Photos, breadcrumb, price, quantity, size / flavor / filling options, optional extras (candles, topper, message on cake), “In stock” or “Ready in 24 hours”, sticky Add to order |
| Custom cake | `custom` | New, in the Cafe Javas style | Occasion, servings, tiers, flavor, reference photos, message, date, budget. Submits a quote request |
| Cart | `cart` | Cafe Javas Verify Order, simplified | See 5.5 |
| Checkout | `checkout` | Cafe Javas Confirm & Pay + Gabfix payments | See section 6 |
| Order tracking | `orders/[id]` | Gabfix `booking/[id].tsx` | Received, Confirmed, Baking, Decorating, Ready, On the way or Ready for pickup, Completed |
| Reorder | `(tabs)/orders` | Cafe Javas Reorder tab | Active and past orders, one-tap reorder, receipts |
| Rewards | `(tabs)/rewards` | Cafe Javas Rewards | Points, levels, benefits, and buying or redeeming gift cards |
| More | `(tabs)/more` | Cafe Javas More | Track order, address book, favorites, occasions reminders, feedback, chat support, FAQs, settings |
| Address | `addresses/*` | Cafe Javas map + Glovo labels | Map pin, search, Home/Work/Other, plot, building, landmark, directions, voice note, location photo, drop-off preferences |
| Notifications | `notifications` | Gabfix | In-app inbox behind the bell |

Bottom tabs, as in Cafe Javas: **Home, Reorder, Menu, Rewards, More**.

### 5.5 Cart

The cart icon sits at the top right with a live count and is rendered by the shared header, so it is on Home, Menu, category, product and search screens without each screen adding it. The cart screen has five blocks and nothing else:

1. **Fulfilment line:** Delivery to Work, Today 4:30 PM, with Change.
2. **Items:** photo, name, chosen options in one muted line, price, stepper, swipe to remove.
3. **Note:** a single “Add a note or message on the cake” row that expands.
4. **Goes well with:** one horizontal row of at most 6 products.
5. **Total:** subtotal, delivery fee, total, and a sticky chocolate **Checkout** button.

Left out from Cafe Javas: cutlery toggle, membership banners, TIN field (moves to checkout under “Invoice details”) and the loyalty card (moves to checkout). Empty state shows the logo mark and a Browse menu button.

```ts
// packages/domain/src/cart.ts
export type CartLine = {
  key: string;                 // productId + sorted option ids, so same choices merge
  productId: string;
  optionIds: string[];
  quantity: number;
  note?: string;
};

export const lineKey = (productId: string, optionIds: string[]) =>
  `${productId}:${[...optionIds].sort().join(',')}`;

// The client total is for display only. The api function re-prices every line
// from the catalogue when the order is placed.
```

The cart is a persisted Zustand store (the state library Gabfix uses), so it survives app restarts and guest-to-account sign-in.

## 6. Payments

Payments are lifted from Gabfix almost whole: its screens, saved methods, deposit logic and Pesapal adapter already exist. The main change is that an intent belongs to an order instead of a booking.

### Flow

1. **Confirm & Pay.** Cafe Javas layout: order details with Change links, payment summary, payment method, cancellation policy.
2. **Choose a method.** Gabfix `payment-method-sheet.tsx`: MTN MoMo, Airtel Money, Visa card, with saved numbers from `momo-number-picker.tsx`. Cash on delivery for orders with ready items only.
3. **Full or deposit.** Ready products are paid in full. Custom and large cakes can take a deposit using Gabfix `config/payments.ts` (today: at least 30% and at least UGX 20,000), with the balance due before dispatch.
4. **Start the intent.** `POST /orders/:id/payments/intents` with an idempotency key. The function computes the amount; the app never sends it.
5. **Pay on Pesapal** in an in-app browser, which returns to `twincakery://payment/return`.
6. **Wait, then show the result.** Gabfix `payment/[id].tsx` pending, success and failure states. The server asks Pesapal for the real status before settling.
7. **Receipt.** Gabfix `receipt.ts` and `receipt-export.ts`, with the Twin Cakery invoice number.

### What changes in the lifted code

| Gabfix | Twin Cakery |
| --- | --- |
| `payment_intents.booking_id` | `payment_intents.order_id` |
| `POST /bookings/:id/payments/intents` | `POST /orders/:id/payments/intents` |
| Balance collected after the service | Balance collected before dispatch or at pickup |
| Settlement writes a `payments` row | Settlement also posts to the Twin Cakery ledger (`journal_entries`: deposit to `2010 Customer deposits`, revenue on completion) |
| Tips to technicians | Dropped |
| `gabfix://payment/return` | `twincakery://payment/return` |

### Settlement rule

```ts
// supabase/functions/api/payments/settle.ts
export async function applyProviderVerdict(intentId: string) {
  const intent = await intents.get(intentId);
  if (intent.status !== 'pending') return intent;           // replay-safe

  const event = await gateway.fetchStatus(intent.provider_reference);
  if (!event) return intent;                                // still open

  // One database transaction: payment row, order.payment_status,
  // ledger entry, outbox row for the push notification.
  return event.status === 'paid'
    ? db.rpc('order_payment_settle', { p_intent: intentId, p_amount: event.amount })
    : db.rpc('order_payment_fail', { p_intent: intentId, p_reason: event.reason });
}
```

Until Pesapal keys are added, `PAYMENT_PROVIDER=fake` uses the simulator that already ships in Gabfix, so the whole flow is testable.

## 7. Operations mobile app

The Ops app is for doing today’s work from a phone; setup and reporting stay on the web. The shell (staff sign-in, capability guards, offline queue, push) comes from the Gabfix `erp-app`, and the workflows come from the Twin Cakery ERP.

| Tab | Screens | Logic from |
| --- | --- | --- |
| Today | Orders due today, late orders, low-stock alerts, cash to hand over | Twin Cakery `dashboard.tsx`, `stock-alerts.ts` |
| Orders | New orders to accept, custom requests to quote, walk-in / phone order entry, order detail, call or WhatsApp the customer | `routes/orders.ts`, `order-proposals.ts`, `quotations.ts`; card layout from `order-mobile-card.tsx` |
| Production | Board: Queued, Baking, Decorating, Ready. Start a job, log materials used, record wastage, mark ready | `routes/production.ts`, `lib/production-stage.ts` |
| Stock | Ingredients and packaging with reorder levels, finished goods on the shelf, stock in, adjustment, wastage | `routes/inventory.ts` (ledger), `purchasing.ts` for receiving |
| More | Deliveries and dispatch, rider view, customers, notifications, profile, theme | `routes/deliveries.ts`, `customers.ts`; Gabfix `action-queue.ts` for offline updates |

Tabs and actions are filtered by role, using the four roles already defined in the ERP:

| Role | Today | Orders | Production | Stock | Deliveries |
| --- | --- | --- | --- | --- | --- |
| Admin / Proprietor | Full | Full | Full | Full | Full |
| Production Manager | Own | View, confirm | Full | Adjust, receive | Full |
| Sales Manager | Own | Create, quote | View | View | View |
| Customer Service | Own | Create, follow up | View | View | View |

These are starting defaults; exact grants are copied from migrations `014` to `035` and stay editable in the operations center under Roles. A **Rider** role that sees only assigned deliveries is proposed as new.

Also required in version 1:

- **Chat** under More, with an unread badge: the inbox of customer conversations, adapted from `GF/erp-app/src/app/(app)/chat/`. Open to Admin, Sales Manager and Customer Service.
- **Bring to my car** on order detail and Today: show the car details, and move the order to the top with an alert when the customer taps “I’ve arrived”. Staff then mark it handed over.
- **Gift cards and points** on walk-in and phone orders: staff can redeem a gift card code and credit points to the customer’s phone number. Balances are checked server-side.

## 8. Operations center and public website

Both web apps already exist in the Twin Cakery repo on React 19 and Vite 8. They are kept, re-themed, and moved from the Express API to Supabase.

### Operations center (PWA)

Starts from `erp-interface-design`, which already has a manifest, service worker, web push and a dark mode.

| Section | Pages | State today |
| --- | --- | --- |
| Overview | Dashboard, analytics | Exists |
| Sales | Orders, website and app requests, quotations, inquiries | Exists; app orders are a new source |
| Customers | CRM profiles, order history, interactions, occasions, feedback, follow-up reminders | Exists |
| Kitchen | Production board, job costs, wastage, recipes | Exists |
| Supply | Inventory ledger, finished goods, suppliers, purchase orders, goods receipts | Exists, except finished goods |
| Delivery | Scheduling, dispatch, riders, cash handovers, delivery zones with editable fees and per-order fee override | Exists, except zones |
| Finance | Payments, invoices, credit notes, expenses, ledger, P&L, period close | Exists; add Pesapal reconciliation from Gabfix |
| Catalogue | Categories, products, options and prices, photos, availability, lead times | Exists; add priced options and lead times |
| Customer app | Home banners, promos and discount codes, push campaigns, app settings, force update | New; promos adapt from Gabfix |
| Website | Pages and hero content, blog, courses, events, offers, enquiries inbox | Blog exists; courses, events and offers editors are new |
| Team | Staff, roles and permissions, payroll, audit log | Exists |

Three more sections are new in version 1:

- **Gift cards:** issue, view balance and redemption history, disable a code. Every balance change is a ledger row.
- **Rewards:** earn rate, levels, per-customer points history, manual adjustment with a reason and audit log entry.
- **Chat:** customer conversations with assignment to a staff member and a link to the related order.

On a phone browser it uses the mobile card layouts already specified in the repo (`Mobile_Order_Cards.md`, `Production_Mobile_Cards.md`, `Mobile_Kanban_Board.md`).

### Public website (PWA)

Starts from `sweet-moments-cakery-web`. It reads published content from Supabase and writes only enquiries and requests.

| Page | Today | Change |
| --- | --- | --- |
| Home, About, Contact | Built | Re-theme, content editable from the operations center |
| Cakes / catalogue | Built, reads ERP catalogue | Read the shared Supabase catalogue; add “Order in the app” links |
| Order | Built, creates an order proposal | Same form, lands in the same requests inbox as app custom cakes |
| Courses | Enquiry form only, no dates or fees | Course list, sessions with dates, fees and seats, enrolment paid online through Pesapal. A seat is held while payment is pending |
| Events, Offers | Built as pages | Driven by records from the operations center |
| Blog | Built, managed from ERP | Keep as is |

The website needs a manifest and service worker added to be installable.

## 9. Supabase backend

The Twin Cakery schema ports over mostly as is, since it is already Postgres. What gets replaced is the Express layer around it.

### Schema

| Domain | Kept from Twin Cakery migrations | Added |
| --- | --- | --- |
| Identity | `roles`, `permissions`, `role_permissions` | `profiles` linked to `auth.users` (replaces `users.password_hash`), `customers.auth_user_id` |
| Catalogue | `catalogue_categories`, `product_types`, `products`, `option_definitions`, `option_values`, recipes | `option_values.price_delta`, `products.fulfilment` (`stock` or `made_to_order`), `products.lead_time_hours` |
| Sales | `orders`, `order_items`, `order_status_history`, `quotations`, `inquiries`, `order_proposals` | `orders.source` (app, website, walk\_in, phone), `promo_codes`, gift\_cards, gift\_card\_transactions, loyalty\_transactions |
| Kitchen | `production_jobs` and its steps, consumption, costs, wastage, quality checks |  |
| Stock | `inventory_items`, `inventory_transactions`, `stock_reservations`, purchasing tables | `finished_goods_transactions` for shelf products |
| Money | `payments`, `invoices`, `credit_notes`, `journal_*`, `expenses`, `cash_handovers` | `payment_intents`, `payment_gateway_ipn` from Gabfix |
| Delivery | `deliveries`, `customer_addresses` | `customer_addresses.lat/lng` and drop-off fields, `delivery_zones` |
| Website | `blog_categories`, `blog_posts` | `courses`, `course_sessions`, `enrolments`, `events`, `offers`, `banners` |
| Messaging | `notifications`, preferences, templates, `push_subscriptions` | `device_tokens` and chat tables from Gabfix, `outbox` |
| Audit | `audit_logs` |  |

### Order lifecycle

The existing `OrderStatus` values are reused. The product-business change is a branch: items already on the shelf go from confirmed straight to ready.

*Diagram: Shelf items skip the kitchen, baked-to-order items go through it (order lifecycle)*

A mixed order goes through the kitchen and becomes ready when its last made-to-order item is done. Cancellation is allowed from any state before baking starts; after that it needs a manager.

### Confirming an order is one transaction

The current ERP keeps an in-memory store beside Postgres and runs confirm side effects (invoice, stock reservation, production job) as best effort, so one can fail while the order still shows confirmed. In the new backend they succeed or fail together:

```sql
create or replace function public.confirm_order(p_order text, p_actor uuid)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'CONFIRMED' then return o; end if;          -- idempotent
  if o.status <> 'AWAITING_CONFIRMATION' then
    raise exception 'invalid_transition: %', o.status;
  end if;

  perform reserve_stock_for_order(p_order);
  perform create_production_jobs_for_order(p_order);        -- made-to-order lines only
  perform issue_invoice_for_order(p_order);

  update orders set status = 'CONFIRMED', updated_at = now()
   where id = p_order returning * into o;
  insert into order_status_history (id, order_id, previous_status, new_status, changed_by)
  values (gen_random_uuid()::text, p_order, 'AWAITING_CONFIRMATION', 'CONFIRMED', p_actor::text);
  return o;
end $$;

revoke all on function public.confirm_order(text, uuid) from public, anon, authenticated;
```

### Row-level security

| Who | Can read | Can write directly |
| --- | --- | --- |
| Anonymous | Visible catalogue, published website content | Nothing; enquiries go through the function |
| Customer | Own profile, addresses, orders, payments, notifications | Own profile, addresses, favorites |
| Staff | What their role’s permissions allow | Low-risk fields; status, stock and money go through the function |
| Service role (edge function only) | All | All |

Recipes, costs, margins and supplier prices are never readable by customers or anonymous users.

```sql
create policy "customers read own orders" on public.orders
for select to authenticated using (
  customer_id in (select id from public.customers where auth_user_id = auth.uid())
);

create policy "staff read orders" on public.orders
for select to authenticated using (public.has_permission('orders.view'));
```

### Edge function routes

One `api` function on Hono, as in Gabfix, split into modules so it doesn’t become a 5,500-line file like Gabfix’s `index.ts`.

| Module | Main routes |
| --- | --- |
| `auth/` | `/auth/otp/request`, `/auth/otp/verify`, `/auth/google`, `/auth/refresh`, staff access |
| `orders/` | `POST /orders`, `/orders/:id/confirm`, `/orders/:id/cancel`, `/orders/:id/repeat` |
| `production/` | `/jobs/:id/start`, `/jobs/:id/materials`, `/jobs/:id/wastage`, `/jobs/:id/ready` |
| `inventory/` | `/adjustments`, `/receipts`, `/finished-goods` |
| `deliveries/` | `/deliveries/:id/dispatch`, `/complete`, `/fail` |
| `payments/` | `/orders/:id/payments/intents`, `/payments/intents/:id`, `/payments/pesapal/ipn` |
| `public/` | `/enquiries`, `/custom-requests`, `/enrolments` (rate limited) |
| `notify/` | `/device-tokens`, outbox dispatcher |

## 10. Push notifications

Staff get push on the Ops app and on the web dashboard, customers get it on the customer app, and all of it is sent from one outbox. The mobile side lifts Gabfix’s Expo push code; the web side lifts Twin Cakery’s existing web push.

| Event | Customer app | Ops app | Web dashboard | Who on staff |
| --- | --- | --- | --- | --- |
| New order placed | Order received | Yes | Yes | Admin, Sales, Customer Service |
| New custom cake request or website enquiry | Request received | Yes | Yes | Sales, Customer Service |
| Quote ready | Yes |  |  |  |
| Order confirmed | Yes | Yes | Yes | Production |
| Baking / decorating started | Yes |  | Yes |  |
| Order ready | Yes | Yes | Yes | Sales, rider |
| Rider assigned / out for delivery | Yes | Yes (rider) | Yes | Assigned rider |
| Delivered or collected | Yes, with a rating prompt |  | Yes | Admin |
| Payment received or failed | Yes | Yes | Yes | Admin, Sales |
| Order cancelled | Yes | Yes | Yes | Admin, Production |
| Low stock |  | Yes | Yes | Admin, Production |
| Order due in 3 hours, not ready |  | Yes | Yes | Production, Admin |
| Course enrolment |  |  | Yes | Admin |
| Promo or campaign | Opt-in only |  |  |  |

Events not in the table above, also required:

- New chat message from a customer: Ops app and web dashboard, to the assigned staff member or to Customer Service if unassigned.
- New chat reply from staff: customer app.
- Customer tapped “I’ve arrived” (Bring to my car): Ops app and web dashboard, critical channel, to Sales and Customer Service.
- Gift card received or points earned: customer app.

### How a push is sent

1. The same transaction that changes the order writes a row to `outbox`.
2. A dispatcher (pg\_cron + `pg_net`, as in Gabfix) resolves recipients from roles and notification preferences.
3. It writes the in-app notification, then sends through Expo for `device_tokens` and through VAPID web push for `push_subscriptions`.
4. Tapping the notification deep-links to the order, job or stock item.

```ts
// supabase/functions/api/notify/events.ts
export const events = {
  'order.placed': {
    staff: { permission: 'orders.confirm', channel: 'critical' },
    link: (e: { orderId: string }) => ({ ops: `/orders/${e.orderId}`, web: `/orders/${e.orderId}` }),
  },
  'order.ready': {
    customer: { title: 'Your order is ready', channel: 'critical' },
    staff: { permission: 'deliveries.dispatch', channel: 'critical' },
    link: (e: { orderId: string }) => ({ customer: `/orders/${e.orderId}` }),
  },
  'stock.low': {
    staff: { permission: 'inventory.view', channel: 'routine' },
    link: (e: { itemId: string }) => ({ ops: `/stock/${e.itemId}`, web: `/inventory/${e.itemId}` }),
  },
} as const;
```

Android channels (critical, routine, promotions) and the “ask at the right moment, snooze 30 days on Not now” permission prompt come unchanged from Gabfix `lib/push.ts`. The customer app asks after the first order is placed, not on launch.

## 11. Code reuse map

Every path below was checked against the uploaded zips. **Copy** means it moves over with theme and naming changes only, **Adapt** means the logic stays and the data model changes, **New** means neither repo has it.

`GF` = `gabfix-eco-main`, `TC` = `twin_cakery_production-main`, `ERP` = `TC/erp-interface-design/src`.

### Customer app

| Feature | Source | Action |
| --- | --- | --- |
| UI kit (buttons, sheets, toasts, inputs, empty and error states) | `GF/client-app/src/components/ui/` | Copy |
| Bottom tab bar | `GF/client-app/src/components/navigation/brand-tab-bar.tsx` | Adapt to the five tabs |
| OTP screen and code boxes | `GF/client-app/src/app/otp.tsx`, `components/auth/code-input.tsx` | Adapt to the frosted card and 4 digits |
| Add phone after social login | `GF/client-app/src/app/add-phone.tsx` | Copy |
| Google sign-in | `GF/client-app/src/hooks/use-google-sign-in.ts`, `lib/google-auth.ts`, `lib/pkce.ts` | Copy |
| Social buttons | `GF/client-app/src/components/auth/social-button.tsx` | Adapt, add WhatsApp and X |
| Session and API client | `GF/client-app/src/store/session.ts`, `lib/session-storage.ts`, `lib/api/client.ts` | Copy |
| Address book and places search | `GF/client-app/src/app/addresses/`, `store/addresses.ts`, `components/booking/address-search.tsx`, `lib/api/places.ts` | Adapt, add labels and drop-off preferences |
| Schedule sheet parts | `GF/client-app/src/components/booking/date-strip.tsx`, `slot-chips.tsx` | Adapt, add lead-time rules |
| Payment screen | `GF/client-app/src/app/payment/[id].tsx` | Adapt booking to order |
| Payment methods | `GF/client-app/src/components/wallet/`, `components/payment/momo-number-picker.tsx`, `app/profile/payments.tsx`, `store/payment-methods.ts` | Copy |
| Deposit rules | `GF/client-app/src/config/payments.ts` | Adapt |
| Receipts | `GF/client-app/src/lib/receipt.ts`, `lib/receipt-export.ts` | Adapt |
| Order tracking screen | `GF/client-app/src/app/booking/[id].tsx` | Adapt to order statuses |
| Notifications inbox and push | `GF/client-app/src/app/notifications.tsx`, `store/notifications.ts`, `lib/push.ts`, `lib/api/push.ts` | Copy |
| Help, FAQ, tickets | `GF/client-app/src/app/help/` | Copy, rewrite the content |
| Splash and onboarding cards, home, menu, product page, cart, custom cake request, rewards | Cafe Javas screenshots | New UI |
| WhatsApp code delivery, X sign-in, Android SMS Retriever |  | New |

In-app chat (customer app, Ops app and operations center) is also in version 1: adapt `GF/client-app/src/app/chat/`, `GF/client-app/src/lib/chat.ts`, `GF/erp-app/src/app/(app)/chat/` and Gabfix migration `20261127120000_booking_chat.sql`, with threads attached to an order instead of a booking. Gift cards and rewards points are new.

### Ops app

| Feature | Source | Action |
| --- | --- | --- |
| App shell and staff sign-in | `GF/erp-app/src/app/(auth)/`, `store/auth.tsx` | Copy |
| Role guards | `GF/erp-app/src/lib/capabilities.ts`, `components/require-capability.tsx` | Adapt to Twin Cakery permission keys |
| Offline queue and cache | `GF/erp-app/src/lib/action-queue.ts`, `lib/query-persistence.ts` | Copy |
| Staff push | `GF/erp-app/src/lib/push.ts` | Copy |
| Order cards and flows | `ERP/components/erp/order-mobile-card.tsx`, `TC/server/routes/orders.ts` | Adapt to React Native |
| Production board | `ERP/components/erp/production-view.tsx`, `ERP/lib/production-stage.ts` | Stage logic: Copy. UI: Adapt |
| Stock | `ERP/components/erp/inventory-view.tsx`, `TC/server/routes/inventory.ts` | Adapt |
| Deliveries | `ERP/components/erp/deliveries-view.tsx`, `TC/server/routes/deliveries.ts` | Adapt |
| Finished goods on the shelf |  | New |

### Operations center and website

| Feature | Source | Action |
| --- | --- | --- |
| All ERP module views | `ERP/components/erp/` | Adapt data calls to `api-client`, re-theme |
| PWA manifest, service worker, web push hook | `TC/erp-interface-design/public/`, `ERP/hooks/usePush.ts` | Copy |
| Promos and discount codes | `GF/admin-web/src/pages/Promos.tsx` | Adapt |
| Payment reconciliation | `GF/admin-web/src/pages/Payments.tsx` | Adapt |
| Public site pages and shell | `TC/sweet-moments-cakery-web/src/pages/`, `src/components/cakery/` | Copy, re-theme, point at Supabase |
| Course sessions and enrolment; events and offers editors; banners |  | New |

### Backend

| Feature | Source | Action |
| --- | --- | --- |
| Schema | `TC/server/migrations/` | Adapt into Supabase migrations, add RLS |
| Costing, ledger, invoices | `TC/server/services/costing.service.ts`, `ledger.service.ts`, `invoice.service.ts` | Adapt into edge modules and SQL functions |
| Order business rules | `TC/server/services/business.service.ts` | Adapt, move side effects into transactions |
| Web push sender | `TC/server/services/push.service.ts` | Adapt to Deno |
| OTP and SMS | `GF/backend/supabase/functions/api/sms.ts`, `customer-phone.ts` | Copy, add the WhatsApp channel |
| Staff access codes | `GF/backend/supabase/functions/api/staff-access.ts` | Adapt to four roles |
| Payment gateway and Pesapal | `GF/backend/supabase/functions/api/payment-gateway.ts`, migrations `20261128150000`, `20261204090000` | Copy, rename booking to order |
| Device token registration | `GF/backend/supabase/migrations/20261211090000_register_device_token.sql` | Copy |
| Realtime publication | `GF/backend/supabase/migrations/20261125202000_realtime_publication.sql` | Adapt to orders, jobs, deliveries |

## 12. Build phases

The build is stub-first: phases 1 to 5 need nothing installed beyond Node and Expo, and Docker is first needed in phase 6.

1. **Foundation.** Monorepo, theme package with light and dark, domain types, `api-client` with stubs and sample Twin Cakery products. Done when all four apps open in both themes.
2. **Customer app.** Onboarding, sign-in screens, home, menu, product, cart, checkout with the fake payment provider, tracking. Done when a guest can go from splash to a paid test order.
3. **Ops app.** Staff sign-in, orders, production board, stock, deliveries. Done when that test order can be taken from confirmed to delivered.
4. **Operations center.** Re-themed ERP on `api-client`, plus the Customer app and Website sections. Done when a product added here appears in the customer app.
5. **Public website.** Re-themed site, courses with sessions, content from the operations center, PWA. Done when a course created in the operations center appears on the site.
6. **Supabase.** Migrations, RLS, edge function, Auth, Realtime, on your PC with Docker. Done when `BACKEND=supabase` runs the phase 2 to 5 checks unchanged and RLS tests pass.
7. **Live integrations.** Pesapal sandbox then live, SMS provider, WhatsApp Business, Google, X, Expo push, web push.
8. **Launch.** Import existing Twin Cakery data, staff training pass, store builds with EAS, privacy policy and account deletion screens for store review.

Where the later additions land: rewards points, gift cards, in-app chat and Bring to my car are built on stubs in phase 2 (customer side), phase 3 (staff side) and phase 4 (operations center), then wired to Supabase in phase 6. Each phase is not done until its part of these works in both themes.

## 13. Conflicts and interview questions

All three interview rounds were settled on 17 December 2026. The decisions below are what the build follows.

### Round 1: where the references disagree

| # | Question | Decision (17 Dec) |
| --- | --- | --- |
| 1 | What replaces Instagram login? | Nothing. Sign-in is phone, WhatsApp, Google and X, with no Apple login for now. Known risk: App Store review may reject the iOS build under guideline 4.8 |
| 2 | How is the sign-in screen laid out? | Cafe Javas phone card with the WhatsApp toggle, social buttons under Next |
| 3 | Which checkout flow? | Cafe Javas, simplified: Verify Order, then Confirm & Pay, without the upsells |
| 4 | When does the customer pay? | Ready items: in full or cash on delivery. Custom cakes: deposit first, no cash-only |

### Round 2: how Twin Cakery operates

| # | Question | Decision (17 Dec) |
| --- | --- | --- |
| 5 | Which fulfilment options? | Delivery, Pickup and Bring to my car. No Dine In. Bring to my car adds car details at checkout and an “I’ve arrived” button that pushes to staff |
| 6 | One location or several branches? | One, with the schema ready for more |
| 7 | Shelf or bake to order? | Both, with lead time set per product |
| 8 | Who delivers, and how is the fee set? | Own riders with a Rider role; fee by zone, adjustable on the fly: zone rates can change at any time and staff can override the fee on a single order, with the change audit-logged |

### Round 3: scope of version 1

| # | Question | Decision (17 Dec) |
| --- | --- | --- |
| 9 | Are Rewards, gift cards and a wallet in version 1? | Rewards points and gift cards in version 1. Customer wallet later |
| 10 | Are course seats paid online or by enquiry? | Paid online: pick a session on the website and pay through the same Pesapal flow |
| 11 | Does existing data come over? | Everything: customers, orders, products, recipes, stock and finance, imported in phase 8 |
| 12 | Is in-app chat in version 1? | Yes, lifted from Gabfix. Customers write from More or from an order; staff reply from the Ops app or the operations center |

### Still needed from you

- [ ] The Cafe Javas onboarding video (it wasn’t in the zip)
- [ ] 8 to 8 cart and checkout screenshots, if you want that flow
- [ ] Product photos and a few hero photos of Twin Cakery cakes for onboarding and home

### Before any of this goes into a Git repo

- [ ] `gabfix-eco-main` contains a Google OAuth client secret file (`client_secret_*.json`) at its root. Rotate the secret and remove the file
- [ ] `gabfix-eco-main` has a file named `S` at its root that the repo’s own notes identify as a cookie jar. Delete it
- [ ] `twin_cakery_production-main` contains a `.env` and a `backups/` folder of database dumps. Keep both out of the new repo, since the dumps may hold customer data
