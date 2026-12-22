-- 직원 승인과 분기 목록.
-- 승인할 직원은 Supabase 대시보드의 staff_allowlist 표에서 직접 관리한다.
-- 행을 추가하면 로그인할 수 있고, 지우면 바로 접근이 막힌다.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.staff_role as enum ('admin', 'teacher');

create table public.staff_allowlist (
  email text primary key,
  name text not null check (btrim(name) <> ''),
  role public.staff_role not null default 'teacher',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  role public.staff_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.terms (
  id uuid primary key default gen_random_uuid(),
  year smallint not null check (year between 2020 and 2100),
  quarter smallint not null check (quarter between 1 and 4),
  start_date date not null,
  end_date date not null,
  status text not null default 'open' check (status in ('open', 'locked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  unique (year, quarter),
  check (end_date > start_date)
);

-- 수정 시각과 수정자. 이후 업무 테이블에도 같은 트리거를 붙인다.
create function private.set_updated()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

create trigger terms_set_updated
before insert or update on public.terms
for each row execute function private.set_updated();

-- 직원 승인 --------------------------------------------------------------

create function private.normalize_staff_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.email := lower(btrim(new.email));
  return new;
end;
$$;

create trigger staff_allowlist_normalize_email
before insert or update on public.staff_allowlist
for each row execute function private.normalize_staff_email();

-- 승인 목록이 바뀌면 이미 가입한 계정에도 바로 반영한다.
create function private.sync_allowlist_to_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update public.profiles p
    set is_active = false, updated_at = now()
    from auth.users u
    where u.id = p.id and lower(u.email) = old.email;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    insert into public.profiles (id, name, role)
    select u.id, new.name, new.role
    from auth.users u
    where lower(u.email) = new.email
    on conflict (id) do update
    set name = excluded.name, role = excluded.role, is_active = true, updated_at = now();
  end if;

  return null;
end;
$$;

create trigger staff_allowlist_sync_profiles
after insert or update or delete on public.staff_allowlist
for each row execute function private.sync_allowlist_to_profiles();

create function private.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, role)
  select new.id, a.name, a.role
  from public.staff_allowlist a
  where a.email = lower(new.email)
  on conflict (id) do nothing;
  return null;
end;
$$;

create trigger auth_users_create_profile
after insert on auth.users
for each row execute function private.create_profile_for_new_user();

-- Supabase Auth의 Before User Created hook. 승인 목록에 있는 구글 계정만 가입할 수 있다.
create function public.hook_allow_only_staff(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if event -> 'user' -> 'app_metadata' ->> 'provider' = 'google'
    and exists (
      select 1
      from public.staff_allowlist a
      where a.email = lower(event -> 'user' ->> 'email')
    )
  then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object('http_code', 403, 'message', 'staff_not_approved')
  );
end;
$$;

-- 접근 권한 --------------------------------------------------------------
-- 이 프로젝트는 새 표에 Data API 권한을 자동으로 주지 않는다.
-- 표를 추가할 때마다 필요한 GRANT와 RLS 정책을 migration에 함께 적는다.

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid()) and p.is_active
  );
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.is_staff() to authenticated;

revoke execute on function public.hook_allow_only_staff(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_allow_only_staff(jsonb) to supabase_auth_admin;

alter table public.staff_allowlist enable row level security;
alter table public.profiles enable row level security;
alter table public.terms enable row level security;

revoke all on public.staff_allowlist, public.profiles, public.terms from anon, authenticated;
grant select on public.staff_allowlist to supabase_auth_admin;
grant select on public.profiles, public.terms to authenticated;

create policy "Auth hook reads the allowlist"
on public.staff_allowlist for select
to supabase_auth_admin
using (true);

create policy "Staff read profiles, everyone reads their own"
on public.profiles for select
to authenticated
using (id = (select auth.uid()) or (select private.is_staff()));

create policy "Staff read terms"
on public.terms for select
to authenticated
using ((select private.is_staff()));
