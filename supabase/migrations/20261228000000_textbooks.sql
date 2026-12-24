-- 교재관리: 시험 양식, 교재, 교재 본문. 원본 파일은 비공개 Storage에 둔다.
-- 승인된 직원은 모두 보고, 원장·선생님·조교가 고친다.

-- 시험 양식 -------------------------------------------------------------------
-- sections: [{type, count, choices, multiple, passages}] 순서대로 출제한다.
--   passages는 지문마다 낼 문항 수, multiple은 복수 정답이다.
-- question_language / choice_language: ko | en | mixed | last_en(지문의 마지막 질문만 영어)

create table public.exam_templates (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('reading', 'grammar')),
  name text not null check (btrim(name) <> ''),
  sort_no smallint not null default 100,
  question_count smallint not null check (question_count between 1 and 100),
  question_language text not null
    check (question_language in ('ko', 'en', 'mixed', 'last_en')),
  choice_language text not null check (choice_language in ('ko', 'en', 'mixed')),
  sections jsonb not null check (jsonb_typeof(sections) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint exam_templates_name unique (name),
  -- 교재의 영역과 양식의 영역이 같은지 외래키로 확인한다.
  unique (id, area)
);
create trigger exam_templates_set_updated before insert or update on public.exam_templates
for each row execute function private.set_updated();

insert into public.exam_templates (
  area, name, sort_no, question_count, question_language, choice_language, sections
)
values
  ('reading', '알파리딩', 1, 30, 'last_en', 'en', '[
    {"type": "reading", "count": 18, "choices": 3, "passages": [3, 3, 3, 3, 2, 2, 2]},
    {"type": "word_meaning", "count": 2},
    {"type": "rewrite", "count": 2},
    {"type": "unscramble", "count": 4},
    {"type": "translate", "count": 4}
  ]'),
  ('reading', '리딩그래피 2', 2, 20, 'ko', 'ko', '[
    {"type": "word_choice", "count": 1, "choices": 3},
    {"type": "reading", "count": 18, "choices": 3},
    {"type": "find_words", "count": 1}
  ]'),
  ('reading', '리딩그래피 4', 3, 20, 'ko', 'ko', '[
    {"type": "word_choice", "count": 1, "choices": 3},
    {"type": "reading", "count": 18, "choices": 3},
    {"type": "find_words", "count": 1}
  ]'),
  ('reading', '리딩그래피 4 심화', 4, 20, 'mixed', 'ko', '[
    {"type": "word_choice", "count": 1, "choices": 3},
    {"type": "reading", "count": 14, "choices": 3},
    {"type": "structure", "count": 2, "choices": 3},
    {"type": "grammar", "count": 2, "choices": 3},
    {"type": "find_words", "count": 1}
  ]'),
  ('reading', 'W.W. PRIME 4', 5, 15, 'mixed', 'mixed', '[
    {"type": "reading", "count": 10, "choices": 3, "passages": [2, 2, 2, 2, 2]},
    {"type": "grammar", "count": 4, "choices": 3},
    {"type": "find_words", "count": 1}
  ]'),
  ('reading', '모의고사 바이블 입문', 6, 15, 'ko', 'mixed', '[
    {"type": "gist", "count": 5, "choices": 5, "passages": [1, 1, 1, 1, 1]},
    {"type": "topic", "count": 5, "choices": 5, "passages": [1, 1, 1, 1, 1]},
    {"type": "title", "count": 5, "choices": 5, "passages": [1, 1, 1, 1, 1]}
  ]'),
  ('reading', '리딩튜터 스타터 2', 7, 25, 'last_en', 'mixed', '[
    {"type": "vocabulary", "count": 3, "choices": 3},
    {"type": "grammar", "count": 5, "choices": 3},
    {"type": "unscramble", "count": 7},
    {"type": "reading", "count": 10, "choices": 3, "passages": [2, 2, 2, 2, 2]}
  ]'),
  ('reading', '리딩튜터 주니어 1', 8, 25, 'en', 'en', '[
    {"type": "vocabulary", "count": 3, "choices": 3},
    {"type": "grammar", "count": 5, "choices": 3},
    {"type": "unscramble", "count": 7},
    {"type": "reading", "count": 10, "choices": 3, "passages": [2, 2, 2, 2, 2]}
  ]'),
  ('grammar', '포인트그래머', 1, 25, 'ko', 'en', '[
    {"type": "grammar", "count": 10, "choices": 5},
    {"type": "usage", "count": 5, "choices": 5},
    {"type": "grammar", "count": 5, "choices": 5, "multiple": true},
    {"type": "blank", "count": 5}
  ]'),
  ('grammar', '포인트그래머 기초', 2, 25, 'ko', 'en', '[
    {"type": "pick_two", "count": 20, "choices": 2},
    {"type": "passive", "count": 5}
  ]');

-- 교재 ------------------------------------------------------------------------

create table public.textbooks (
  id uuid primary key default gen_random_uuid(),
  area text not null
    check (area in ('reading', 'writing', 'grammar', 'listening', 'vocabulary')),
  name text not null check (btrim(name) <> ''),
  name_key text not null
    generated always as (lower(regexp_replace(name, '[[:space:]-]+', '', 'g'))) stored,
  template_id uuid,
  -- 올린 원본. textbooks 보관함 안의 경로이고, 사진이나 붙여넣은 글이면 비운다.
  file_path text,
  file_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint textbooks_name unique (area, name_key),
  constraint textbooks_template_area
    foreign key (template_id, area) references public.exam_templates (id, area),
  check ((file_path is null) = (file_name is null))
);
create trigger textbooks_set_updated before insert or update on public.textbooks
for each row execute function private.set_updated();

create table public.textbook_pages (
  id uuid primary key default gen_random_uuid(),
  textbook_id uuid not null references public.textbooks (id) on delete cascade,
  page_no smallint not null check (page_no > 0),
  -- 몇 번째 Unit(챕터)인지. 차례나 Review이거나 찾지 못했으면 비운다.
  unit_no smallint check (unit_no > 0),
  unit_title text,
  body text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  unique (textbook_id, page_no)
);
create trigger textbook_pages_set_updated before insert or update on public.textbook_pages
for each row execute function private.set_updated();

create view public.textbook_list with (security_invoker = true) as
select
  b.id, b.area, b.name, b.template_id, t.name as template_name, b.file_name, b.updated_at,
  (select count(*) from public.textbook_pages p where p.textbook_id = b.id)::int as page_count
from public.textbooks b
left join public.exam_templates t on t.id = b.template_id;

-- 저장 ------------------------------------------------------------------------

create function public.save_textbook(
  p_id uuid,
  p_area text,
  p_name text,
  p_template_id uuid,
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
    insert into public.textbooks (area, name, template_id)
    values (p_area, p_name, p_template_id)
    returning id into saved;
    return saved;
  end if;
  if p_area not in ('reading', 'grammar')
    and exists (select 1 from public.textbook_pages p where p.textbook_id = p_id)
  then
    raise exception 'textbook_has_body';
  end if;
  update public.textbooks
  set area = p_area, name = p_name, template_id = p_template_id
  where id = p_id and updated_at = p_expected_updated_at
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

-- 본문을 통째로 바꾸거나(p_append = false) 뒤에 더한다. 바꾸기 전의 원본 경로를 돌려준다.
-- p_pages: [{unit_no, unit_title, text}] 순서대로 쪽 번호를 붙인다.
create function public.save_textbook_body(
  p_id uuid,
  p_pages jsonb,
  p_append boolean,
  p_file_path text,
  p_file_name text
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  old_path text;
  last_page int := 0;
begin
  select b.file_path into old_path from public.textbooks b
  where b.id = p_id and b.area in ('reading', 'grammar') for update;
  if not found then
    raise exception 'stale_data';
  end if;
  if p_append then
    select coalesce(max(p.page_no), 0) into last_page
    from public.textbook_pages p where p.textbook_id = p_id;
  else
    delete from public.textbook_pages where textbook_id = p_id;
    update public.textbooks set file_path = p_file_path, file_name = p_file_name where id = p_id;
  end if;
  insert into public.textbook_pages (textbook_id, page_no, unit_no, unit_title, body)
  select
    p_id, last_page + i.no, (i.value ->> 'unit_no')::smallint, i.value ->> 'unit_title',
    i.value ->> 'text'
  from jsonb_array_elements(p_pages) with ordinality i (value, no);
  return case when p_append then null else old_path end;
end;
$$;

create function public.save_textbook_page(
  p_id uuid,
  p_body text,
  p_unit_no int,
  p_expected_updated_at timestamptz
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.textbook_pages
  set body = p_body, unit_no = p_unit_no,
    unit_title = case when unit_no is not distinct from p_unit_no then unit_title end
  where id = p_id and updated_at = p_expected_updated_at;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 지운 교재의 원본 경로를 돌려준다.
create function public.delete_textbook(p_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  old_path text;
begin
  delete from public.textbooks where id = p_id returning file_path into old_path;
  if not found then
    raise exception 'stale_data';
  end if;
  return old_path;
end;
$$;

-- 원본 파일 -------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('textbooks', 'textbooks', false, 52428800, array['application/pdf']);

create policy "Staff read textbook files" on storage.objects
for select to authenticated
using (bucket_id = 'textbooks' and (select private.is_staff()));
create policy "Teachers add textbook files" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'textbooks' and (select private.has_role('admin', 'teacher', 'assistant'))
);
create policy "Teachers delete textbook files" on storage.objects
for delete to authenticated
using (bucket_id = 'textbooks' and (select private.has_role('admin', 'teacher', 'assistant')));

-- 권한 ------------------------------------------------------------------------

alter table public.exam_templates enable row level security;
alter table public.textbooks enable row level security;
alter table public.textbook_pages enable row level security;

revoke all on
  public.exam_templates, public.textbooks, public.textbook_pages, public.textbook_list
from anon, authenticated;
grant select on public.textbook_list to authenticated;
grant select, insert, update, delete on
  public.exam_templates, public.textbooks, public.textbook_pages
to authenticated;

create policy "Staff read exam templates" on public.exam_templates
for select to authenticated using ((select private.is_staff()));
create policy "Teachers add exam templates" on public.exam_templates
for insert to authenticated
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers edit exam templates" on public.exam_templates
for update to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers delete exam templates" on public.exam_templates
for delete to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')));

create policy "Staff read textbooks" on public.textbooks
for select to authenticated using ((select private.is_staff()));
create policy "Teachers add textbooks" on public.textbooks
for insert to authenticated
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers edit textbooks" on public.textbooks
for update to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers delete textbooks" on public.textbooks
for delete to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')));

create policy "Staff read textbook pages" on public.textbook_pages
for select to authenticated using ((select private.is_staff()));
create policy "Teachers add textbook pages" on public.textbook_pages
for insert to authenticated
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers edit textbook pages" on public.textbook_pages
for update to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers delete textbook pages" on public.textbook_pages
for delete to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')));

revoke execute on function
  public.save_textbook(uuid, text, text, uuid, timestamptz),
  public.save_textbook_body(uuid, jsonb, boolean, text, text),
  public.save_textbook_page(uuid, text, int, timestamptz),
  public.delete_textbook(uuid)
from public, anon;
grant execute on function
  public.save_textbook(uuid, text, text, uuid, timestamptz),
  public.save_textbook_body(uuid, jsonb, boolean, text, text),
  public.save_textbook_page(uuid, text, int, timestamptz),
  public.delete_textbook(uuid)
to authenticated;
