-- 접근 권한 확인. 가상 계정을 만들어 확인한 뒤 모두 되돌리므로 DB에 아무것도 남지 않는다.
-- 하나라도 어긋나면 오류로 멈춘다.
--   npx supabase@3.7.0 db query --remote --file supabase/checks/access.sql

begin;

do $$
declare
  approved constant uuid := '00000000-0000-4000-8000-000000000001';
  stranger constant uuid := '00000000-0000-4000-8000-000000000002';
  staff_tables constant text[] := array[
    'terms', 'profiles', 'levels', 'settings', 'classes', 'students', 'class_enrollments',
    'class_list', 'student_list', 'enrollment_history', 'teachers', 'teacher_list',
    'class_teacher_history', 'class_teacher_changes', 'staff_allowlist',
    'exams', 'exam_classes', 'report_cards', 'report_card_subjects', 'exam_average_snapshots',
    'award_results', 'exam_averages', 'report_card_list', 'exam_class_list', 'award_result_list'
  ];
  teacher uuid;
  term uuid;
  class uuid;
  open_term uuid;
  exam uuid;
  regular uuid;
  student uuid;
  card uuid;
  visible int;
  tbl text;
begin
  if exists (
    select 1 from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity
  ) then
    raise exception 'RLS가 꺼진 표가 있습니다';
  end if;

  if exists (
    select 1 from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'm', 'p')
      and has_table_privilege('anon', oid, 'select, insert, update, delete')
  ) then
    raise exception 'anon에 권한이 있는 표가 있습니다';
  end if;

  if exists (
    select 1 from pg_class
    where relnamespace = 'public'::regnamespace
      and case when relkind = 'S'
        then has_sequence_privilege('anon', oid, 'usage, select, update')
        else false
      end
  ) then
    raise exception 'anon에 권한이 있는 시퀀스가 있습니다';
  end if;

  if exists (
    select 1 from pg_proc
    where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and has_function_privilege('anon', oid, 'execute')
  ) then
    raise exception 'anon이 실행할 수 있는 함수가 있습니다';
  end if;

  insert into public.staff_allowlist (email, name)
  values ('access-check-approved@example.com', '가상 직원');
  insert into auth.users (id, email)
  values
    (approved, 'access-check-approved@example.com'),
    (stranger, 'access-check-stranger@example.com');
  insert into public.terms (year, quarter, start_date, end_date, status)
  values (2099, 1, '2099-01-01', '2099-03-31', 'locked')
  returning id into term;
  insert into public.terms (year, quarter, start_date, end_date)
  values (2099, 2, '2099-04-01', '2099-06-30')
  returning id into open_term;

  -- 승인 계정
  perform set_config('request.jwt.claims', json_build_object('sub', approved)::text, true);
  set local role authenticated;
  select public.save_teacher(null, 'access-check', null, true, null) into teacher;
  select public.save_class(
    null, 'grammar', 'access-check', null, null, null, teacher, null, null, null, null
  ) into class;
  -- 허용 이메일은 원장만 바꿀 수 있다. approved는 선생님 계정이다.
  begin
    perform public.add_staff('access-check-new@example.com', '가상 직원', 'admin');
    raise exception '선생님 계정이 허용 이메일을 추가할 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  begin
    perform public.unlock_term(term, '확인');
    raise exception '선생님 계정이 분기 잠금을 풀 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'admin_only' then raise; end if;
  end;
  select public.save_class(
    null, 'regular', 'access-check-regular', (select id from public.levels limit 1),
    null, null, teacher, null, null, null, null
  ) into regular;
  select public.register_student('가상 학생', null, '2026-01-01', regular, class) into student;
  select public.save_exam(null, open_term, 'midterm', '가상', '', '2099-04-01', null) into exam;
  perform public.start_exam_class(exam, regular, array['writing']);
  select id into card from public.report_cards where exam_id = exam;
  perform public.save_report_cells(jsonb_build_array(jsonb_build_object(
    'card_id', card, 'field', 'score.writing', 'value', '0'
  )));
  perform public.confirm_award(
    exam, regular, 'total', 1, public.award_preview(exam, regular, 'total') -> 'ranking'
  );
  -- 분기를 잠가야 고정한 평균이 생긴다.
  reset role;
  update public.terms set status = 'locked' where id = open_term;
  set local role authenticated;
  begin
    perform public.save_report_cells(jsonb_build_array(jsonb_build_object(
      'card_id', card, 'field', 'score.writing', 'value', '1', 'expected', '0'
    )));
    raise exception '잠긴 분기의 점수를 고칠 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'term_locked' then raise; end if;
  end;
  foreach tbl in array staff_tables loop
    execute format('select count(*) from public.%I', tbl) into visible;
    if visible = 0 then raise exception '승인 계정에 % 표가 보이지 않습니다', tbl; end if;
  end loop;
  reset role;

  -- 미승인 계정
  perform set_config('request.jwt.claims', json_build_object('sub', stranger)::text, true);
  set local role authenticated;
  foreach tbl in array staff_tables loop
    execute format('select count(*) from public.%I', tbl) into visible;
    if visible > 0 then raise exception '미승인 계정에 % 표가 보입니다', tbl; end if;
  end loop;
  begin
    perform public.register_student('가상 학생', null, '2026-01-01', null, null);
    raise exception '미승인 계정이 학생을 등록할 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  reset role;

  -- 로그아웃 상태
  perform set_config('request.jwt.claims', '', true);
  foreach tbl in array staff_tables || array['output_images'] loop
    begin
      set local role anon;
      execute format('select count(*) from public.%I', tbl) into visible;
      raise exception '로그아웃 상태에서 % 표를 읽을 수 있습니다', tbl;
    exception
      when insufficient_privilege then null;
    end;
  end loop;
  reset role;

  -- 잠긴 분기
  begin
    update public.terms set end_date = '2099-03-30' where id = term;
    raise exception '잠긴 분기를 고칠 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'term_locked' then raise; end if;
  end;
end;
$$;

rollback;

select '접근 권한 확인 통과' as result;
