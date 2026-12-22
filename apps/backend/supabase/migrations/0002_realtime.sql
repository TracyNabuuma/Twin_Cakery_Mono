-- Enable Supabase Realtime broadcasts for catalogue tables.
alter publication supabase_realtime add table public.products;
alter publication supabase_realtime add table public.categories;
alter publication supabase_realtime add table public.banners;