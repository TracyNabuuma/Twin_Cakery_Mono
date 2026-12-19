-- Twin Cakery initial schema
-- Adapted from twin_cakery_production migrations + gabfix-eco supabase migrations.

create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- ---------- Identity ----------
create table if not exists public.roles (
  id text primary key,
  name text not null,
  description text
);

create table if not exists public.permissions (
  id text primary key,
  key text not null unique,
  description text
);

create table if not exists public.role_permissions (
  role_id text references public.roles(id) on delete cascade,
  permission_id text references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role_id text references public.roles(id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.customers (
  id text primary key,
  auth_user_id uuid references auth.users(id) on delete set null,
  phone text not null unique,
  first_name text not null default '',
  last_name text not null default '',
  email text not null default '',
  date_of_birth date,
  points int not null default 0,
  referral_code text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff (
  id text primary key,
  name text not null,
  phone text not null,
  role text not null,
  active boolean not null default true,
  access_code text,
  created_at timestamptz not null default now()
);

-- ---------- Catalogue ----------
create table if not exists public.categories (
  id text primary key,
  name text not null,
  description text not null default '',
  image text,
  display_order int not null default 0,
  subcategories text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  sku text not null unique,
  name text not null,
  description text not null default '',
  category_id text references public.categories(id),
  subcategory text not null default '',
  base_price numeric not null default 0,
  currency text not null default 'UGX',
  image text,
  fulfilment text not null default 'made_to_order' check (fulfilment in ('stock','made_to_order')),
  lead_time_hours int not null default 0,
  stock int,
  tags text[] not null default '{}',
  active boolean not null default true,
  catalogue_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.option_groups (
  id text primary key,
  product_id text references public.products(id) on delete cascade,
  name text not null,
  mandatory boolean not null default false,
  kind text not null default 'single' check (kind in ('single','multi'))
);

create table if not exists public.option_choices (
  id text primary key,
  group_id text references public.option_groups(id) on delete cascade,
  label text not null,
  price_delta numeric not null default 0,
  price numeric
);

-- ---------- Delivery ----------
create table if not exists public.delivery_zones (
  id text primary key,
  name text not null,
  fee numeric not null default 0,
  active boolean not null default true
);

create table if not exists public.customer_addresses (
  id text primary key,
  customer_id text references public.customers(id) on delete cascade,
  label text not null default 'other',
  label_text text,
  line text not null default '',
  plot text,
  building text,
  landmark text,
  directions text,
  lat double precision,
  lng double precision,
  zone_id text references public.delivery_zones(id),
  drop_off_preference text not null default 'hand_to_me',
  note text,
  created_at timestamptz not null default now()
);

-- ---------- Orders ----------
create table if not exists public.orders (
  id text primary key,
  order_number text not null unique,
  customer_id text references public.customers(id) on delete set null,
  source text not null default 'app' check (source in ('app','website','walk_in','phone')),
  status text not null default 'AWAITING_CONFIRMATION',
  payment_status text not null default 'UNPAID' check (payment_status in ('UNPAID','PARTIALLY_PAID','PROCESSING','PAID','REFUNDED')),
  fulfilment text not null default 'delivery' check (fulfilment in ('delivery','pickup','car')),
  subtotal numeric not null default 0,
  discount numeric not null default 0,
  delivery_fee numeric not null default 0,
  fee_overridden boolean not null default false,
  promo_code text,
  gift_card_code text,
  gift_card_applied numeric not null default 0,
  points_redeemed int not null default 0,
  points_earned int not null default 0,
  total numeric not null default 0,
  amount_paid numeric not null default 0,
  balance_due numeric not null default 0,
  scheduled_for timestamptz,
  address_id text references public.customer_addresses(id) on delete set null,
  address jsonb,
  idempotency_key text unique,
  car_details jsonb,
  arrived_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id text primary key,
  order_id text references public.orders(id) on delete cascade,
  product_id text references public.products(id) on delete set null,
  product_name text not null,
  image text,
  option_ids text[] not null default '{}',
  option_labels text[] not null default '{}',
  quantity int not null default 1,
  unit_price numeric not null default 0,
  line_total numeric not null default 0,
  note text,
  fulfilment text not null default 'made_to_order'
);

create table if not exists public.order_status_history (
  id text primary key,
  order_id text references public.orders(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by text,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.custom_cake_requests (
  id text primary key,
  customer_id text references public.customers(id) on delete set null,
  customer_name text,
  customer_phone text,
  customer_email text,
  source text not null default 'app' check (source in ('app','website')),
  occasion text not null default '',
  servings int not null default 0,
  tiers int not null default 1,
  flavour text not null default '',
  filling text not null default '',
  message text not null default '',
  reference_photo_names text[] not null default '{}',
  needed_for text not null default '',
  budget numeric not null default 0,
  notes text not null default '',
  status text not null default 'submitted' check (status in ('submitted','quoted','accepted','declined')),
  quote_amount numeric,
  created_at timestamptz not null default now()
);

-- ---------- Payments ----------
create table if not exists public.payment_intents (
  id text primary key,
  order_id text references public.orders(id) on delete cascade,
  enrolment_id text,
  idempotency_key text unique,
  method text not null,
  amount numeric not null default 0,
  kind text not null default 'full' check (kind in ('full','deposit','balance','seat')),
  status text not null default 'pending' check (status in ('pending','paid','failed','cancelled')),
  provider text not null default 'fake' check (provider in ('fake','pesapal')),
  provider_reference text not null default '',
  failure_reason text,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

create table if not exists public.payments (
  id text primary key,
  order_id text references public.orders(id) on delete cascade,
  intent_id text references public.payment_intents(id) on delete set null,
  amount numeric not null default 0,
  method text not null,
  status text not null default 'paid',
  created_at timestamptz not null default now()
);

-- ---------- Production ----------
create table if not exists public.production_jobs (
  id text primary key,
  order_id text references public.orders(id) on delete cascade,
  order_number text not null,
  item_name text not null,
  quantity int not null default 1,
  status text not null default 'QUEUED' check (status in ('QUEUED','BAKING','DECORATING','READY')),
  due_at timestamptz,
  started_at timestamptz,
  ready_at timestamptz,
  materials jsonb not null default '[]'::jsonb,
  wastage jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- Inventory ----------
create table if not exists public.inventory_items (
  id text primary key,
  name text not null,
  sku text not null unique,
  category text not null default 'ingredient' check (category in ('ingredient','packaging','finished_good')),
  unit text not null default '',
  quantity_on_hand numeric not null default 0,
  reorder_level numeric not null default 0,
  unit_cost numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_transactions (
  id text primary key,
  item_id text references public.inventory_items(id) on delete cascade,
  kind text not null check (kind in ('receive','deduct','adjust','wastage')),
  quantity numeric not null default 0,
  reason text,
  actor text,
  created_at timestamptz not null default now()
);

-- ---------- Deliveries ----------
create table if not exists public.deliveries (
  id text primary key,
  order_id text references public.orders(id) on delete cascade,
  order_number text not null,
  rider_id text references public.staff(id) on delete set null,
  status text not null default 'PENDING' check (status in ('PENDING','ASSIGNED','IN_TRANSIT','DELIVERED','FAILED')),
  fee numeric not null default 0,
  address_line text not null default '',
  zone_id text references public.delivery_zones(id) on delete set null,
  failure_reason text,
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);

-- ---------- Website content ----------
create table if not exists public.banners (
  id text primary key,
  title text not null default '',
  subtitle text not null default '',
  image text,
  active boolean not null default true
);

create table if not exists public.promo_codes (
  code text primary key,
  kind text not null check (kind in ('percent','fixed')),
  value numeric not null default 0,
  min_subtotal numeric not null default 0,
  active boolean not null default true
);

create table if not exists public.courses (
  id text primary key,
  title text not null,
  summary text not null default '',
  description text not null default '',
  image text,
  published boolean not null default false
);

create table if not exists public.course_sessions (
  id text primary key,
  course_id text references public.courses(id) on delete cascade,
  starts_at timestamptz not null,
  fee numeric not null default 0,
  seats_total int not null default 0,
  seats_held int not null default 0,
  seats_taken int not null default 0
);

create table if not exists public.enrolments (
  id text primary key,
  session_id text references public.course_sessions(id) on delete cascade,
  name text not null,
  phone text not null,
  email text not null default '',
  status text not null default 'pending_payment' check (status in ('pending_payment','confirmed','cancelled')),
  created_at timestamptz not null default now()
);

alter table public.payment_intents
  add constraint payment_intents_enrolment_id_fkey
  foreign key (enrolment_id) references public.enrolments(id) on delete cascade;

create table if not exists public.events (
  id text primary key,
  title text not null,
  body text not null default '',
  starts_at timestamptz,
  published boolean not null default false
);

create table if not exists public.offers (
  id text primary key,
  title text not null,
  body text not null default '',
  published boolean not null default false
);

create table if not exists public.site_content (
  key text primary key,
  value jsonb not null default '{}'::jsonb
);

-- ---------- Messaging ----------
create table if not exists public.notifications (
  id text primary key,
  customer_id text references public.customers(id) on delete cascade,
  audience text not null default 'customer' check (audience in ('customer','staff')),
  title text not null,
  body text not null default '',
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_threads (
  id text primary key,
  customer_id text references public.customers(id) on delete cascade,
  customer_name text not null default '',
  order_id text references public.orders(id) on delete set null,
  assigned_to text references public.staff(id) on delete set null,
  unread_for_customer int not null default 0,
  unread_for_staff int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id text primary key,
  thread_id text references public.chat_threads(id) on delete cascade,
  sender text not null check (sender in ('customer','staff')),
  sender_name text not null default '',
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------- Rewards / gift cards ----------
create table if not exists public.gift_cards (
  id text primary key,
  code text not null unique,
  initial_balance numeric not null default 0,
  balance numeric not null default 0,
  active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.gift_card_transactions (
  id text primary key,
  card_id text references public.gift_cards(id) on delete cascade,
  amount numeric not null default 0,
  kind text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.loyalty_transactions (
  id text primary key,
  customer_id text references public.customers(id) on delete cascade,
  delta int not null default 0,
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- Audit ----------
create table if not exists public.audit_logs (
  id text primary key,
  actor text not null,
  action text not null,
  entity text not null,
  entity_id text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- RLS ----------
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.notifications enable row level security;
alter table public.enrolments enable row level security;

-- customers read own profile
create policy "customers read own" on public.customers
  for select to authenticated using (auth_user_id = auth.uid());
create policy "customers update own" on public.customers
  for update to authenticated using (auth_user_id = auth.uid());

-- staff read all via service role only; anon reads catalogue + published content
create policy "anon read categories" on public.categories for select to anon using (true);
create policy "anon read products" on public.products for select to anon using (active = true and catalogue_visible = true);
create policy "anon read zones" on public.delivery_zones for select to anon using (active = true);
create policy "anon read courses published" on public.courses for select to anon using (published = true);
create policy "anon read sessions" on public.course_sessions for select to anon using (true);
create policy "anon read banners active" on public.banners for select to anon using (active = true);
create policy "anon read events published" on public.events for select to anon using (published = true);
create policy "anon read offers published" on public.offers for select to anon using (published = true);
create policy "anon read site content" on public.site_content for select to anon using (true);

-- customers read own orders
create policy "customers read own orders" on public.orders
  for select to authenticated using (
    customer_id in (select id from public.customers where auth_user_id = auth.uid())
  );
create policy "customers read own order items" on public.order_items
  for select to authenticated using (
    order_id in (select id from public.orders where customer_id in (select id from public.customers where auth_user_id = auth.uid()))
  );
create policy "customers read own addresses" on public.customer_addresses
  for select to authenticated using (
    customer_id in (select id from public.customers where auth_user_id = auth.uid())
  );
create policy "customers write own addresses" on public.customer_addresses
  for all to authenticated using (
    customer_id in (select id from public.customers where auth_user_id = auth.uid())
  ) with check (
    customer_id in (select id from public.customers where auth_user_id = auth.uid())
  );

-- chat
create policy "customers read own threads" on public.chat_threads
  for select to authenticated using (
    customer_id in (select id from public.customers where auth_user_id = auth.uid())
  );
create policy "customers read own messages" on public.chat_messages
  for select to authenticated using (
    thread_id in (select id from public.chat_threads where customer_id in (select id from public.customers where auth_user_id = auth.uid()))
  );

-- notifications
create policy "customers read own notifications" on public.notifications
  for select to authenticated using (
    customer_id in (select id from public.customers where auth_user_id = auth.uid()) or audience = 'customer'
  );

-- enrolments: written only through the edge function (service role)
create policy "customers read own enrolments" on public.enrolments
  for select to authenticated using (phone in (select phone from public.customers where auth_user_id = auth.uid()));

-- Enable row-level security on every table. Tables with no policy deny anon/authenticated;
-- the edge function uses the service role, which bypasses RLS.
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.staff enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.option_groups enable row level security;
alter table public.option_choices enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.custom_cake_requests enable row level security;
alter table public.payment_intents enable row level security;
alter table public.payments enable row level security;
alter table public.production_jobs enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_transactions enable row level security;
alter table public.deliveries enable row level security;
alter table public.banners enable row level security;
alter table public.promo_codes enable row level security;
alter table public.courses enable row level security;
alter table public.course_sessions enable row level security;
alter table public.enrolments enable row level security;
alter table public.events enable row level security;
alter table public.offers enable row level security;
alter table public.site_content enable row level security;
alter table public.notifications enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.gift_cards enable row level security;
alter table public.gift_card_transactions enable row level security;
alter table public.loyalty_transactions enable row level security;
alter table public.audit_logs enable row level security;

-- anon read product options for the public website catalogue
create policy "anon read option groups" on public.option_groups for select to anon using (true);
create policy "anon read option choices" on public.option_choices for select to anon using (true);

-- staff access: service role bypasses RLS; authenticated staff read via has_permission not implemented here (edge function uses service role)

-- ---------- Helper RPC for order confirm (transactional) ----------
create or replace function public.confirm_order(p_order text, p_actor text)
returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'CONFIRMED' then return o; end if;
  if o.status <> 'AWAITING_CONFIRMATION' then
    raise exception 'invalid_transition: %', o.status;
  end if;
  update public.orders set status = 'CONFIRMED', updated_at = now() where id = p_order returning * into o;
  insert into public.order_status_history (id, order_id, previous_status, new_status, changed_by)
  values (gen_random_uuid()::text, p_order, 'AWAITING_CONFIRMATION', 'CONFIRMED', p_actor);
  return o;
end $$;

revoke all on function public.confirm_order(text, text) from public, anon, authenticated;

-- seed roles/permissions
insert into public.roles (id, name) values
  ('admin','Admin'),('production_manager','Production Manager'),
  ('sales_manager','Sales Manager'),('customer_service','Customer Service'),('rider','Rider')
on conflict (id) do nothing;
