-- Destination for the "Explore" button on each customer home banner.
alter table public.banners
  add column if not exists link text;
