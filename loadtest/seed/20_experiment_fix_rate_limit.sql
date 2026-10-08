-- EXPERIMENT (bench DB only): repairs consume_rate_limits so the persistent limiter works as designed.
-- Bug in the repo's SQL: the OUT parameter "key" collides with the column "key" in ON CONFLICT (key)
-- (Postgres error 42702 "column reference key is ambiguous"), so every call fails and the app
-- silently falls back to per-process in-memory limits. Fix: ON CONFLICT ON CONSTRAINT + #variable_conflict use_column.
create or replace function public.consume_rate_limits(p_checks jsonb)
 returns table(key text, allowed boolean, remaining integer, retry_after_seconds integer)
 language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
#variable_conflict use_column
declare
  v_now timestamptz := now();
  raw_check jsonb; v_key text; v_limit integer; v_window_seconds integer; v_count integer; v_reset_at timestamptz;
begin
  if p_checks is null or jsonb_typeof(p_checks) <> 'array' then raise exception 'Configurare rate-limit invalidă.'; end if;
  if jsonb_array_length(p_checks) > 10 then raise exception 'Prea multe verificări de rate-limit într-o cerere.'; end if;
  for raw_check in select value from jsonb_array_elements(p_checks) as entry(value) loop
    v_key := left(coalesce(raw_check ->> 'key', ''), 300);
    v_limit := coalesce((raw_check ->> 'limit')::integer, 0);
    v_window_seconds := coalesce((raw_check ->> 'window_seconds')::integer, 0);
    if btrim(v_key) = '' then raise exception 'Cheia de rate-limit este obligatorie.'; end if;
    if v_limit < 1 or v_window_seconds < 1 then raise exception 'Configurare rate-limit invalidă.'; end if;
    insert into public.app_rate_limits as rl (key, request_count, reset_at, updated_at)
    values (v_key, 1, v_now + make_interval(secs => v_window_seconds), v_now)
    on conflict on constraint app_rate_limits_pkey do update
      set request_count = case when rl.reset_at <= v_now then 1 else rl.request_count + 1 end,
          reset_at = case when rl.reset_at <= v_now then v_now + make_interval(secs => v_window_seconds) else rl.reset_at end,
          updated_at = v_now
    returning rl.request_count, rl.reset_at into v_count, v_reset_at;
    consume_rate_limits.key := v_key;
    allowed := v_count <= v_limit;
    remaining := greatest(v_limit - v_count, 0);
    retry_after_seconds := case when allowed then 0 else greatest(1, ceil(extract(epoch from (v_reset_at - v_now)))::integer) end;
    return next;
  end loop;
end;
$function$;
