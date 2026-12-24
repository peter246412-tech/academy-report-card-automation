-- 시험지 보관함: 교재마다 모아 두는 공식 시험지. 해마다 다시 쓰므로 분기에 묶지 않는다.
-- 원본 PDF는 교재 원본과 같은 비공개 보관함에 그대로 두고, 머리글은 열 때마다 새로 얹는다.

create table public.exam_papers (
  id uuid primary key default gen_random_uuid(),
  textbook_id uuid not null references public.textbooks (id) on delete cascade,
  -- 범위: Unit(챕터) 번호, 쪽수, 책 전체
  range_kind text not null check (range_kind in ('unit', 'page', 'all')),
  range_from smallint check (range_from > 0),
  range_to smallint,
  name text check (btrim(name) <> ''),
  -- 이름·날짜·점수 칸을 넣을 쪽
  name_fields text not null default 'first' check (name_fields in ('first', 'all', 'none')),
  -- 위 여백이 좁아 원본을 조금 줄여 머리글 자리를 만든다.
  shrink boolean not null default false,
  -- 복제한 시험지는 같은 원본을 함께 쓴다.
  file_path text not null,
  file_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint exam_papers_range check (
    case when range_kind = 'all' then range_from is null and range_to is null
    else range_from is not null and range_to is not null and range_to >= range_from end
  )
);
create index exam_papers_textbook on public.exam_papers (textbook_id);
create index exam_papers_file on public.exam_papers (file_path);
create trigger exam_papers_set_updated before insert or update on public.exam_papers
for each row execute function private.set_updated();

create or replace view public.textbook_list with (security_invoker = true) as
select
  b.id, b.area, b.name, b.template_id, t.name as template_name, b.file_name, b.updated_at,
  (select count(*) from public.textbook_pages p where p.textbook_id = b.id)::int as page_count,
  (select count(*) from public.exam_papers e where e.textbook_id = b.id)::int as paper_count
from public.textbooks b
left join public.exam_templates t on t.id = b.template_id;

-- 저장 ------------------------------------------------------------------------

-- 새로 올리거나(p_id가 null) 범위·이름·머리글을 고친다. 원본 파일은 바꾸지 않는다.
create function public.save_exam_paper(
  p_id uuid,
  p_textbook_id uuid,
  p_range_kind text,
  p_range_from int,
  p_range_to int,
  p_name text,
  p_name_fields text,
  p_shrink boolean,
  p_file_path text,
  p_file_name text,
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
    insert into public.exam_papers (
      textbook_id, range_kind, range_from, range_to, name, name_fields, shrink, file_path, file_name
    )
    select
      b.id, p_range_kind, p_range_from, p_range_to, p_name, p_name_fields, p_shrink,
      p_file_path, p_file_name
    from public.textbooks b
    where b.id = p_textbook_id and b.area in ('reading', 'grammar')
    returning id into saved;
  else
    update public.exam_papers
    set range_kind = p_range_kind, range_from = p_range_from, range_to = p_range_to,
      name = p_name, name_fields = p_name_fields, shrink = p_shrink
    where id = p_id and updated_at = p_expected_updated_at
    returning id into saved;
  end if;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

create function public.copy_exam_paper(p_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  saved uuid;
begin
  insert into public.exam_papers (
    textbook_id, range_kind, range_from, range_to, name, name_fields, shrink, file_path, file_name
  )
  select
    textbook_id, range_kind, range_from, range_to,
    left(coalesce(name || ' ', ''), 94) || '(복사본)', name_fields, shrink, file_path, file_name
  from public.exam_papers where id = p_id
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

-- 이제 아무 시험지도 쓰지 않는 원본의 경로를 돌려준다. 복제한 시험지가 남아 있으면 null이다.
create function public.delete_exam_paper(p_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  old_path text;
begin
  delete from public.exam_papers where id = p_id returning file_path into old_path;
  if not found then
    raise exception 'stale_data';
  end if;
  if exists (select 1 from public.exam_papers e where e.file_path = old_path) then
    return null;
  end if;
  return old_path;
end;
$$;

-- 지운 교재의 원본과 함께 지워진 시험지의 원본 경로를 모두 돌려준다.
drop function public.delete_textbook(uuid);
create function public.delete_textbook(p_id uuid)
returns text[]
language plpgsql
set search_path = ''
as $$
declare
  old_paths text[];
  book_path text;
begin
  select coalesce(array_agg(distinct e.file_path), '{}') into old_paths
  from public.exam_papers e where e.textbook_id = p_id;
  delete from public.textbooks where id = p_id returning file_path into book_path;
  if not found then
    raise exception 'stale_data';
  end if;
  return array_remove(old_paths || book_path, null);
end;
$$;

-- 시험지가 있는 교재도 시험지를 만들지 않는 영역으로 옮기지 못하게 한다.
create or replace function public.save_textbook(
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
  if p_area not in ('reading', 'grammar') and (
    exists (select 1 from public.textbook_pages p where p.textbook_id = p_id)
    or exists (select 1 from public.exam_papers e where e.textbook_id = p_id)
  )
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

-- 권한 ------------------------------------------------------------------------

alter table public.exam_papers enable row level security;
revoke all on public.exam_papers from anon, authenticated;
grant select, insert, update, delete on public.exam_papers to authenticated;

create policy "Staff read exam papers" on public.exam_papers
for select to authenticated using ((select private.is_staff()));
create policy "Teachers add exam papers" on public.exam_papers
for insert to authenticated
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers edit exam papers" on public.exam_papers
for update to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')))
with check ((select private.has_role('admin', 'teacher', 'assistant')));
create policy "Teachers delete exam papers" on public.exam_papers
for delete to authenticated
using ((select private.has_role('admin', 'teacher', 'assistant')));

revoke execute on function
  public.save_exam_paper(
    uuid, uuid, text, int, int, text, text, boolean, text, text, timestamptz
  ),
  public.copy_exam_paper(uuid),
  public.delete_exam_paper(uuid),
  public.delete_textbook(uuid)
from public, anon;
grant execute on function
  public.save_exam_paper(
    uuid, uuid, text, int, int, text, text, boolean, text, text, timestamptz
  ),
  public.copy_exam_paper(uuid),
  public.delete_exam_paper(uuid),
  public.delete_textbook(uuid)
to authenticated;
