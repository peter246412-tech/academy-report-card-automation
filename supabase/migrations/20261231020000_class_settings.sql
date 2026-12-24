-- 이름만 등록한 담당의 역할(선생님, 조교)과 반마다 정하는 시험지 기본값.

alter table public.teachers
add column role text not null default 'teacher' check (role in ('teacher', 'assistant'));
update public.teachers t set role = a.role::text
from public.staff_allowlist a
where a.email = t.email and a.role::text = 'assistant';

-- 직원 계정이 있으면 계정의 역할이 우선이다.
create or replace view public.teacher_list with (security_invoker = true) as
select
  t.id, t.name, t.email, t.is_active, t.updated_at, a.email is not null as has_account,
  coalesce(a.role, t.role::public.staff_role) as role
from public.teachers t
left join public.staff_allowlist a on a.email = t.email;

-- 직원에서 빠져도 조교는 조교로 남는다.
create or replace function private.sync_staff_teacher()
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
    update public.teachers t set role = new.role::text
    where t.email = new.email and t.role <> new.role::text;
  end if;
  return null;
end;
$$;

drop function public.save_teacher(uuid, text, text, boolean, timestamptz);
create function public.save_teacher(
  p_id uuid,
  p_name text,
  p_email text,
  p_role text,
  p_is_active boolean,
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
    insert into public.teachers (name, email, role) values (p_name, p_email, p_role)
    returning id into saved;
    return saved;
  end if;

  update public.teachers
  set name = p_name, email = p_email, role = p_role, is_active = p_is_active
  where id = p_id and updated_at = p_expected_updated_at
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

-- 시험지 기본값. 시험지를 만들 때 처음부터 골라져 있다. 기본값은 src/lib/test-settings.ts와 같다.
alter table public.classes
add column test_question_count smallint not null default 20
  check (test_question_count in (15, 20, 25, 30)),
add column test_written_count smallint not null default 4,
add column test_difficulty text not null default 'basic'
  check (test_difficulty in ('original', 'basic', 'hard')),
add column test_language text not null default 'ko' check (test_language in ('ko', 'en', 'mixed')),
add constraint classes_test_written_count
  check (test_written_count between 0 and test_question_count);

create or replace view public.class_list with (security_invoker = true) as
select
  c.id, c.kind, c.name, c.name_key, c.level_id, l.name as level_name, l.sort_order as level_order,
  c.sort_no, c.days, c.time_slot, c.teacher_id, t.name as teacher_name,
  c.default_vocab_book, c.default_wg_book, c.default_rl_book,
  c.is_active, c.closed_at, c.updated_at,
  count(s.id) filter (where s.status = 'enrolled')::int as enrolled_count,
  count(s.id) filter (where s.status = 'paused')::int as paused_count,
  coalesce(a.role, t.role::public.staff_role) as teacher_role,
  c.test_question_count, c.test_written_count, c.test_difficulty, c.test_language
from public.classes c
left join public.levels l on l.id = c.level_id
left join public.teachers t on t.id = c.teacher_id
left join public.staff_allowlist a on a.email = t.email
left join public.class_enrollments e on e.class_id = c.id and e.end_date is null
left join public.students s on s.id = e.student_id
group by c.id, l.id, t.id, a.email;

drop function public.save_class(
  uuid, text, text, uuid, text, text, uuid, text, text, text, timestamptz
);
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
  p_test_question_count int,
  p_test_written_count int,
  p_test_difficulty text,
  p_test_language text,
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
      default_vocab_book, default_wg_book, default_rl_book,
      test_question_count, test_written_count, test_difficulty, test_language
    )
    values (
      p_kind, p_name, p_level_id, p_days, p_time_slot, p_teacher_id,
      p_vocab_book, p_wg_book, p_rl_book,
      p_test_question_count, p_test_written_count, p_test_difficulty, p_test_language
    )
    returning id into saved;
    return saved;
  end if;

  update public.classes
  set name = p_name, level_id = p_level_id, days = p_days, time_slot = p_time_slot,
    teacher_id = p_teacher_id, default_vocab_book = p_vocab_book,
    default_wg_book = p_wg_book, default_rl_book = p_rl_book,
    test_question_count = p_test_question_count, test_written_count = p_test_written_count,
    test_difficulty = p_test_difficulty, test_language = p_test_language
  where id = p_id and updated_at = p_expected_updated_at
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

revoke execute on function
  public.save_teacher(uuid, text, text, text, boolean, timestamptz),
  public.save_class(
    uuid, text, text, uuid, text, text, uuid, text, text, text, int, int, text, text, timestamptz
  )
from public, anon;
grant execute on function
  public.save_teacher(uuid, text, text, text, boolean, timestamptz),
  public.save_class(
    uuid, text, text, uuid, text, text, uuid, text, text, text, int, int, text, text, timestamptz
  )
to authenticated;
