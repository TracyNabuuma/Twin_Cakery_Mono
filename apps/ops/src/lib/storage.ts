// Public Supabase Storage URL base for images in the shared twin-cakery-images bucket.
const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54331').replace(/\/$/, '');

export const SUPABASE_STORAGE_BASE = `${SUPABASE_URL}/storage/v1/object/public/twin-cakery-images`;

export const BRAND_ANIMATION_PATH = 'brand/dummy-slice.gif';
export const BRAND_ANIMATION = `${SUPABASE_STORAGE_BASE}/${BRAND_ANIMATION_PATH}`;
