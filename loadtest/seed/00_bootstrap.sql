-- Bench-only bootstrap. The repo's migrations reference auth.jwt()/auth.uid(), which
-- normally come from GoTrue. The app never uses Supabase Auth and service_role bypasses
-- RLS, so the standard stub definitions are behaviour-neutral for the load test.
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(coalesce(current_setting('request.jwt.claim.sub', true),
  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;

-- The base migration seeds a storage bucket row; the bench has no Storage service
-- (image upload is not part of the load profile), so a minimal table is enough.
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
