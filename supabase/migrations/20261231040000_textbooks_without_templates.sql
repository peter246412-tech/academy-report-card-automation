-- 교재마다 고르던 시험 양식을 없앤다. exam_templates는 AI가 참고하는 자료로만 남고 화면에 나오지 않는다.

drop view public.textbook_list;
drop function public.save_textbook(uuid, text, text, uuid, timestamptz);
alter table public.textbooks drop column template_id;

create view public.textbook_list with (security_invoker = true) as
select
  b.id, b.area, b.name, b.file_name, b.updated_at,
  (select count(*) from public.textbook_pages p where p.textbook_id = b.id)::int as page_count,
  (select count(*) from public.exam_papers e where e.textbook_id = b.id)::int as paper_count
from public.textbooks b;

create function public.save_textbook(
  p_id uuid,
  p_area text,
  p_name text,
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
    insert into public.textbooks (area, name) values (p_area, p_name) returning id into saved;
    return saved;
  end if;
  if p_area not in ('reading', 'grammar') and (
    exists (select 1 from public.textbook_pages p where p.textbook_id = p_id)
    or exists (select 1 from public.exam_papers e where e.textbook_id = p_id)
  )
  then
    raise exception 'textbook_has_body';
  end if;
  update public.textbooks set area = p_area, name = p_name
  where id = p_id and updated_at = p_expected_updated_at
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

revoke all on public.textbook_list from anon, authenticated;
grant select on public.textbook_list to authenticated;
revoke execute on function public.save_textbook(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.save_textbook(uuid, text, text, timestamptz) to authenticated;
