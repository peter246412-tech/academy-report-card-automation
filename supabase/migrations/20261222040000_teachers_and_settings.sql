-- 선생님 목록, 담당 변경 이력, 출력 설정, 허용 이메일 관리.

-- 선생님 -------------------------------------------------------------------
-- 로그인 계정과 별개다. 이름만 등록해도 반을 맡을 수 있다.
-- 이메일이 staff_allowlist와 같으면 같은 사람으로 본다(teacher_list의 has_account).

create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  email text unique check (email = lower(btrim(email)) and email <> ''),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

-- 이름만 보고 고르므로 같은 이름이 두 명 있으면 안 된다.
create unique index teachers_active_name_key on public.teachers (name) where is_active;

create trigger teachers_set_updated before insert or update on public.teachers
for each row execute function private.set_updated();

-- 지금까지 담당으로 지정한 직원 계정을 선생님으로 옮긴다. id를 그대로 써서 반의 담당이 유지된다.
insert into public.teachers (id, name, email)
select p.id, p.name, lower(btrim(u.email))
from public.profiles p
join auth.users u on u.id = p.id
where exists (select 1 from public.classes c where c.teacher_id = p.id);

alter table public.classes drop constraint classes_teacher_id_fkey;
alter table public.classes
add constraint classes_teacher_id_fkey foreign key (teacher_id) references public.teachers (id);

create function private.require_active_teacher()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.teachers t where t.id = new.teacher_id and t.is_active for share;
  if not found then
    raise exception 'teacher_not_active';
  end if;
  return new;
end;
$$;

create trigger classes_require_active_teacher_on_insert
before insert on public.classes
for each row when (new.teacher_id is not null)
execute function private.require_active_teacher();
create trigger classes_require_active_teacher_on_update
before update on public.classes
for each row when (new.teacher_id is not null and new.teacher_id is distinct from old.teacher_id)
execute function private.require_active_teacher();

create function private.protect_teacher_with_classes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.classes c where c.teacher_id = new.id and c.is_active) then
    raise exception 'teacher_has_classes';
  end if;
  return new;
end;
$$;

create trigger teachers_protect_with_classes
before update on public.teachers
for each row when (old.is_active and not new.is_active)
execute function private.protect_teacher_with_classes();

-- 담당 변경 이력 -----------------------------------------------------------
-- 트리거만 기록한다. 직원 계정에는 읽기 권한만 준다.

create table public.class_teacher_history (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id),
  from_teacher_id uuid references public.teachers (id),
  to_teacher_id uuid references public.teachers (id),
  changed_at timestamptz not null default now(),
  changed_by uuid references public.profiles (id) on delete set null
);
create index class_teacher_history_class on public.class_teacher_history (class_id);

create function private.record_class_teacher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.class_teacher_history (class_id, from_teacher_id, to_teacher_id, changed_by)
  values (
    new.id,
    case when tg_op = 'UPDATE' then old.teacher_id end,
    new.teacher_id,
    (select auth.uid())
  );
  return null;
end;
$$;

create trigger classes_record_teacher_on_insert
after insert on public.classes
for each row when (new.teacher_id is not null)
execute function private.record_class_teacher();
create trigger classes_record_teacher_on_update
after update on public.classes
for each row when (new.teacher_id is distinct from old.teacher_id)
execute function private.record_class_teacher();

-- 화면에서 읽는 목록 -------------------------------------------------------

create or replace view public.class_list with (security_invoker = true) as
select
  c.id, c.kind, c.name, c.name_key, c.level_id, l.name as level_name, l.sort_order as level_order,
  c.sort_no, c.days, c.time_slot, c.teacher_id, t.name as teacher_name,
  c.default_vocab_book, c.default_wg_book, c.default_rl_book,
  c.is_active, c.closed_at, c.updated_at,
  count(s.id) filter (where s.status = 'enrolled')::int as enrolled_count,
  count(s.id) filter (where s.status = 'paused')::int as paused_count
from public.classes c
left join public.levels l on l.id = c.level_id
left join public.teachers t on t.id = c.teacher_id
left join public.class_enrollments e on e.class_id = c.id and e.end_date is null
left join public.students s on s.id = e.student_id
group by c.id, l.id, t.id;

create view public.teacher_list with (security_invoker = true) as
select
  t.id, t.name, t.email, t.is_active, t.updated_at,
  exists (select 1 from public.staff_allowlist a where a.email = t.email) as has_account
from public.teachers t;

create view public.class_teacher_changes with (security_invoker = true) as
select
  h.id, h.class_id, f.name as from_name, t.name as to_name, h.changed_at, p.name as changed_by_name
from public.class_teacher_history h
left join public.teachers f on f.id = h.from_teacher_id
left join public.teachers t on t.id = h.to_teacher_id
left join public.profiles p on p.id = h.changed_by;

-- 저장 ---------------------------------------------------------------------

create function public.save_teacher(
  p_id uuid,
  p_name text,
  p_email text,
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
    insert into public.teachers (name, email) values (p_name, p_email) returning id into saved;
    return saved;
  end if;

  update public.teachers
  set name = p_name, email = p_email, is_active = p_is_active
  where id = p_id and updated_at = p_expected_updated_at
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

create function public.set_class_teacher(
  p_class_id uuid,
  p_teacher_id uuid,
  p_expected_teacher_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.classes
  set teacher_id = p_teacher_id
  where id = p_class_id and is_active and teacher_id is not distinct from p_expected_teacher_id;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 출력 설정 ----------------------------------------------------------------

insert into public.settings (key, value)
values ('output', '{
  "schoolName": "월드프렙학원", "phone": "", "address": "", "paper": "A4",
  "show": ["attitude", "chart", "average", "textbooks", "comments"],
  "awardTitle": "", "awardBody": ""
}');

-- 로고와 직인. 작은 이미지 두 장뿐이라 따로 저장소를 두지 않고 RLS로 함께 보호한다.
create table public.output_images (
  id text primary key check (id in ('logo', 'seal')),
  data_url text not null
    check (data_url ~ '^data:image/(png|jpeg);base64,' and length(data_url) <= 700000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create trigger output_images_set_updated before insert or update on public.output_images
for each row execute function private.set_updated();

create function public.save_output_settings(p_value jsonb, p_expected_updated_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.settings set value = p_value
  where key = 'output' and updated_at = p_expected_updated_at;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- p_data_url이 null이면 지운다.
create function public.save_output_image(p_id text, p_data_url text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_data_url is null then
    delete from public.output_images where id = p_id;
  else
    insert into public.output_images (id, data_url) values (p_id, p_data_url)
    on conflict (id) do update set data_url = excluded.data_url;
  end if;
end;
$$;

-- 허용 이메일 --------------------------------------------------------------
-- 승인된 직원은 모두 볼 수 있고, 추가·삭제는 원장(admin)만 할 수 있다.

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  );
$$;

-- 원장 계정이 하나도 남지 않으면 앱에서 되돌릴 수 없다.
create function private.keep_one_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- 두 명이 동시에 서로를 지우는 경우까지 막는다.
  perform pg_advisory_xact_lock(hashtext('staff_allowlist_admin'));
  if not exists (
    select 1 from public.staff_allowlist a where a.role = 'admin' and a.email <> old.email
  ) then
    raise exception 'last_admin';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger staff_allowlist_keep_admin_on_delete
before delete on public.staff_allowlist
for each row when (old.role = 'admin') execute function private.keep_one_admin();
create trigger staff_allowlist_keep_admin_on_update
before update on public.staff_allowlist
for each row when (old.role = 'admin' and new.role <> 'admin')
execute function private.keep_one_admin();

create function public.add_staff(p_email text, p_name text, p_role text)
returns void
language sql
set search_path = ''
as $$
  insert into public.staff_allowlist (email, name, role)
  values (p_email, p_name, p_role::public.staff_role);
$$;

create function public.remove_staff(p_email text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.staff_allowlist where email = p_email;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 접근 권한 ----------------------------------------------------------------

alter table public.teachers enable row level security;
alter table public.class_teacher_history enable row level security;
alter table public.output_images enable row level security;

revoke all on public.teachers, public.class_teacher_history, public.output_images,
  public.teacher_list, public.class_teacher_changes
from anon, authenticated;

grant select on public.class_teacher_history, public.teacher_list, public.class_teacher_changes
to authenticated;
grant select, insert, update on public.teachers to authenticated;
grant select, insert, update, delete on public.output_images to authenticated;
grant update on public.settings to authenticated;
grant select, insert, delete on public.staff_allowlist to authenticated;

create policy "Staff read teachers" on public.teachers
for select to authenticated using ((select private.is_staff()));
create policy "Staff add teachers" on public.teachers
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit teachers" on public.teachers
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff read teacher history" on public.class_teacher_history
for select to authenticated using ((select private.is_staff()));

create policy "Staff manage output images" on public.output_images
for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff edit settings" on public.settings
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff read allowlist" on public.staff_allowlist
for select to authenticated using ((select private.is_staff()));
create policy "Admins add staff" on public.staff_allowlist
for insert to authenticated with check ((select private.is_admin()));
create policy "Admins remove staff" on public.staff_allowlist
for delete to authenticated using ((select private.is_admin()));

revoke execute on function
  private.require_active_teacher(), private.protect_teacher_with_classes(),
  private.record_class_teacher(), private.is_admin(), private.keep_one_admin()
from public;
grant execute on function private.is_admin() to authenticated;

revoke execute on function
  public.save_teacher(uuid, text, text, boolean, timestamptz),
  public.set_class_teacher(uuid, uuid, uuid),
  public.save_output_settings(jsonb, timestamptz),
  public.save_output_image(text, text),
  public.add_staff(text, text, text),
  public.remove_staff(text)
from public, anon;
grant execute on function
  public.save_teacher(uuid, text, text, boolean, timestamptz),
  public.set_class_teacher(uuid, uuid, uuid),
  public.save_output_settings(jsonb, timestamptz),
  public.save_output_image(text, text),
  public.add_staff(text, text, text),
  public.remove_staff(text)
to authenticated;
