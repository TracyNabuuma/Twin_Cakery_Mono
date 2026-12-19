# Production auth plan (Phase 6 tail)

## Current state (dev only)
- OTP is always `1234`. It is returned in `devCode` by the edge function.
- Tokens are `stub-token-<id>` (customer) and `staff-token-<id>` (staff).
- Guest token is `guest-token`.
- No real SMS, WhatsApp, Google or X login yet.

## Before production
1. Turn off `devCode` in `auth/requestOtp` and `auth/completePhone`. Do not return the code in the response.
2. Add a real SMS provider (Twilio) in Supabase Auth, or keep OTP in the edge function and call the provider there.
3. Add WhatsApp OTP via a provider (Twilio WhatsApp or a local gateway).
4. Add Google and X OAuth in Supabase Auth. Map the returned identity to a customer row.
5. Replace `stub-token-*` with real Supabase access tokens. Use `supabase.auth.signInWithOtp` and store the session.
6. Staff login: keep access codes, but verify them against a hashed column. Add a password option for admin-web.
7. Rotate the local publishable/secret keys for any shared or production project.
8. Add rate limits on OTP requests (already in Supabase config; tune for production).

## Order of work
1. SMS OTP first (covers most users).
2. WhatsApp OTP (common in Uganda).
3. Google/X OAuth (optional convenience).
4. Staff password login for admin-web.

## Keep for now
- Dev OTP `1234` stays for local testing only. Gate it behind a `DEV_AUTH` flag.