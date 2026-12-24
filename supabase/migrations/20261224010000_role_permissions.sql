-- 역할별 권한, 승인 대기, 학생 연락처.
--   원장(admin): 전부
--   선생님(teacher)과 조교(assistant): 시험, 성적, 코멘트, 시상. 둘의 권한은 같다.
--   데스크실장(desk): 학생 정보, 연락처, 반 배정, 반 만들기와 담당 지정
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

-- 담당 목록 --------------------------------------------------------------------
-- 선생님과 조교는 반을 맡으므로 직원으로 등록되면 담당 목록에 저절로 들어간다.

create function private.add_staff_to_teachers(p_email text, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  free_name text := p_name;
begin
  if exists (select 1 from public.teachers t where t.email = p_email and t.is_active) then
    return;
  end if;
  -- 이름만 적어 둔 담당이 있으면 같은 사람으로 보고 계정과 연결한다.
  if not exists (select 1 from public.teachers t where t.email = p_email) then
    update public.teachers set email = p_email
    where name = p_name and is_active and email is null;
    if found then
      return;
    end if;
  end if;
  -- 이름이 같은 다른 사람이 있으면 이메일로 구분한다.
  if exists (select 1 from public.teachers t where t.name = p_name and t.is_active) then
    free_name := p_name || ' (' || p_email || ')';
  end if;
  insert into public.teachers (name, email) values (free_name, p_email)
  on conflict (email) do update set name = excluded.name, is_active = true;
end;
$$;

create function private.sync_staff_teacher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- 맡은 반이 있으면 남겨 두고, 담당을 바꾼 뒤 직접 뺀다.
    update public.teachers t set is_active = false
    where t.email = old.email and t.is_active
      and not exists (select 1 from public.classes c where c.teacher_id = t.id and c.is_active);
  elsif new.role::text in ('teacher', 'assistant') then
    perform private.add_staff_to_teachers(new.email, new.name);
  end if;
  return null;
end;
$$;
create trigger staff_allowlist_sync_teacher
after insert or delete or update of role on public.staff_allowlist
for each row execute function private.sync_staff_teacher();

select private.add_staff_to_teachers(a.email, a.name)
from public.staff_allowlist a where a.role::text in ('teacher', 'assistant');

create or replace view public.teacher_list with (security_invoker = true) as
select
  t.id, t.name, t.email, t.is_active, t.updated_at, a.email is not null as has_account, a.role
from public.teachers t
left join public.staff_allowlist a on a.email = t.email;

create or replace view public.class_list with (security_invoker = true) as
select
  c.id, c.kind, c.name, c.name_key, c.level_id, l.name as level_name, l.sort_order as level_order,
  c.sort_no, c.days, c.time_slot, c.teacher_id, t.name as teacher_name,
  c.default_vocab_book, c.default_wg_book, c.default_rl_book,
  c.is_active, c.closed_at, c.updated_at,
  count(s.id) filter (where s.status = 'enrolled')::int as enrolled_count,
  count(s.id) filter (where s.status = 'paused')::int as paused_count,
  a.role as teacher_role
from public.classes c
left join public.levels l on l.id = c.level_id
left join public.teachers t on t.id = c.teacher_id
left join public.staff_allowlist a on a.email = t.email
left join public.class_enrollments e on e.class_id = c.id and e.end_date is null
left join public.students s on s.id = e.student_id
group by c.id, l.id, t.id, a.email;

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

alter policy "Staff add classes" on public.classes
with check ((select private.has_role('admin', 'desk')));
alter policy "Staff edit classes" on public.classes
using ((select private.has_role('admin', 'desk')))
with check ((select private.has_role('admin', 'desk')));
alter policy "Staff add teachers" on public.teachers
with check ((select private.has_role('admin', 'desk')));
alter policy "Staff edit teachers" on public.teachers
using ((select private.has_role('admin', 'desk')))
with check ((select private.has_role('admin', 'desk')));
-- 요일·시간 선택지는 반 관리에 속하고, 나머지 설정은 원장만 바꾼다.
alter policy "Staff edit settings" on public.settings
using (
  (select private.is_admin())
  or (key in ('class_days', 'class_time_slots') and (select private.has_role('desk')))
)
with check (
  (select private.is_admin())
  or (key in ('class_days', 'class_time_slots') and (select private.has_role('desk')))
);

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
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff edit exams" on public.exams
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff add exam classes" on public.exam_classes
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff edit exam classes" on public.exam_classes
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff add report cards" on public.report_cards
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff edit report cards" on public.report_cards
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff add report card subjects" on public.report_card_subjects
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff edit report card subjects" on public.report_card_subjects
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff add awards" on public.award_results
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff edit awards" on public.award_results
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
alter policy "Staff delete awards" on public.award_results
using ((select private.has_role('admin', 'teacher', 'assistant')));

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
  private.add_staff_to_teachers(text, text), private.sync_staff_teacher()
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
