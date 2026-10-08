-- Deterministic seed (setseed). Usage: psql -v pwhash='scrypt:v1:...' -f 10_seed.sql
-- Targets ONLY the bench database (container desaga_bench_db); see scripts/seed.sh.
\set ON_ERROR_STOP on
\timing off
select setseed(0.4242);
set session_replication_role = replica;   -- skip triggers/FK checks for bulk load
delete from public.order_items;
delete from public.orders;
delete from public.product_images;
delete from public.cart_items;
delete from public.carts;
delete from public.sessions;
delete from public.user_roles;
delete from public.users;
delete from public.products;
delete from public.events;
delete from public.horeca_requests;
delete from public.user_activity_events;
delete from public.auth_logs;
delete from public.security_events;
delete from public.app_rate_limits;

insert into public.product_categories(slug, name, description) values
  ('legume','Legume','Legume proaspete'),('fructe','Fructe','Fructe proaspete')
  on conflict (slug) do nothing;

-- users: 20 admins (1..20) + 50,000 customers
insert into public.users(user_id, username, email, password_hash, status, full_name, phone)
select n, case when n<=20 then 'admin'||n else 'user'||(n-20) end,
       case when n<=20 then 'admin'||n||'@bench.test' else 'user'||(n-20)||'@bench.test' end,
       :'pwhash', 'ACTIVE', 'Bench User '||n, '07'||lpad((n*7919 % 100000000)::text, 8, '0')
from generate_series(1, 50020) n;
select setval(pg_get_serial_sequence('public.users','user_id'), 50020);
insert into public.user_roles(user_id, role_id) select n, case when n<=20 then 2 else 1 end from generate_series(1,50020) n;

-- products: 20,000
insert into public.products(product_id, category_id, sku, name, slug, description, price, stock_quantity, status,
                            image_url, measure_unit, promotion_label, created_at, updated_at)
select n,
  (select category_id from public.product_categories where slug = (array['legume','legume','fructe','la-borcan'])[1 + n % 4]),
  'SKU-'||lpad(n::text,6,'0'), 'Produs '||n, 'produs-'||n, 'Descriere produs '||n||repeat(' lorem ipsum', 8),
  round((1 + random()*60)::numeric, 2), 100000,
  case when n % 50 = 0 then 'DRAFT' when n % 33 = 0 then 'OUT_OF_STOCK' else 'ACTIVE' end::public.product_status,
  '/img/p'||n||'.webp', case when n % 5 = 0 then 'PER_BUC' else 'PER_KG' end,
  (array['NONE','NONE','NONE','NOU','PROMOTIE'])[1 + n % 5],
  now() - (n || ' minutes')::interval, now()
from generate_series(1, 20000) n;
select setval(pg_get_serial_sequence('public.products','product_id'), 20000);
insert into public.product_images(product_id, image_url, sort_order, is_primary)
select n, '/img/p'||n||'-'||k||'.webp', k, k=0 from generate_series(1,20000) n, generate_series(0,1) k;

-- orders: 100,000 across customers, spread over 365 days
insert into public.orders(order_id, order_number, user_id, status, payment_status, fulfillment_status,
  customer_email, customer_full_name, customer_phone,
  billing_full_name, billing_line1, billing_city, billing_postal_code, billing_country_code,
  shipping_full_name, shipping_line1, shipping_city, shipping_postal_code, shipping_country_code,
  subtotal_amount, shipping_amount, total_amount, placed_at, created_at, updated_at)
select n, 'DSG-'||lpad(n::text,8,'0'), 21 + (n * 7 % 50000),
  (array['PLACED','PROCESSING','SHIPPED','DELIVERED','COMPLETED','COMPLETED','CANCELLED'])[1 + n % 7]::public.order_status,
  'PENDING','UNFULFILLED',
  'user'||(1 + (n*7 % 50000))||'@bench.test', 'Bench User', '0700000000',
  'Bench User','Str. Test '||n,'Cluj-Napoca','400000','RO','Bench User','Str. Test '||n,'Cluj-Napoca','400000','RO',
  s.sub, 15, s.sub+15, ts, ts, ts
from generate_series(1,100000) n
cross join lateral (select round((20+random()*200)::numeric,2) sub, now() - ((n % 365)||' days')::interval - ((n % 1440)||' minutes')::interval ts) s;
select setval(pg_get_serial_sequence('public.orders','order_id'), 100000);
insert into public.order_items(order_id, product_id, sku, product_name, quantity, unit_price, line_total)
select o, p, 'SKU-'||lpad(p::text,6,'0'), 'Produs '||p, q, pr, q*pr
from (select o, 1 + ((o * 31 + k * 977) % 20000) p, 1 + (o+k) % 5 q, 10.00::numeric pr
      from generate_series(1,100000) o, generate_series(1, 1 + o % 5) k) x;

insert into public.events(title, description, date, location, event_type, published, published_at)
select 'Eveniment '||n, 'Descriere', now() + (n||' days')::interval, 'Cluj', 'piata', true, now() from generate_series(1,200) n;
insert into public.horeca_requests(business_name, contact_name, phone, products_needed)
select 'Restaurant '||n, 'Contact '||n, '0700000000', 'cartofi, ceapa' from generate_series(1,500) n;

reset session_replication_role;
analyze;
select 'users',count(*) from public.users union all select 'products',count(*) from public.products
 union all select 'orders',count(*) from public.orders union all select 'order_items',count(*) from public.order_items
 union all select 'product_images',count(*) from public.product_images;
