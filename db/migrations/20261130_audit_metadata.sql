alter table public.audit_logs
  add column if not exists ip_address text,
  add column if not exists user_agent text,
  add column if not exists browser text,
  add column if not exists operating_system text,
  add column if not exists session_id text;

create index if not exists audit_logs_actor_idx
  on public.audit_logs (actor_id, created_at desc);

create index if not exists audit_logs_session_idx
  on public.audit_logs (session_id)
  where session_id is not null;

create index if not exists audit_logs_ip_idx
  on public.audit_logs (ip_address)
  where ip_address is not null;

create or replace function public.audit_detect_browser(p_ua text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select case
    when p_ua is null or p_ua = '' then 'Unknown'
    when p_ua ~* 'Edg/' then 'Microsoft Edge'
    when p_ua ~* 'OPR/' then 'Opera'
    when p_ua ~* 'Firefox/' then 'Mozilla Firefox'
    when p_ua ~* 'Chrome/' then 'Google Chrome'
    when p_ua ~* 'Safari/' then 'Safari'
    else 'Other'
  end;
$$;

create or replace function public.audit_detect_os(p_ua text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select case
    when p_ua is null or p_ua = '' then 'Unknown'
    when p_ua ~* 'Windows NT' then 'Windows'
    when p_ua ~* 'Android' then 'Android'
    when p_ua ~* 'iPhone|iPad|iPod' then 'iOS'
    when p_ua ~* 'Mac OS X|Macintosh' then 'macOS'
    when p_ua ~* 'Linux' then 'Linux'
    else 'Other'
  end;
$$;

create or replace function public.write_audit(
  p_action text,
  p_table text,
  p_target text,
  p_detail jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_headers jsonb;
  v_ua text;
  v_ip text;
  v_session text;
begin
  select email
  into v_email
  from public.profiles
  where id = auth.uid();

  begin
    v_headers := coalesce(
      nullif(current_setting('request.headers', true), '')::jsonb,
      '{}'::jsonb
    );
  exception when others then
    v_headers := '{}'::jsonb;
  end;

  v_ua := v_headers ->> 'user-agent';

  v_ip := coalesce(
    nullif(v_headers ->> 'cf-connecting-ip', ''),
    nullif(split_part(
      coalesce(v_headers ->> 'x-forwarded-for', ''),
      ',',
      1
    ), ''),
    nullif(v_headers ->> 'x-real-ip', '')
  );

  v_session := auth.jwt() ->> 'session_id';

  insert into public.audit_logs (
    actor_id,
    actor_email,
    action,
    target_table,
    target_id,
    detail,
    ip_address,
    user_agent,
    browser,
    operating_system,
    session_id
  )
  values (
    auth.uid(),
    v_email,
    p_action,
    p_table,
    p_target,
    coalesce(p_detail, '{}'::jsonb),
    v_ip,
    v_ua,
    public.audit_detect_browser(v_ua),
    public.audit_detect_os(v_ua),
    v_session
  );
end;
$$;

revoke all on function public.write_audit(
  text, text, text, jsonb
) from public, anon, authenticated;

revoke all on function public.audit_detect_browser(text)
  from public, anon, authenticated;

revoke all on function public.audit_detect_os(text)
  from public, anon, authenticated;
