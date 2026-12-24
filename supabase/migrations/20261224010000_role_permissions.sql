-- 역할별 권한, 승인 대기, 학생 연락처.
--   원장(admin): 전부
--   선생님(teacher): 시험, 성적, 코멘트, 시상
--   데스크실장(desk): 학생 정보, 연락처, 반 배정
--   조교(assistant): 점수 입력만
-- 읽기는 승인된 직원 모두 할 수 있다. 화면에서 숨긴 버튼도 여기서 똑같이 막는다.

create function private.has_role(variadic p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role::text = any (p_roles)
  );
$$;
revoke execute on function private.has_role(text[]) from public;
grant execute on function private.has_role(text[]) to authenticated;

-- 승인 대기 -------------------------------------------------------------------
-- 허용 이메일에 없는 구글 계정이 로그인하면 여기에 남는다. 원장이 승인하면 허용 이메일로 옮긴다.

create table public.staff_requests (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null,
  requested_at timestamptz not null default now()
);

create function private.add_staff_request(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.staff_requests (id, email, name)
  select u.id, lower(u.email), left(coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
    split_part(u.email, '@', 1)
  ), 100)
  from auth.users u
  where u.id = p_user_id and coalesce(u.email, '') <> ''
    and not exists (select 1 from public.staff_allowlist a where a.email = lower(u.email))
  on conflict (id) do nothing;
$$;

create or replace function private.create_profile_for_new_user()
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
  perform private.add_staff_request(new.id);
  return null;
end;
$$;

-- 이제 구글 계정이면 누구나 로그인할 수 있지만, 승인 전에는 아무 자료도 볼 수 없다.
-- 대시보드의 hook 설정이 이 이름을 가리키므로 이름은 그대로 둔다.
create or replace function public.hook_allow_only_staff(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if event -> 'user' -> 'app_metadata' ->> 'provider' = 'google' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object('http_code', 403, 'message', 'google_only')
  );
end;
$$;

-- 허용 이메일에 추가되면 대기 목록에서 뺀다.
create function private.clear_staff_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.staff_requests r
  using auth.users u
  where u.id = r.id and lower(u.email) = new.email;
  return null;
end;
$$;
create trigger staff_allowlist_clear_request after insert on public.staff_allowlist
for each row execute function private.clear_staff_request();

-- 거절되거나 계정이 삭제된 사람이 다시 승인을 요청한다.
create function public.request_approval()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.add_staff_request((select auth.uid()));
end;
$$;

create function public.approve_staff(p_id uuid, p_name text, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  insert into public.staff_allowlist (email, name, role)
  select lower(u.email), p_name, p_role::public.staff_role
  from public.staff_requests r
  join auth.users u on u.id = r.id
  where r.id = p_id;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

create function public.decline_staff(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  delete from public.staff_requests where id = p_id;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 마지막 원장의 역할은 keep_one_admin 트리거가 막는다.
create function public.set_staff_role(p_email text, p_role text, p_expected_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.staff_allowlist
  set role = p_role::public.staff_role
  where email = p_email and role::text = p_expected_role;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 학생 연락처 ------------------------------------------------------------------
-- 목록 화면까지 전화번호가 내려가지 않도록 students와 나눠 둔다.

create table public.student_contacts (
  student_id uuid primary key references public.students (id),
  phone text,
  care_pickup boolean not null default false,
  care_school text check (length(care_school) <= 100),
  care_phone text,
  care_extension text check (length(care_extension) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint student_contacts_phone check (phone ~ '^0\d{1,3}-\d{3,4}-\d{4}$'),
  constraint student_contacts_care_phone check (care_phone ~ '^0\d{1,3}-\d{3,4}-\d{4}$')
);
create trigger student_contacts_set_updated before insert or update on public.student_contacts
for each row execute function private.set_updated();

create table public.student_guardians (
  student_id uuid not null references public.student_contacts (student_id),
  sort_no smallint not null check (sort_no between 1 and 10),
  relation text not null check (relation in ('mother', 'father', 'other')),
  phone text not null,
  primary key (student_id, sort_no),
  constraint student_guardians_phone check (phone ~ '^0\d{1,3}-\d{3,4}-\d{4}$')
);

create view public.student_contact_list with (security_invoker = true) as
select
  c.student_id as id, c.phone, c.care_pickup, c.care_school, c.care_phone, c.care_extension,
  c.updated_at, p.name as updated_by_name,
  coalesce((
    select jsonb_agg(
      jsonb_build_object('relation', g.relation, 'phone', g.phone) order by g.sort_no
    )
    from public.student_guardians g where g.student_id = c.student_id
  ), '[]') as guardians
from public.student_contacts c
left join public.profiles p on p.id = c.updated_by;

-- p_guardians: [{"relation", "phone"}]. 적힌 순서를 그대로 지킨다.
-- 처음 저장할 때는 p_expected_updated_at이 null이다.
create function public.save_student_contact(
  p_student_id uuid,
  p_phone text,
  p_guardians jsonb,
  p_care_pickup boolean,
  p_care_school text,
  p_care_phone text,
  p_care_extension text,
  p_expected_updated_at timestamptz
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_expected_updated_at is null then
    insert into public.student_contacts (
      student_id, phone, care_pickup, care_school, care_phone, care_extension
    )
    values (p_student_id, p_phone, p_care_pickup, p_care_school, p_care_phone, p_care_extension)
    on conflict (student_id) do nothing;
  else
    update public.student_contacts
    set phone = p_phone, care_pickup = p_care_pickup, care_school = p_care_school,
      care_phone = p_care_phone, care_extension = p_care_extension
    where student_id = p_student_id and updated_at = p_expected_updated_at;
  end if;
  if not found then
    raise exception 'stale_data';
  end if;
  delete from public.student_guardians where student_id = p_student_id;
  insert into public.student_guardians (student_id, sort_no, relation, phone)
  select p_student_id, g.sort_no, g.item ->> 'relation', g.item ->> 'phone'
  from jsonb_array_elements(p_guardians) with ordinality g (item, sort_no);
end;
$$;

-- 조교는 점수 칸만 -------------------------------------------------------------
-- RLS는 열을 가리지 못하므로 트리거로 막는다.

create function private.limit_assistant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.has_role('assistant') then
    return new;
  end if;
  if tg_table_name = 'report_cards' then
    -- 점수를 저장할 때 마지막 수정 시각만 함께 바뀐다.
    if to_jsonb(new) - '{updated_at,updated_by}'::text[]
      <> to_jsonb(old) - '{updated_at,updated_by}'::text[] then
      raise exception 'role_not_allowed';
    end if;
  elsif tg_op = 'INSERT' then
    if new.comment is not null or new.comment_original is not null then
      raise exception 'role_not_allowed';
    end if;
  elsif (new.comment, new.comment_original)
    is distinct from (old.comment, old.comment_original) then
    raise exception 'role_not_allowed';
  end if;
  return new;
end;
$$;
create trigger report_cards_limit_assistant before update on public.report_cards
for each row execute function private.limit_assistant();
create trigger report_card_subjects_limit_assistant
before insert or update on public.report_card_subjects
for each row execute function private.limit_assistant();

-- 데스크실장은 반 표를 고칠 수 없어, 배정할 때 반 행을 잠그려면 함수 소유자 권한이 필요하다.
alter function private.require_active_class() security definer;

-- 쓰기 정책을 역할별로 바꾼다 ----------------------------------------------------

alter policy "Staff add students" on public.students
with check ((select private.has_role('admin', 'desk')));
alter policy "Staff edit students" on public.students
using ((select private.has_role('admin', 'desk')))
with check ((select private.has_role('admin', 'desk')));
alter policy "Staff add enrollments" on public.class_enrollments
with check ((select private.has_role('admin', 'desk')));
alter policy "Staff edit enrollments" on public.class_enrollments
using ((select private.has_role('admin', 'desk')))
with check ((select private.has_role('admin', 'desk')));

alter policy "Staff add classes" on public.classes with check ((select private.is_admin()));
alter policy "Staff edit classes" on public.classes
using ((select private.is_admin())) with check ((select private.is_admin()));
alter policy "Staff add teachers" on public.teachers with check ((select private.is_admin()));
alter policy "Staff edit teachers" on public.teachers
using ((select private.is_admin())) with check ((select private.is_admin()));
alter policy "Staff edit settings" on public.settings
using ((select private.is_admin())) with check ((select private.is_admin()));

drop policy "Staff manage output images" on public.output_images;
create policy "Staff read output images" on public.output_images
for select to authenticated using ((select private.is_staff()));
create policy "Admins add output images" on public.output_images
for insert to authenticated with check ((select private.is_admin()));
create policy "Admins edit output images" on public.output_images
for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete output images" on public.output_images
for delete to authenticated using ((select private.is_admin()));

alter policy "Staff add exams" on public.exams
with check ((select private.has_role('admin', 'teacher')));
alter policy "Staff edit exams" on public.exams
using ((select private.has_role('admin', 'teacher')))
with check ((select private.has_role('admin', 'teacher')));
alter policy "Staff add exam classes" on public.exam_classes
with check ((select private.has_role('admin', 'teacher')));
alter policy "Staff edit exam classes" on public.exam_classes
using ((select private.has_role('admin', 'teacher')))
with check ((select private.has_role('admin', 'teacher')));
alter policy "Staff add report cards" on public.report_cards
with check ((select private.has_role('admin', 'teacher')));
alter policy "Staff edit report cards" on public.report_cards
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff add report card subjects" on public.report_card_subjects
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff edit report card subjects" on public.report_card_subjects
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff add awards" on public.award_results
with check ((select private.has_role('admin', 'teacher')));
alter policy "Staff edit awards" on public.award_results
using ((select private.has_role('admin', 'teacher')))
with check ((select private.has_role('admin', 'teacher')));
alter policy "Staff delete awards" on public.award_results
using ((select private.has_role('admin', 'teacher')));

-- 새 표의 접근 권한 --------------------------------------------------------------

alter table public.staff_requests enable row level security;
alter table public.student_contacts enable row level security;
alter table public.student_guardians enable row level security;

revoke all on public.staff_requests, public.student_contacts, public.student_guardians,
  public.student_contact_list
from anon, authenticated;
grant select on public.staff_requests, public.student_contact_list to authenticated;
grant select, insert, update on public.student_contacts to authenticated;
grant select, insert, delete on public.student_guardians to authenticated;

create policy "Admins read requests, everyone reads their own" on public.staff_requests
for select to authenticated using (id = (select auth.uid()) or (select private.is_admin()));

create policy "Staff read contacts" on public.student_contacts
for select to authenticated using ((select private.is_staff()));
create policy "Desk adds contacts" on public.student_contacts
for insert to authenticated with check ((select private.has_role('admin', 'desk')));
create policy "Desk edits contacts" on public.student_contacts
for update to authenticated using ((select private.has_role('admin', 'desk')))
with check ((select private.has_role('admin', 'desk')));

create policy "Staff read guardians" on public.student_guardians
for select to authenticated using ((select private.is_staff()));
create policy "Desk adds guardians" on public.student_guardians
for insert to authenticated with check ((select private.has_role('admin', 'desk')));
create policy "Desk deletes guardians" on public.student_guardians
for delete to authenticated using ((select private.has_role('admin', 'desk')));

revoke execute on function private.add_staff_request(uuid), private.clear_staff_request(),
  private.limit_assistant()
from public;

revoke execute on function
  public.request_approval(),
  public.approve_staff(uuid, text, text),
  public.decline_staff(uuid),
  public.set_staff_role(text, text, text),
  public.save_student_contact(uuid, text, jsonb, boolean, text, text, text, timestamptz)
from public, anon;
grant execute on function
  public.request_approval(),
  public.approve_staff(uuid, text, text),
  public.decline_staff(uuid),
  public.set_staff_role(text, text, text),
  public.save_student_contact(uuid, text, jsonb, boolean, text, text, text, timestamptz)
to authenticated;
