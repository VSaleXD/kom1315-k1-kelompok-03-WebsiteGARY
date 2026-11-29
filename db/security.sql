create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text not null default '',
  role       text not null default 'member' check (role in ('member', 'pengurus', 'admin')),
  -- Data sensitif: DIENKRIPSI AES-256-GCM oleh Edge Function secure-profile.
  -- Format: v1.<iv base64>.<ciphertext+tag base64>
  nim_enc    text,
  phone_enc  text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 100));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Backfill untuk akun yang sudah ada sebelum skrip ini dijalankan
insert into public.profiles (id, email)
select id, email from auth.users
on conflict (id) do nothing;


create or replace function public.app_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

revoke all on function public.app_role() from public, anon;
grant execute on function public.app_role() to authenticated;

create table if not exists public.audit_logs (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  actor_id     uuid,
  actor_email  text,
  action       text not null,
  target_table text,
  target_id    text,
  detail       jsonb not null default '{}'::jsonb
);

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_action_idx on public.audit_logs (action);

alter table public.audit_logs enable row level security;

create or replace function public.audit_logs_immutable()
returns trigger language plpgsql as $$
begin
  raise exception 'audit_logs bersifat append-only' using errcode = '42501';
end $$;

drop trigger if exists audit_logs_no_change on public.audit_logs;
create trigger audit_logs_no_change
before update or delete on public.audit_logs
for each row execute function public.audit_logs_immutable();

create or replace function public.write_audit(
  p_action text, p_table text, p_target text, p_detail jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  select email into v_email from public.profiles where id = auth.uid();
  insert into public.audit_logs (actor_id, actor_email, action, target_table, target_id, detail)
  values (auth.uid(), v_email, p_action, p_table, p_target, coalesce(p_detail, '{}'::jsonb));
end $$;

revoke all on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

drop policy if exists "audit_select_admin" on public.audit_logs;
create policy "audit_select_admin" on public.audit_logs
for select to authenticated using (public.app_role() = 'admin');

revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;


drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
for select to authenticated
using (id = auth.uid() or public.app_role() = 'admin');

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, nim_enc, phone_enc) on public.profiles to authenticated;

create or replace function public.set_user_role(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.app_role() is distinct from 'admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role not in ('member', 'pengurus', 'admin') then
    raise exception 'role tidak valid';
  end if;
  if p_user = auth.uid() then
    raise exception 'admin tidak dapat mengubah role dirinya sendiri';
  end if;
  update public.profiles set role = p_role where id = p_user;
end $$;

revoke all on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;


create or replace function public.audit_content_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  perform public.write_audit(lower(tg_op), tg_table_name, r.id::text, jsonb_build_object('title', r.title));
  return r;
end $$;

drop trigger if exists audit_games on public.games;
create trigger audit_games after insert or update or delete on public.games
for each row execute function public.audit_content_change();

drop trigger if exists audit_resources on public.resources;
create trigger audit_resources after insert or update or delete on public.resources
for each row execute function public.audit_content_change();

create or replace function public.audit_profile_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role then
    perform public.write_audit('role_change', 'profiles', new.id::text,
      jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  if new.nim_enc is distinct from old.nim_enc or new.phone_enc is distinct from old.phone_enc then
    perform public.write_audit('update_pii', 'profiles', new.id::text, '{}'::jsonb);
  end if;
  return new;
end $$;

drop trigger if exists audit_profiles on public.profiles;
create trigger audit_profiles after update on public.profiles
for each row execute function public.audit_profile_change();

create or replace function public.record_auth_event(p_action text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_action not in ('login', 'logout') then
    return;
  end if;
  perform public.write_audit(p_action, 'auth', auth.uid()::text, '{}'::jsonb);
end $$;

revoke all on function public.record_auth_event(text) from public, anon;
grant execute on function public.record_auth_event(text) to authenticated;

create or replace function public.record_failed_login(p_email text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.audit_logs
      where action = 'login_failed' and created_at > now() - interval '1 minute') >= 30 then
    return;
  end if;
  insert into public.audit_logs (actor_email, action, target_table, detail)
  values (left(coalesce(p_email, ''), 254), 'login_failed', 'auth', '{}'::jsonb);
end $$;

revoke all on function public.record_failed_login(text) from public;
grant execute on function public.record_failed_login(text) to anon, authenticated;

drop policy if exists "Anyone can create games" on public.games;
drop policy if exists "Anyone can create resources" on public.resources;
drop policy if exists "games_insert_staff" on public.games;
drop policy if exists "games_delete_admin" on public.games;
drop policy if exists "resources_insert_staff" on public.resources;
drop policy if exists "resources_delete_admin" on public.resources;

create policy "games_insert_staff" on public.games
for insert to authenticated with check (public.app_role() in ('pengurus', 'admin'));
create policy "games_delete_admin" on public.games
for delete to authenticated using (public.app_role() = 'admin');

create policy "resources_insert_staff" on public.resources
for insert to authenticated with check (public.app_role() in ('pengurus', 'admin'));
create policy "resources_delete_admin" on public.resources
for delete to authenticated using (public.app_role() = 'admin');


alter table public.games drop constraint if exists games_game_url_http;
alter table public.games add constraint games_game_url_http
  check (game_url ~* '^https?://') not valid;

update storage.buckets
set file_size_limit = 20971520, -- 20 MB
    allowed_mime_types = array[
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png', 'image/jpeg', 'image/webp', 'image/gif'
    ]
where id = 'resources';

drop policy if exists "Anyone can upload resource files" on storage.objects;
drop policy if exists "resources_upload_staff" on storage.objects;
create policy "resources_upload_staff" on storage.objects
for insert to authenticated
with check (bucket_id = 'resources' and public.app_role() in ('pengurus', 'admin'));

--profile admin untuk web gary
update public.profiles set role = 'admin' where email = 'garyipb.official@gmail.com';
