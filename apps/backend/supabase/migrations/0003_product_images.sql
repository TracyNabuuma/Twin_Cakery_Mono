-- Extra product images for the product details carousel.
-- The existing `image` column stays as the main image shown on product cards.
alter table public.products
  add column if not exists images text[] not null default '{}';
