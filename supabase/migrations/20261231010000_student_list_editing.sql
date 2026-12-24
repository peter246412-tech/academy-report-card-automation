-- 학생관리 목록에서 바로 고치기, 여러 명 옮기기와 퇴원, 퇴원 되돌리기, 학부모 코드.

-- 비어 있으면 엄마 번호 뒤 4자리를 쓴다.
alter table public.student_contacts
add column parent_code text,
add constraint student_contacts_parent_code check (parent_code ~ '^\d{4}$');

-- 연락처까지 목록 한 줄에 담는다. 승인된 직원만 읽는다(RLS).
create or replace view public.student_list with (security_invoker = true) as
select
  s.id, s.name, s.school_grade, s.status, s.enrolled_at, s.paused_at, s.withdrawn_at, s.updated_at,
  r.class_id as regular_class_id, rc.name as regular_class_name,
  g.class_id as grammar_class_id, gc.name as grammar_class_name,
  s.legacy_id,
  k.phone, m.phone as mother_phone, f.phone as father_phone,
  coalesce(k.parent_code, right(m.phone, 4)) as parent_code,
  coalesce(k.care_pickup, false) as care_pickup, k.care_school, k.care_phone, k.care_extension
from public.students s
left join public.class_enrollments r
  on r.student_id = s.id and r.class_kind = 'regular' and r.end_date is null
left join public.classes rc on rc.id = r.class_id
left join public.class_enrollments g
  on g.student_id = s.id and g.class_kind = 'grammar' and g.end_date is null
left join public.classes gc on gc.id = g.class_id
left join public.student_contacts k on k.student_id = s.id
left join lateral (
  select p.phone from public.student_guardians p
  where p.student_id = s.id and p.relation = 'mother' order by p.sort_no limit 1
) m on true
left join lateral (
  select p.phone from public.student_guardians p
  where p.student_id = s.id and p.relation = 'father' order by p.sort_no limit 1
) f on true;

-- 연락처는 이제 목록과 신입 등록에서만 적는다.
drop function public.save_student_contact(uuid, text, jsonb, boolean, text, text, text, timestamptz);
drop view public.student_contact_list;
drop function public.save_student(uuid, text, int, date, timestamptz);

-- 엄마나 아빠 번호 하나를 바꾼다. null이면 지운다. 같은 관계가 여러 개면 첫 번호만 바꾼다.
create function private.set_guardian_phone(p_student_id uuid, p_relation text, p_phone text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  place smallint;
begin
  delete from public.student_guardians g
  where g.student_id = p_student_id and g.sort_no = (
    select min(x.sort_no) from public.student_guardians x
    where x.student_id = p_student_id and x.relation = p_relation
  )
  returning g.sort_no into place;
  if p_phone is not null then
    insert into public.student_guardians (student_id, sort_no, relation, phone)
    select p_student_id, coalesce(place, max(x.sort_no) + 1, 1), p_relation, p_phone
    from public.student_guardians x where x.student_id = p_student_id;
  end if;
end;
$$;

-- 목록의 칸 하나를 저장한다. 화면에서 본 값(p_expected)과 지금 값이 다르면 덮어쓰지 않는다.
create function public.save_student_cell(
  p_id uuid, p_field text, p_value text, p_expected text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  item public.student_list;
  current_value text;
begin
  -- 고칠 권한이 없으면 잠글 수 있는 줄도 없다.
  perform 1 from public.students s where s.id = p_id for update;
  if not found then
    raise exception 'stale_data';
  end if;
  select * into item from public.student_list l where l.id = p_id;
  current_value := case p_field
    when 'name' then item.name
    when 'school_grade' then item.school_grade::text
    when 'phone' then item.phone
    when 'mother_phone' then item.mother_phone
    when 'father_phone' then item.father_phone
    when 'parent_code' then item.parent_code
    when 'care_pickup' then item.care_pickup::text
    when 'care_school' then item.care_school
    when 'care_phone' then item.care_phone
    when 'care_extension' then item.care_extension
    else 'unknown_field'
  end;
  if current_value is not distinct from p_value then
    return;
  end if;
  if current_value is distinct from p_expected then
    raise exception 'stale_data';
  end if;

  if p_field = 'name' then
    update public.students set name = p_value where id = p_id;
    return;
  elsif p_field = 'school_grade' then
    update public.students set school_grade = p_value::smallint where id = p_id;
    return;
  end if;

  insert into public.student_contacts (student_id) values (p_id) on conflict do nothing;
  case p_field
    when 'phone' then
      update public.student_contacts set phone = p_value where student_id = p_id;
    when 'mother_phone' then
      perform private.set_guardian_phone(p_id, 'mother', p_value);
    when 'father_phone' then
      perform private.set_guardian_phone(p_id, 'father', p_value);
    when 'parent_code' then
      -- 기본값과 같게 적으면 비워 두어 엄마 번호가 바뀔 때 함께 바뀌게 한다.
      update public.student_contacts
      set parent_code = nullif(p_value, right(item.mother_phone, 4)) where student_id = p_id;
    when 'care_pickup' then
      update public.student_contacts set care_pickup = p_value::boolean where student_id = p_id;
    when 'care_school' then
      update public.student_contacts set care_school = p_value where student_id = p_id;
    when 'care_phone' then
      update public.student_contacts set care_phone = p_value where student_id = p_id;
    when 'care_extension' then
      update public.student_contacts set care_extension = p_value where student_id = p_id;
  end case;
end;
$$;

-- 신입 등록. p_details는 목록의 칸 이름과 값이다: {"mother_phone": "010-...", ...}
create function public.register_new_student(
  p_name text,
  p_school_grade int,
  p_enrolled_at date,
  p_regular_class_id uuid,
  p_grammar_class_id uuid,
  p_details jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid := public.register_student(
    p_name, p_school_grade, p_enrolled_at, p_regular_class_id, p_grammar_class_id
  );
begin
  -- 학부모 코드의 기본값은 엄마 번호에서 나오므로 번호를 먼저 넣는다.
  perform public.save_student_cell(new_id, d.key, d.value, case d.key
    when 'care_pickup' then 'false'
    when 'parent_code' then right(p_details ->> 'mother_phone', 4)
  end)
  from (
    select * from jsonb_each_text(p_details) order by key = 'parent_code', key
  ) d
  where d.value is not null;
  return new_id;
end;
$$;

-- 고른 학생을 모두 한 반으로 옮긴다. 옮긴 날은 오늘이고 이력이 남는다. 옮긴 학생 수를 돌려준다.
create function public.move_students(p_ids uuid[], p_class_id uuid)
returns int
language plpgsql
set search_path = ''
as $$
declare
  target_kind text;
  item record;
  moved int := 0;
begin
  select c.kind into target_kind from public.classes c where c.id = p_class_id and c.is_active;
  if target_kind is null then
    raise exception 'class_not_active';
  end if;
  for item in
    select s.id, e.class_id
    from public.students s
    left join public.class_enrollments e
      on e.student_id = s.id and e.class_kind = target_kind and e.end_date is null
    where s.id = any (p_ids)
    order by s.id
  loop
    continue when item.class_id = p_class_id;
    perform public.assign_class(item.id, target_kind, p_class_id, item.class_id, private.today());
    moved := moved + 1;
  end loop;
  return moved;
end;
$$;

-- 고른 학생을 오늘 날짜로 퇴원 처리한다. 되돌릴 때 쓸 이전 상태를 돌려준다.
--   [{"id", "status", "paused_at", "enrollments": [끝낸 배정 id]}]
create function public.withdraw_students(p_ids uuid[])
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  item record;
  undo jsonb := '[]';
begin
  for item in
    select s.id, s.status, s.paused_at, coalesce((
      select jsonb_agg(e.id) from public.class_enrollments e
      where e.student_id = s.id and e.end_date is null
    ), '[]') as enrollments
    from public.students s
    where s.id = any (p_ids) and s.status <> 'withdrawn'
    order by s.id
    for update of s
  loop
    perform public.set_student_status(item.id, 'withdrawn', item.status, private.today());
    undo := undo || to_jsonb(item);
  end loop;
  return undo;
end;
$$;

-- withdraw_students가 돌려준 값으로 퇴원 전 상태와 반을 되살린다. 퇴원 이력도 남지 않는다.
create function public.undo_withdraw(p_undo jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  item record;
begin
  for item in
    select * from jsonb_to_recordset(p_undo)
      x (id uuid, status text, paused_at date, enrollments jsonb)
  loop
    update public.students
    set status = item.status, paused_at = item.paused_at, withdrawn_at = null
    where id = item.id and status = 'withdrawn';
    if not found then
      raise exception 'stale_data';
    end if;
    update public.class_enrollments e set end_date = null
    where e.student_id = item.id and e.end_date is not null
      and item.enrollments ? e.id::text;
  end loop;
end;
$$;

-- 권한 -----------------------------------------------------------------------

revoke execute on function private.set_guardian_phone(uuid, text, text) from public;
grant execute on function private.set_guardian_phone(uuid, text, text) to authenticated;

revoke execute on function
  public.save_student_cell(uuid, text, text, text),
  public.register_new_student(text, int, date, uuid, uuid, jsonb),
  public.move_students(uuid[], uuid),
  public.withdraw_students(uuid[]),
  public.undo_withdraw(jsonb)
from public, anon;
grant execute on function
  public.save_student_cell(uuid, text, text, text),
  public.register_new_student(text, int, date, uuid, uuid, jsonb),
  public.move_students(uuid[], uuid),
  public.withdraw_students(uuid[]),
  public.undo_withdraw(jsonb)
to authenticated;
