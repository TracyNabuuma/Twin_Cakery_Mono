// Public Supabase Storage URL base used by the admin-web app for images that live in
// the twin-cakery-images bucket. It follows the configured Supabase URL, so the same
// build works against the local stack and a hosted project.
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54331').replace(/\/$/, '');

export const SUPABASE_STORAGE_BASE = `${SUPABASE_URL}/storage/v1/object/public/twin-cakery-images`;

export const BRAND_ANIMATION_PATH = 'brand/dummy-slice.gif';
export const BRAND_ANIMATION = `${SUPABASE_STORAGE_BASE}/${BRAND_ANIMATION_PATH}`;

export const BRAND_LOGO =
  `${SUPABASE_STORAGE_BASE}/brand/twin-cakery-logo.png`;
export const FAVICON =
  `${SUPABASE_STORAGE_BASE}/favicons/favicon.png`;
export const ICON_192 =
  `${SUPABASE_STORAGE_BASE}/favicons/icon-192.png`;
export const ICON_512 =
  `${SUPABASE_STORAGE_BASE}/favicons/icon-512.png`;
export const ICON_MASKABLE_512 =
  `${SUPABASE_STORAGE_BASE}/favicons/icon-maskable-512.png`;
export const MOBILE_LOGO =
  `${SUPABASE_STORAGE_BASE}/mobile/twin-cakery-logo.jpg`;
export const BAKERY_HERO =
  `${SUPABASE_STORAGE_BASE}/website/bakery-hero.jpg`;
export const BAKING_CLASS =
  `${SUPABASE_STORAGE_BASE}/website/baking-class.jpg`;
export const CAKE_COLLECTION =
  `${SUPABASE_STORAGE_BASE}/website/cake-collection.jpg`;

