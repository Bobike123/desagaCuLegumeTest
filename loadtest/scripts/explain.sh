#!/usr/bin/env bash
# EXPLAIN (ANALYZE, BUFFERS) for the hot queries, as PostgREST would issue them.
# Runs on the LOCAL bench DB only. Output -> results/explain.txt
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/guard.mjs --infra-only
Q() { echo; echo "=================== $1"; docker exec -i desaga_bench_db psql -U supabase_admin -d postgres -q -c "set role service_role" -c "explain (analyze, buffers, timing off) $2" 2>&1 | head -${3:-40}; }
{
Q "catalog list, category filter (GET /api/products?category=legume&limit=100): page query + exact count" \
  "select product_id, category_id, sku, slug, name, description, price, currency_code, measure_unit, promotion_label, image_url, stock_quantity, status, created_at, updated_at, count(*) over() from products where deleted_at is null and status in ('ACTIVE','OUT_OF_STOCK') and category_id = 3 order by created_at desc limit 100 offset 0"
Q "catalog list, all categories (GET /api/products?limit=100)" \
  "select product_id, name, price, created_at, count(*) over() from products where deleted_at is null and status in ('ACTIVE','OUT_OF_STOCK') and category_id in (1,2,3) order by created_at desc limit 100 offset 0"
Q "admin order list, no filter (GET /api/orders?limit=50&page=1)" \
  "select order_id, order_number, user_id, customer_full_name, customer_email, customer_phone, total_amount, status, payment_status, fulfillment_status, created_at, count(*) over() from orders order by created_at desc limit 50 offset 0"
Q "admin order list, deep page (page=1000)" \
  "select order_id, order_number, created_at from orders order by created_at desc limit 50 offset 49950"
Q "admin order list, status filter" \
  "select order_id, order_number, created_at, count(*) over() from orders where status='PLACED' order by created_at desc limit 50 offset 0"
Q "customer order history (GET /api/orders?limit=100)" \
  "select order_id, order_number, created_at, count(*) over() from orders where user_id = 12345 order by created_at desc limit 100"
Q "resolve_session RPC" "select * from resolve_session('0000000000000000000000000000000000000000000000000000000000000000')"
Q "product images for a page of 100" \
  "select product_image_id, product_id, image_url from product_images where product_id in (select product_id from products where category_id=3 order by created_at desc limit 100) order by product_id, sort_order"
Q "rate limit consume (1 check)" "select * from consume_rate_limit('explain:test', 300, 900)"
} | tee results/explain.txt
