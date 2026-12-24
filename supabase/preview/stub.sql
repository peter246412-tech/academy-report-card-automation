-- Docker 없이 PGlite에서 migration을 실행하기 위해, Supabase가 미리 만들어 두는 것 중 필요한 만큼만 흉내 낸다.
-- 테스트와 개발용 미리보기에서만 쓴다. 실제 Supabase에는 실행하지 않는다.
create role anon nologin;
create role authenticated nologin;
create role supabase_auth_admin nologin;
create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb
);
create function auth.uid() returns uuid language sql stable as
  $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
grant usage on schema auth to authenticated, anon, supabase_auth_admin;
grant insert on auth.users to supabase_auth_admin;
