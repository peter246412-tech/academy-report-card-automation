-- 잠긴 분기 보호와 직원 정보 접근 제한.

-- 승인이 취소된 계정은 자기 정보도 볼 수 없다. 승인된 직원만 읽는다.
drop policy "Staff read profiles, everyone reads their own" on public.profiles;

create policy "Staff read profiles"
on public.profiles for select
to authenticated
using ((select private.is_staff()));

-- 잠긴 분기는 지우거나 고칠 수 없다. 잠금 해제(status를 open으로 바꾸기)만 할 수 있다.
create function private.protect_locked_term()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'locked' then
    if tg_op = 'DELETE' then
      raise exception 'term_locked' using errcode = 'P0001', hint = '잠긴 분기는 지울 수 없습니다.';
    end if;

    if new.status = 'locked'
      or (new.id, new.year, new.quarter, new.start_date, new.end_date)
        is distinct from (old.id, old.year, old.quarter, old.start_date, old.end_date)
    then
      raise exception 'term_locked' using errcode = 'P0001', hint = '잠긴 분기는 고칠 수 없습니다.';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger terms_protect_locked
before update or delete on public.terms
for each row execute function private.protect_locked_term();

-- term_id가 있는 분기 데이터 표에 붙이는 공용 트리거.
--   create trigger <표>_reject_locked_term
--   before insert or update or delete on public.<표>
--   for each row execute function private.reject_locked_term();
-- 분기 행을 잠근 채 확인하므로, 저장하는 도중에 분기가 잠겨도 뒤늦게 저장되지 않는다.
create function private.reject_locked_term()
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
    affected := array[new.term_id];
  elsif tg_op = 'DELETE' then
    affected := array[old.term_id];
  else
    affected := array[old.term_id, new.term_id];
  end if;

  for term_status in
    select t.status from public.terms t where t.id = any (affected) order by t.id for share
  loop
    if term_status = 'locked' then
      raise exception 'term_locked' using errcode = 'P0001', hint = '잠긴 분기의 자료는 고칠 수 없습니다.';
    end if;
  end loop;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke execute on function private.protect_locked_term() from public;
revoke execute on function private.reject_locked_term() from public;
