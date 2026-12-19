-- Twin Cakery seed data (mirrors packages/api-client stub seed:
-- packages/api-client/src/stub/seed.ts). Product, category, zone, promo,
-- banner, gift card, course, session, site content, inventory, staff and
-- demo customer ids/values match the stub so the Supabase edge API can price
-- the same products the customer app displays.

begin;

-- categories (mirror stub)
insert into public.categories (id, name, description, display_order, subcategories)
values
  ('cat-celebration','Celebration Cakes','Birthdays, weddings and milestones',1,ARRAY['Birthday','Wedding','Anniversary']),
  ('cat-cupcakes','Cupcakes','Boxes of six and twelve',2,ARRAY['Vanilla','Chocolate','Red Velvet']),
  ('cat-pastries','Pastries','Baked fresh every morning',3,ARRAY['Croissants','Rolls','Slices']),
  ('cat-bread','Bread & Savoury','Loaves, puffs and pies',4,ARRAY['Loaves','Savoury']),
  ('cat-treats','Cookies & Treats','Jars, brownies and macarons',5,ARRAY['Cookies','Brownies','Macarons']),
  ('cat-custom','Custom Cakes','Designed with you, baked to order',6,ARRAY[]::text[])
on conflict (id) do nothing;

-- delivery zones (mirror stub)
insert into public.delivery_zones (id, name, fee, active)
values
  ('zone-central','Kampala Central',5000,true),
  ('zone-kawempe','Kawempe',7000,true),
  ('zone-makindye','Makindye',7000,true),
  ('zone-nakawa','Nakawa',8000,true),
  ('zone-lubaga','Lubaga',7000,true),
  ('zone-kira','Kira Town',10000,true)
on conflict (id) do nothing;

-- staff (access codes match stub: ADMIN1, BAKE11, SALES1, CARE11, RIDE11)
insert into public.staff (id, name, phone, role, active, access_code)
values
  ('staff-admin','Tracy Nabuuma','+256700000001','admin',true,'ADMIN1'),
  ('staff-prod','Brenda Bakery','+256700000002','production_manager',true,'BAKE11'),
  ('staff-sales','Ssemakula Sales','+256700000003','sales_manager',true,'SALES1'),
  ('staff-care','Carol Care','+256700000004','customer_service',true,'CARE11'),
  ('staff-rider','Rashid Rider','+256700000005','rider',true,'RIDE11')
on conflict (id) do nothing;

-- demo customer (mirror stub)
insert into public.customers (id, phone, first_name, last_name, email, points, referral_code)
values
  ('cust-demo','+256758461389','Amina','Nakato','amina@example.com',320,'AMINA320')
on conflict (id) do nothing;

-- banners (mirror stub)
insert into public.banners (id, title, subtitle, active)
values
  ('ban-1','A cake for every occasion','Celebration cakes ready to order for tomorrow',true),
  ('ban-2','Fresh from the oven','Pastries and treats on the shelf today',true),
  ('ban-3','Custom cakes, made with you','Tell us the occasion and we will quote you',true)
on conflict (id) do nothing;

-- promo codes (mirror stub: SWEET10, TWIN5K)
insert into public.promo_codes (code, kind, value, min_subtotal, active)
values
  ('SWEET10','percent',10,50000,true),
  ('TWIN5K','fixed',5000,30000,true)
on conflict (code) do nothing;

-- gift card (mirror stub: TC-GIFT-50K)
insert into public.gift_cards (id, code, initial_balance, balance, active)
values
  ('gc-demo','TC-GIFT-50K',50000,50000,true)
on conflict (id) do nothing;

-- courses (mirror stub)
insert into public.courses (id, title, summary, description, published)
values
  ('course-basics','Cake Decorating Basics','Learn buttercream, levelling and simple piping.','A hands-on half-day class covering sponge preparation, buttercream consistency, stacking and simple floral piping. All tools and ingredients provided.',true),
  ('course-cupcakes','Cupcake & Buttercream Masterclass','Swirl, colour and finish cupcakes like a pro.','Spend a morning mastering buttercream swirls, colour blending and cupcake presentation. Take home a box of your own bakes.',true)
on conflict (id) do nothing;

insert into public.course_sessions (id, course_id, starts_at, fee, seats_total, seats_held, seats_taken)
values
  ('session-basics-1','course-basics',now() + interval '14 days',120000,10,0,3),
  ('session-basics-2','course-basics',now() + interval '28 days',120000,10,0,1),
  ('session-cupcakes-1','course-cupcakes',now() + interval '21 days',90000,8,0,2)
on conflict (id) do nothing;

-- site content (mirror stub hero/about/contact)
insert into public.site_content (key, value)
values
  ('hero','{"title":"Baked with love in Kampala","subtitle":"Celebration cakes, fresh pastries and custom bakes for every moment.","image":null}'::jsonb),
  ('about','{"body":"Twin Cakery is a family-run bakery in Kampala baking celebration cakes, pastries and sweet treats fresh every day. Order for delivery, pickup, or bring-to-your-car."}'::jsonb),
  ('contact','{"phone":"+256 700 000 000","email":"hello@twincakery.ug","address":"Kampala, Uganda"}'::jsonb)
on conflict (key) do nothing;

-- inventory items (mirror stub)
insert into public.inventory_items (id, name, sku, category, unit, quantity_on_hand, reorder_level, unit_cost)
values
  ('inv-flour','All-purpose flour','ING-001','ingredient','kg',45,20,3800),
  ('inv-sugar','Caster sugar','ING-002','ingredient','kg',18,20,5200),
  ('inv-butter','Unsalted butter','ING-003','ingredient','kg',9,12,18000),
  ('inv-eggs','Eggs','ING-004','ingredient','tray',14,6,12500),
  ('inv-cocoa','Cocoa powder','ING-005','ingredient','kg',6,4,26000),
  ('inv-cream','Fresh cream','ING-006','ingredient','litre',7,8,14000),
  ('inv-box6','Cake box 6 inch','PKG-001','packaging','pcs',60,25,2500),
  ('inv-box8','Cake box 8 inch','PKG-002','packaging','pcs',22,20,3200),
  ('inv-cupcake-box','Cupcake box (6)','PKG-003','packaging','pcs',40,15,1800),
  ('inv-fg-croissant','Butter Croissant (shelf)','FG-001','finished_good','pcs',20,8,4000),
  ('inv-fg-vanilla-cupcakes','Vanilla Cupcakes box (shelf)','FG-002','finished_good','box',12,5,18000),
  ('inv-fg-cookie-jar','Cookie Gift Jar (shelf)','FG-003','finished_good','jar',7,4,15000)
on conflict (id) do nothing;

-- products (mirror stub ids/skus/names/prices/categories/option groups/choices)
insert into public.products (id, sku, name, description, category_id, subcategory, base_price, currency, image, fulfilment, lead_time_hours, stock, tags, active, catalogue_visible)
values
  ('p-classic-vanilla','TC-CK-001','Classic Vanilla Celebration Cake','Soft vanilla sponge layered with buttercream. Pick a size, flavour and add a message on the cake.','cat-celebration','Birthday',120000,'UGX',null,'made_to_order',24,null,ARRAY['bestseller'],true,true),
  ('p-red-velvet','TC-CK-002','Red Velvet Dream Cake','Deep red velvet with cream cheese frosting and velvet crumb finish.','cat-celebration','Birthday',145000,'UGX',null,'made_to_order',24,null,ARRAY['bestseller'],true,true),
  ('p-choc-fudge','TC-CK-003','Chocolate Fudge Indulgence','Triple chocolate layers with silky fudge ganache.','cat-celebration','Anniversary',135000,'UGX',null,'made_to_order',24,null,ARRAY[]::text[],true,true),
  ('p-rainbow','TC-CK-004','Rainbow Sprinkle Cake','Six colourful sponge layers with vanilla buttercream and sprinkles.','cat-celebration','Wedding',150000,'UGX',null,'made_to_order',48,null,ARRAY[]::text[],true,true),
  ('p-vanilla-cupcakes','TC-CP-001','Vanilla Buttercream Cupcakes (box of 6)','Light vanilla cupcakes with swirled buttercream. Ready from the shelf today.','cat-cupcakes','Vanilla',36000,'UGX',null,'stock',0,12,ARRAY['bestseller'],true,true),
  ('p-choc-cupcakes','TC-CP-002','Chocolate Ganache Cupcakes (box of 6)','Dark cocoa cupcakes topped with ganache and a chocolate curl.','cat-cupcakes','Chocolate',42000,'UGX',null,'stock',0,8,ARRAY[]::text[],true,true),
  ('p-redvelvet-cupcakes','TC-CP-003','Red Velvet Cupcakes (box of 6)','Red velvet cupcakes with cream cheese frosting, baked to order.','cat-cupcakes','Red Velvet',45000,'UGX',null,'made_to_order',12,null,ARRAY[]::text[],true,true),
  ('p-croissant','TC-PA-001','Butter Croissant','Flaky, golden and baked fresh this morning.','cat-pastries','Croissants',8000,'UGX',null,'stock',0,20,ARRAY['bestseller'],true,true),
  ('p-choc-croissant','TC-PA-002','Chocolate Croissant','Butter croissant filled with dark chocolate.','cat-pastries','Croissants',10000,'UGX',null,'stock',0,15,ARRAY[]::text[],true,true),
  ('p-cinnamon-roll','TC-PA-003','Cinnamon Roll','Soft swirled roll with cinnamon sugar and vanilla glaze.','cat-pastries','Rolls',12000,'UGX',null,'stock',0,10,ARRAY[]::text[],true,true),
  ('p-vanilla-slice','TC-PA-004','Vanilla Custard Slice','Crisp puff pastry with vanilla custard and a dusting of icing sugar.','cat-pastries','Slices',9000,'UGX',null,'stock',0,6,ARRAY[]::text[],true,true),
  ('p-banana-bread','TC-BR-001','Banana Bread Loaf','Moist banana loaf with walnuts. Great with morning tea.','cat-bread','Loaves',25000,'UGX',null,'stock',0,5,ARRAY[]::text[],true,true),
  ('p-chicken-puff','TC-BR-002','Chicken Puff (2 pieces)','Golden puff pastry parcels filled with seasoned chicken.','cat-bread','Savoury',14000,'UGX',null,'stock',0,18,ARRAY[]::text[],true,true),
  ('p-cookie-jar','TC-TR-001','Cookie Gift Jar','A glass jar packed with assorted butter cookies. Lovely as a gift.','cat-treats','Cookies',30000,'UGX',null,'stock',0,7,ARRAY[]::text[],true,true),
  ('p-brownie-box','TC-TR-002','Brownie Box (4 pieces)','Fudgy chocolate brownies with a crackly top.','cat-treats','Brownies',32000,'UGX',null,'stock',0,10,ARRAY[]::text[],true,true),
  ('p-macarons','TC-TR-003','Macaron Box (6 pieces)','Delicate almond macarons in seasonal flavours.','cat-treats','Macarons',38000,'UGX',null,'made_to_order',24,null,ARRAY[]::text[],true,true)
on conflict (id) do nothing;

-- option groups for p-classic-vanilla (mirror stub)
insert into public.option_groups (id, product_id, name, mandatory, kind)
values
  ('og-size','p-classic-vanilla','Size',true,'single'),
  ('og-flavour','p-classic-vanilla','Flavour',true,'single'),
  ('og-extras','p-classic-vanilla','Optional extras',false,'multi')
on conflict (id) do nothing;

insert into public.option_choices (id, group_id, label, price_delta, price)
values
  ('size-6','og-size','6 inch (serves 8)',0,null),
  ('size-8','og-size','8 inch (serves 14)',40000,null),
  ('size-10','og-size','10 inch (serves 24)',90000,null),
  ('flav-vanilla','og-flavour','Vanilla',0,null),
  ('flav-choc','og-flavour','Chocolate',10000,null),
  ('flav-redvelvet','og-flavour','Red velvet',15000,null),
  ('extra-candles','og-extras','Birthday candles',3000,null),
  ('extra-topper','og-extras','Custom topper',8000,null)
on conflict (id) do nothing;

-- option groups for p-red-velvet (mirror stub)
insert into public.option_groups (id, product_id, name, mandatory, kind)
values
  ('og-rv-size','p-red-velvet','Size',true,'single'),
  ('og-rv-extra','p-red-velvet','Optional extras',false,'multi')
on conflict (id) do nothing;

insert into public.option_choices (id, group_id, label, price_delta, price)
values
  ('rv-6','og-rv-size','6 inch (serves 8)',0,null),
  ('rv-8','og-rv-size','8 inch (serves 14)',45000,null),
  ('rv-candles','og-rv-extra','Birthday candles',3000,null),
  ('rv-topper','og-rv-extra','Custom topper',8000,null)
on conflict (id) do nothing;

-- option groups for p-choc-fudge (mirror stub)
insert into public.option_groups (id, product_id, name, mandatory, kind)
values
  ('og-cf-size','p-choc-fudge','Size',true,'single')
on conflict (id) do nothing;

insert into public.option_choices (id, group_id, label, price_delta, price)
values
  ('cf-6','og-cf-size','6 inch (serves 8)',0,null),
  ('cf-8','og-cf-size','8 inch (serves 14)',42000,null)
on conflict (id) do nothing;

-- option groups for p-vanilla-cupcakes (mirror stub)
insert into public.option_groups (id, product_id, name, mandatory, kind)
values
  ('og-cp-box','p-vanilla-cupcakes','Box',true,'single')
on conflict (id) do nothing;

insert into public.option_choices (id, group_id, label, price_delta, price)
values
  ('cp-6','og-cp-box','Box of 6',0,null),
  ('cp-12','og-cp-box','Box of 12',33000,null)
on conflict (id) do nothing;

commit;
