-- 분기 열기·잠금(원장만)과 요일·시간 선택지 저장.

-- 잠금 해제 기록.
alter table public.terms
add column unlock_reason text,
add column unlocked_at timestamptz,
add column unlocked_by uuid references public.profiles (id) on delete set null;

-- terms 표는 직원에게 읽기 권한만 있다. 아래 함수로만 바꾸며, 함수 안에서 원장인지 확인한다.
create function private.require_admin()
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'admin_only';
  end if;
end;
$$;

-- 새 분기를 만들고 열려 있던 분기를 모두 잠근다.
create function public.open_term(p_year int, p_quarter int, p_start_date date, p_end_date date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved uuid;
begin
  perform private.require_admin();
  -- 두 사람이 동시에 분기를 열어도 하나씩 처리한다.
  perform pg_advisory_xact_lock(hashtext('open_term'));
  if exists (
    select 1 from public.terms t where (t.year, t.quarter) >= (p_year, p_quarter)
  ) then
    raise exception 'term_not_newest';
  end if;
  update public.terms set status = 'locked' where status = 'open';
  insert into public.terms (year, quarter, start_date, end_date)
  values (p_year, p_quarter, p_start_date, p_end_date)
  returning id into saved;
  return saved;
end;
$$;

create function public.lock_term(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.terms set status = 'locked' where id = p_id and status = 'open';
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

create function public.unlock_term(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'unlock_reason_required';
  end if;
  update public.terms
  set status = 'open', unlock_reason = btrim(p_reason), unlocked_at = now(),
    unlocked_by = (select auth.uid())
  where id = p_id and status = 'locked';
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 요일과 시간 선택지. 이미 만든 반의 요일과 시간은 바뀌지 않는다.
create function public.save_class_options(
  p_days jsonb,
  p_time_slots jsonb,
  p_expected_days jsonb,
  p_expected_time_slots jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.settings set value = p_days
  where key = 'class_days' and value = p_expected_days;
  if not found then
    raise exception 'stale_data';
  end if;
  update public.settings set value = p_time_slots
  where key = 'class_time_slots' and value = p_expected_time_slots;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

revoke execute on function private.require_admin() from public;
revoke execute on function
  public.open_term(int, int, date, date),
  public.lock_term(uuid),
  public.unlock_term(uuid, text),
  public.save_class_options(jsonb, jsonb, jsonb, jsonb)
from public, anon;
grant execute on function
  public.open_term(int, int, date, date),
  public.lock_term(uuid),
  public.unlock_term(uuid, text),
  public.save_class_options(jsonb, jsonb, jsonb, jsonb)
to authenticated;
