-- Writing 시험지: 문장 은행, 시험지, 반별 리딩 범위, 학생별 문항.
-- 무엇을 낼지는 앱이 정하고, 문항의 글은 여기서 문장 은행의 원문을 그대로 옮긴다.

create table public.writing_sentences (
  id uuid primary key default gen_random_uuid(),
  unit text not null check (unit ~ '^[1-9]\d?-[1-9]\d?$'),
  sort_no smallint not null check (sort_no > 0),
  korean text not null check (btrim(korean) <> ''),
  english text not null check (btrim(english) <> ''),
  -- 출제할 때 뺀다.
  excluded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint writing_sentences_position unique (unit, sort_no)
);

create table public.writing_tests (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms (id),
  title text not null check (btrim(title) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint writing_tests_title unique (term_id, title)
);

create table public.writing_test_classes (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.writing_tests (id) on delete cascade,
  sort_no smallint not null,
  -- 시스템에 없는 반이면 비운다.
  class_id uuid references public.classes (id),
  class_name text not null check (btrim(class_name) <> ''),
  -- 요청 글에 함께 적힌 리딩·리스닝 범위. 나중에 Reading 시험지에서 쓴다.
  reading_range text not null default '',
  unique (test_id, id),
  unique (test_id, class_id)
);

create table public.writing_test_students (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null,
  test_class_id uuid not null,
  sort_no smallint not null,
  -- 명단에 없는 이름이면 비운다.
  student_id uuid references public.students (id),
  student_name text not null check (btrim(student_name) <> ''),
  units text[] not null check (cardinality(units) between 1 and 4),
  -- 출제한 순간의 25문항 [{sentence_id, unit, korean, english}]. 아직 출제하지 못했으면 비운다.
  questions jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  foreign key (test_id, test_class_id)
    references public.writing_test_classes (test_id, id) on delete cascade,
  constraint writing_test_students_once unique (test_id, student_id)
);

create trigger writing_sentences_set_updated before insert or update on public.writing_sentences
for each row execute function private.set_updated();
create trigger writing_tests_set_updated before insert or update on public.writing_tests
for each row execute function private.set_updated();
create trigger writing_test_students_set_updated
before insert or update on public.writing_test_students
for each row execute function private.set_updated();

-- 잠긴 분기 보호 --------------------------------------------------------------

create trigger writing_tests_reject_locked_term
before insert or update or delete on public.writing_tests
for each row execute function private.reject_locked_term();

-- reject_locked_term과 같은 일을 test_id가 있는 표에서 한다.
create function private.reject_locked_writing_test()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected uuid[];
  term_status text;
begin
  if tg_op = 'INSERT' then
    affected := array[new.test_id];
  elsif tg_op = 'DELETE' then
    affected := array[old.test_id];
  else
    affected := array[old.test_id, new.test_id];
  end if;

  for term_status in
    select t.status from public.terms t
    where t.id in (select w.term_id from public.writing_tests w where w.id = any (affected))
    order by t.id for share
  loop
    if term_status = 'locked' then
      raise exception 'term_locked' using hint = '잠긴 분기의 자료는 고칠 수 없습니다.';
    end if;
  end loop;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger writing_test_classes_reject_locked
before insert or update or delete on public.writing_test_classes
for each row execute function private.reject_locked_writing_test();
create trigger writing_test_students_reject_locked
before insert or update or delete on public.writing_test_students
for each row execute function private.reject_locked_writing_test();

-- 화면에서 읽는 목록 ------------------------------------------------------------

create view public.writing_test_list with (security_invoker = true) as
select
  w.id, w.term_id, w.title, w.created_at, w.updated_at,
  (select count(*) from public.writing_test_classes c where c.test_id = w.id)::int as class_count,
  (select count(*) from public.writing_test_students s where s.test_id = w.id)::int
    as student_count,
  (
    select count(*) from public.writing_test_students s
    where s.test_id = w.id and s.questions is null
  )::int as undrawn_count
from public.writing_tests w;

-- 저장 -----------------------------------------------------------------------

-- 문장 번호 25개를 원문이 담긴 문항으로 바꾼다. 개수가 다르거나 같은 문제가 있으면 저장하지 않는다.
create function private.writing_questions(p_sentence_ids jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  built jsonb;
  total int;
  different int;
begin
  if p_sentence_ids is null or jsonb_typeof(p_sentence_ids) = 'null' then
    return null;
  end if;
  select
    jsonb_agg(
      jsonb_build_object(
        'sentence_id', s.id, 'unit', s.unit, 'korean', s.korean, 'english', s.english
      ) order by i.no
    ),
    count(*),
    count(distinct regexp_replace(regexp_replace(s.korean, '\s+', '', 'g'), '[.?!]+$', ''))
  into built, total, different
  from jsonb_array_elements_text(p_sentence_ids) with ordinality i (id, no)
  join public.writing_sentences s on s.id = i.id::uuid;
  if total <> 25 or different <> 25 or jsonb_array_length(p_sentence_ids) <> 25 then
    raise exception 'writing_questions_invalid';
  end if;
  return built;
end;
$$;

-- 아직 없는 단원만 넣는다. 이미 있는 단원은 앱에서 고친 내용을 지키려고 건드리지 않는다.
create function public.import_writing_sentences(p_sentences jsonb)
returns int
language plpgsql
set search_path = ''
as $$
declare
  created int;
begin
  insert into public.writing_sentences (unit, sort_no, korean, english, excluded)
  select i.unit, i.sort_no, i.korean, i.english, i.excluded
  from jsonb_to_recordset(p_sentences)
    i (unit text, sort_no smallint, korean text, english text, excluded boolean)
  where not exists (select 1 from public.writing_sentences s where s.unit = i.unit);
  get diagnostics created = row_count;
  return created;
end;
$$;

create function public.save_writing_sentence(
  p_id uuid,
  p_unit text,
  p_korean text,
  p_english text,
  p_excluded boolean,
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
    insert into public.writing_sentences (unit, sort_no, korean, english, excluded)
    select p_unit, coalesce(max(s.sort_no), 0) + 1, p_korean, p_english, p_excluded
    from public.writing_sentences s where s.unit = p_unit
    returning id into saved;
    return saved;
  end if;
  update public.writing_sentences
  set korean = p_korean, english = p_english, excluded = p_excluded
  where id = p_id and updated_at = p_expected_updated_at
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

-- 새 시험지를 만들거나, 이미 있는 시험지의 맨 뒤에 반과 학생을 더한다. 있던 학생은 바꾸지 않는다.
-- p_classes: [{class_id, class_name, reading_range,
--              students: [{student_id, student_name, units, sentence_ids}]}]
create function public.save_writing_test(
  p_id uuid,
  p_term_id uuid,
  p_title text,
  p_classes jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  test uuid := p_id;
  item jsonb;
  target uuid;
begin
  if test is null then
    insert into public.writing_tests (term_id, title) values (p_term_id, p_title)
    returning id into test;
  else
    -- 두 사람이 함께 더해도 순서가 겹치지 않게 한 명씩 처리한다.
    update public.writing_tests set title = title where id = test;
    if not found then
      raise exception 'stale_data';
    end if;
  end if;

  for item in select value from jsonb_array_elements(p_classes) loop
    select c.id into target from public.writing_test_classes c
    where c.test_id = test and (
      c.class_id = (item ->> 'class_id')::uuid
      or (c.class_id is null and item ->> 'class_id' is null
        and c.class_name = item ->> 'class_name')
    );
    if target is null then
      insert into public.writing_test_classes (
        test_id, sort_no, class_id, class_name, reading_range
      )
      select
        test, coalesce(max(c.sort_no), 0) + 1, (item ->> 'class_id')::uuid,
        item ->> 'class_name', coalesce(item ->> 'reading_range', '')
      from public.writing_test_classes c where c.test_id = test
      returning id into target;
    elsif coalesce(item ->> 'reading_range', '') <> '' then
      update public.writing_test_classes set reading_range = item ->> 'reading_range'
      where id = target;
    end if;

    insert into public.writing_test_students (
      test_id, test_class_id, sort_no, student_id, student_name, units, questions
    )
    select
      test, target,
      s.no + coalesce((
        select max(o.sort_no) from public.writing_test_students o where o.test_class_id = target
      ), 0),
      (s.value ->> 'student_id')::uuid, s.value ->> 'student_name',
      array(select jsonb_array_elements_text(s.value -> 'units')),
      private.writing_questions(s.value -> 'sentence_ids')
    from jsonb_array_elements(item -> 'students') with ordinality s (value, no);
  end loop;
  return test;
end;
$$;

-- 학생의 범위와 문항을 새로 저장한다. 그 사이 다른 사람이 고쳤으면 아무것도 저장하지 않는다.
-- p_items: [{id, updated_at, units, sentence_ids}]
create function public.save_writing_questions(p_items jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  item jsonb;
begin
  for item in select value from jsonb_array_elements(p_items) loop
    update public.writing_test_students
    set units = array(select jsonb_array_elements_text(item -> 'units')),
      questions = private.writing_questions(item -> 'sentence_ids')
    where id = (item ->> 'id')::uuid and updated_at = (item ->> 'updated_at')::timestamptz;
    if not found then
      raise exception 'stale_data';
    end if;
  end loop;
end;
$$;

create function public.remove_writing_test_student(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  class uuid;
begin
  delete from public.writing_test_students where id = p_id returning test_class_id into class;
  if class is null then
    raise exception 'stale_data';
  end if;
  delete from public.writing_test_classes c
  where c.id = class and c.reading_range = ''
    and not exists (select 1 from public.writing_test_students s where s.test_class_id = c.id);
end;
$$;

create function public.delete_writing_test(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.writing_tests where id = p_id;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 권한 -----------------------------------------------------------------------
-- 승인된 직원은 모두 보고, 원장·선생님·조교가 고친다.

alter table public.writing_sentences enable row level security;
alter table public.writing_tests enable row level security;
alter table public.writing_test_classes enable row level security;
alter table public.writing_test_students enable row level security;

revoke all on
  public.writing_sentences, public.writing_tests, public.writing_test_classes,
  public.writing_test_students, public.writing_test_list
from anon, authenticated;
grant select on public.writing_test_list to authenticated;
grant select, insert, update on public.writing_sentences to authenticated;
grant select, insert, update, delete on
  public.writing_tests, public.writing_test_classes, public.writing_test_students
to authenticated;

create policy "Staff read writing sentences" on public.writing_sentences
for select to authenticated using ((select private.is_staff()));
create policy "Teachers add writing sentences" on public.writing_sentences
for insert to authenticated
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers edit writing sentences" on public.writing_sentences
for update to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));

create policy "Staff read writing tests" on public.writing_tests
for select to authenticated using ((select private.is_staff()));
create policy "Teachers add writing tests" on public.writing_tests
for insert to authenticated
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers edit writing tests" on public.writing_tests
for update to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers delete writing tests" on public.writing_tests
for delete to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')));

create policy "Staff read writing test classes" on public.writing_test_classes
for select to authenticated using ((select private.is_staff()));
create policy "Teachers add writing test classes" on public.writing_test_classes
for insert to authenticated
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers edit writing test classes" on public.writing_test_classes
for update to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers delete writing test classes" on public.writing_test_classes
for delete to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')));

create policy "Staff read writing test students" on public.writing_test_students
for select to authenticated using ((select private.is_staff()));
create policy "Teachers add writing test students" on public.writing_test_students
for insert to authenticated
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers edit writing test students" on public.writing_test_students
for update to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers delete writing test students" on public.writing_test_students
for delete to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')));

revoke execute on function private.reject_locked_writing_test() from public;
revoke execute on function private.writing_questions(jsonb) from public;
grant execute on function private.writing_questions(jsonb) to authenticated;
revoke execute on function
  public.import_writing_sentences(jsonb),
  public.save_writing_sentence(uuid, text, text, text, boolean, timestamptz),
  public.save_writing_test(uuid, uuid, text, jsonb),
  public.save_writing_questions(jsonb),
  public.remove_writing_test_student(uuid),
  public.delete_writing_test(uuid)
from public, anon;
grant execute on function
  public.import_writing_sentences(jsonb),
  public.save_writing_sentence(uuid, text, text, text, boolean, timestamptz),
  public.save_writing_test(uuid, uuid, text, jsonb),
  public.save_writing_questions(jsonb),
  public.remove_writing_test_student(uuid),
  public.delete_writing_test(uuid)
to authenticated;
