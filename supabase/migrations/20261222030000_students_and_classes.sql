-- 레벨, 반, 학생, 반 배정 이력.
-- 학생과 반은 지우지 않는다. 그래서 delete 권한을 주지 않는다.

create function private.today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Seoul')::date $$;

create table public.levels (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  sort_order smallint not null unique
);

insert into public.levels (name, sort_order)
values
  ('Starter', 1), ('Beginner', 2), ('Pre-inter', 3),
  ('Inter', 4), ('Advanced', 5), ('Powerstation', 6);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.settings (key, value)
values
  ('class_days', '["월수", "화목", "금"]'),
  ('class_time_slots', '["2:00-3:30", "3:30-5:30", "3:30-5:00", "5:30-7:30"]');

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('regular', 'grammar')),
  name text not null check (btrim(name) <> ''),
  -- 공백, 하이픈, 대소문자만 다른 이름은 같은 반으로 본다.
  name_key text not null generated always as (lower(regexp_replace(name, '[[:space:]-]+', '', 'g'))) stored,
  -- 이름 끝의 숫자가 반 번호다.
  sort_no int generated always as (substring(name from '([0-9]{1,4})[[:space:]]*$')::int) stored,
  level_id uuid references public.levels (id),
  days text,
  time_slot text,
  teacher_id uuid references public.profiles (id) on delete set null,
  default_vocab_book text,
  default_wg_book text,
  default_rl_book text,
  is_active boolean not null default true,
  closed_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  unique (id, kind),
  constraint classes_regular_needs_level check (kind = 'grammar' or level_id is not null),
  check (is_active = (closed_at is null))
);

create unique index classes_active_name_key on public.classes (kind, name_key) where is_active;

create table public.students (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  name text not null check (btrim(name) <> ''),
  school_grade smallint check (school_grade between 1 and 6),
  status text not null default 'enrolled' check (status in ('enrolled', 'paused', 'withdrawn')),
  enrolled_at date not null default private.today(),
  paused_at date,
  withdrawn_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  check ((status = 'paused') = (paused_at is not null)),
  check ((status = 'withdrawn') = (withdrawn_at is not null))
);

-- end_date는 반을 떠난 날이다. 비어 있으면 현재 배정이다.
create table public.class_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  class_id uuid not null,
  class_kind text not null,
  start_date date not null,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  foreign key (class_id, class_kind) references public.classes (id, kind),
  check (end_date >= start_date)
);

-- 학생은 동시에 정규반 1개와 Grammar반 1개까지만 다닌다.
create unique index class_enrollments_one_current_per_kind
on public.class_enrollments (student_id, class_kind) where end_date is null;
create index class_enrollments_class on public.class_enrollments (class_id);

create trigger settings_set_updated before insert or update on public.settings
for each row execute function private.set_updated();
create trigger classes_set_updated before insert or update on public.classes
for each row execute function private.set_updated();
create trigger students_set_updated before insert or update on public.students
for each row execute function private.set_updated();
create trigger class_enrollments_set_updated before insert or update on public.class_enrollments
for each row execute function private.set_updated();

-- 폐강한 반에는 배정할 수 없다. 반 행을 잠가 폐강과 배정이 동시에 되는 것도 막는다.
create function private.require_active_class()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.end_date is null then
    perform 1 from public.classes c where c.id = new.class_id and c.is_active for share;
    if not found then
      raise exception 'class_not_active';
    end if;
  end if;
  return new;
end;
$$;

create trigger class_enrollments_require_active_class
before insert or update on public.class_enrollments
for each row execute function private.require_active_class();

create function private.protect_class_with_students()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_active and not new.is_active and exists (
    select 1 from public.class_enrollments e where e.class_id = new.id and e.end_date is null
  ) then
    raise exception 'class_has_students';
  end if;
  return new;
end;
$$;

create trigger classes_protect_with_students
before update on public.classes
for each row execute function private.protect_class_with_students();

-- 화면에서 읽는 목록 --------------------------------------------------------

create view public.class_list with (security_invoker = true) as
select
  c.id, c.kind, c.name, c.name_key, c.level_id, l.name as level_name, l.sort_order as level_order,
  c.sort_no, c.days, c.time_slot, c.teacher_id, p.name as teacher_name,
  c.default_vocab_book, c.default_wg_book, c.default_rl_book,
  c.is_active, c.closed_at, c.updated_at,
  count(s.id) filter (where s.status = 'enrolled')::int as enrolled_count,
  count(s.id) filter (where s.status = 'paused')::int as paused_count
from public.classes c
left join public.levels l on l.id = c.level_id
left join public.profiles p on p.id = c.teacher_id
left join public.class_enrollments e on e.class_id = c.id and e.end_date is null
left join public.students s on s.id = e.student_id
group by c.id, l.id, p.id;

create view public.student_list with (security_invoker = true) as
select
  s.id, s.name, s.school_grade, s.status, s.enrolled_at, s.paused_at, s.withdrawn_at, s.updated_at,
  r.class_id as regular_class_id, rc.name as regular_class_name,
  g.class_id as grammar_class_id, gc.name as grammar_class_name
from public.students s
left join public.class_enrollments r
  on r.student_id = s.id and r.class_kind = 'regular' and r.end_date is null
left join public.classes rc on rc.id = r.class_id
left join public.class_enrollments g
  on g.student_id = s.id and g.class_kind = 'grammar' and g.end_date is null
left join public.classes gc on gc.id = g.class_id;

create view public.enrollment_history with (security_invoker = true) as
select
  e.id, e.student_id, s.name as student_name, s.status as student_status,
  s.school_grade, e.class_id, c.name as class_name, e.class_kind, e.start_date, e.end_date
from public.class_enrollments e
join public.students s on s.id = e.student_id
join public.classes c on c.id = e.class_id;

-- 저장 ---------------------------------------------------------------------
-- 여러 표를 함께 바꾸는 작업은 함수 하나가 한 트랜잭션으로 처리한다.
-- 호출한 사람의 권한으로 실행되므로 RLS가 그대로 적용된다.

create function public.save_class(
  p_id uuid,
  p_kind text,
  p_name text,
  p_level_id uuid,
  p_days text,
  p_time_slot text,
  p_teacher_id uuid,
  p_vocab_book text,
  p_wg_book text,
  p_rl_book text,
  p_expected_updated_at timestamptz
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  saved uuid;
begin
  if p_id is null then
    insert into public.classes (
      kind, name, level_id, days, time_slot, teacher_id,
      default_vocab_book, default_wg_book, default_rl_book
    )
    values (
      p_kind, p_name, p_level_id, p_days, p_time_slot, p_teacher_id,
      p_vocab_book, p_wg_book, p_rl_book
    )
    returning id into saved;
    return saved;
  end if;

  update public.classes
  set name = p_name, level_id = p_level_id, days = p_days, time_slot = p_time_slot,
    teacher_id = p_teacher_id, default_vocab_book = p_vocab_book,
    default_wg_book = p_wg_book, default_rl_book = p_rl_book
  where id = p_id and updated_at = p_expected_updated_at
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

create function public.set_class_active(p_id uuid, p_active boolean)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.classes
  set is_active = p_active, closed_at = case when p_active then null else private.today() end
  where id = p_id and is_active <> p_active;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

create function public.register_student(
  p_name text,
  p_school_grade int,
  p_enrolled_at date,
  p_regular_class_id uuid,
  p_grammar_class_id uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.students (name, school_grade, enrolled_at)
  values (p_name, p_school_grade, p_enrolled_at)
  returning id into new_id;

  insert into public.class_enrollments (student_id, class_id, class_kind, start_date)
  select new_id, a.class_id, a.kind, p_enrolled_at
  from (values (p_regular_class_id, 'regular'), (p_grammar_class_id, 'grammar')) a (class_id, kind)
  where a.class_id is not null;

  return new_id;
end;
$$;

-- p_rows: [{"name": "...", "class_id": "..."}]. 하나라도 실패하면 아무도 등록하지 않는다.
create function public.register_students(p_rows jsonb, p_enrolled_at date)
returns int
language plpgsql
set search_path = ''
as $$
declare
  item record;
  registered int := 0;
begin
  for item in select r.name, r.class_id from jsonb_to_recordset(p_rows) r (name text, class_id uuid)
  loop
    if item.class_id is null then
      raise exception 'class_not_active';
    end if;
    perform public.register_student(item.name, null, p_enrolled_at, item.class_id, null);
    registered := registered + 1;
  end loop;
  return registered;
end;
$$;

create function public.save_student(
  p_id uuid,
  p_name text,
  p_school_grade int,
  p_enrolled_at date,
  p_expected_updated_at timestamptz
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.students
  set name = p_name, school_grade = p_school_grade, enrolled_at = p_enrolled_at
  where id = p_id and updated_at = p_expected_updated_at;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 같은 종류의 반만 옮긴다. p_class_id가 null이면 배정을 끝낸다.
-- p_expected_class_id는 화면에서 본 현재 반이다. 그 사이 다른 사람이 옮겼으면 멈춘다.
create function public.assign_class(
  p_student_id uuid,
  p_kind text,
  p_class_id uuid,
  p_expected_class_id uuid,
  p_date date
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  student_status text;
  current_row public.class_enrollments;
begin
  select s.status into student_status from public.students s where s.id = p_student_id for update;
  if student_status is null then
    raise exception 'stale_data';
  end if;
  if student_status = 'withdrawn' then
    raise exception 'student_withdrawn';
  end if;
  if p_date > private.today() then
    raise exception 'future_date';
  end if;

  select * into current_row
  from public.class_enrollments e
  where e.student_id = p_student_id and e.class_kind = p_kind and e.end_date is null;

  if current_row.class_id is distinct from p_expected_class_id then
    raise exception 'stale_data';
  end if;
  if current_row.class_id is not distinct from p_class_id then
    return;
  end if;

  if current_row.id is not null then
    if p_date < current_row.start_date and current_row.start_date <= private.today() then
      raise exception 'date_before_current';
    end if;

    -- 배정한 날 바로 고치거나 아직 시작하지 않은 배정은 이력을 남기지 않고 바로잡는다.
    if p_class_id is not null and p_date <= current_row.start_date then
      update public.class_enrollments set class_id = p_class_id where id = current_row.id;
      return;
    end if;

    update public.class_enrollments
    set end_date = greatest(p_date, start_date)
    where id = current_row.id;
  end if;

  if p_class_id is not null then
    -- 같은 날짜에 두 반을 다닌 것으로 남지 않게 한다.
    if exists (
      select 1 from public.class_enrollments e
      where e.student_id = p_student_id and e.class_kind = p_kind and e.end_date > p_date
    ) then
      raise exception 'date_overlaps_history';
    end if;
    insert into public.class_enrollments (student_id, class_id, class_kind, start_date)
    values (p_student_id, p_class_id, p_kind, p_date);
  end if;
end;
$$;

-- 휴원하면 자리를 비워 두고, 퇴원하면 모든 반 배정을 끝낸다.
create function public.set_student_status(
  p_student_id uuid,
  p_status text,
  p_expected_status text,
  p_date date
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  current_status text;
  first_day date;
begin
  select s.status, s.enrolled_at into current_status, first_day
  from public.students s where s.id = p_student_id for update;
  if current_status is distinct from p_expected_status then
    raise exception 'stale_data';
  end if;
  if p_date > private.today() then
    raise exception 'future_date';
  end if;
  if p_status <> 'enrolled' and p_date < first_day then
    raise exception 'date_before_enrolled';
  end if;

  update public.students
  set status = p_status,
    paused_at = case when p_status = 'paused' then p_date end,
    withdrawn_at = case when p_status = 'withdrawn' then p_date end
  where id = p_student_id;

  if p_status = 'withdrawn' then
    update public.class_enrollments
    set end_date = greatest(p_date, start_date)
    where student_id = p_student_id and end_date is null;
  end if;
end;
$$;

-- 접근 권한 ----------------------------------------------------------------

alter table public.levels enable row level security;
alter table public.settings enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.class_enrollments enable row level security;

revoke all on public.levels, public.settings, public.classes, public.students,
  public.class_enrollments, public.class_list, public.student_list, public.enrollment_history
from anon, authenticated;

grant select on public.levels, public.settings,
  public.class_list, public.student_list, public.enrollment_history to authenticated;
grant select, insert, update on public.classes, public.students, public.class_enrollments
to authenticated;

create policy "Staff read levels" on public.levels
for select to authenticated using ((select private.is_staff()));
create policy "Staff read settings" on public.settings
for select to authenticated using ((select private.is_staff()));

create policy "Staff read classes" on public.classes
for select to authenticated using ((select private.is_staff()));
create policy "Staff add classes" on public.classes
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit classes" on public.classes
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff read students" on public.students
for select to authenticated using ((select private.is_staff()));
create policy "Staff add students" on public.students
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit students" on public.students
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff read enrollments" on public.class_enrollments
for select to authenticated using ((select private.is_staff()));
create policy "Staff add enrollments" on public.class_enrollments
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit enrollments" on public.class_enrollments
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

revoke execute on function private.today(), private.require_active_class(),
  private.protect_class_with_students() from public;
grant execute on function private.today() to authenticated;

revoke execute on function
  public.save_class(uuid, text, text, uuid, text, text, uuid, text, text, text, timestamptz),
  public.set_class_active(uuid, boolean),
  public.register_student(text, int, date, uuid, uuid),
  public.register_students(jsonb, date),
  public.save_student(uuid, text, int, date, timestamptz),
  public.assign_class(uuid, text, uuid, uuid, date),
  public.set_student_status(uuid, text, text, date)
from public, anon;
grant execute on function
  public.save_class(uuid, text, text, uuid, text, text, uuid, text, text, text, timestamptz),
  public.set_class_active(uuid, boolean),
  public.register_student(text, int, date, uuid, uuid),
  public.register_students(jsonb, date),
  public.save_student(uuid, text, int, date, timestamptz),
  public.assign_class(uuid, text, uuid, uuid, date),
  public.set_student_status(uuid, text, text, date)
to authenticated;
