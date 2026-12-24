# Production auth plan (Phase 6 tail)

## Done (23 Dec 2026)

- Customer and staff sessions are real Supabase Auth (GoTrue) sessions. The edge function issues an access token, refresh token and expiry. Fake `stub-token-*`, `staff-token-*` and `guest-token` tokens are gone.
- `/admin/*` needs an active staff token with role `admin` (image upload is open to any active staff, because the Ops app also uses it).
- `/ops/*` needs any active staff token.
- `/auth/me`, `/auth/updateProfile`, `/auth/completePhone` read the customer from the `Authorization: Bearer <token>` header.
- OTP challenges, sign-up tokens and phone-verify tokens are signed and expire after 5 minutes.
- Staff access codes are stored as SHA-256 hashes (`sha256:<hex>`). Old plain codes are hashed on the next successful sign-in.
- Remote secrets `AUTH_ADMIN_KEY` (legacy service_role JWT) and `AUTH_ANON_KEY` (legacy anon JWT) let the edge function call GoTrue admin routes. New `sb_secret_` keys are rejected by GoTrue as Bearer tokens.
- The fixed OTP `1234` is still used while `DEV_AUTH` is on (default on). Set the function secret `DEV_AUTH=0` to turn it off.

## Before production

1. Add a real SMS provider (Twilio) in Supabase Auth, or call the provider from the edge function. Turn `DEV_AUTH=0` and remove the fixed OTP.
2. Add WhatsApp OTP via a provider (Twilio WhatsApp or a local gateway).
3. Add Google and X OAuth in Supabase Auth. Map the returned identity to a customer row.
4. Staff login: keep access codes, but add a password option for admin-web (GoTrue email/password).
5. Rotate keys for the production project. The legacy JWT keys expire in 2036; plan the move to new keys.
6. Add rate limits on OTP requests (tune Supabase Auth settings for production).

## Remaining security work (not started)

- Customer routes still accept `customerId` from the body (`orders/list`, `addresses/*`, `chat/*`, `notifications/*`, `rewards/*`, `orders/*`, `payments/*`). They should take the customer from the Bearer token and check ownership.
- Payments still use the fake provider.

## Order of work

1. SMS OTP first (covers most users).
2. Customer ownership checks on customer routes.
3. WhatsApp OTP (common in Uganda).
4. Google/X OAuth (optional convenience).
5. Staff password login for admin-web.

## Keep for now

- Dev OTP `1234` stays for local testing and remote testing only while `DEV_AUTH=1`. Gate it behind the `DEV_AUTH` flag (done).
