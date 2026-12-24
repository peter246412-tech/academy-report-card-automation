-- 접근 권한 확인. 가상 계정을 만들어 확인한 뒤 모두 되돌리므로 DB에 아무것도 남지 않는다.
-- 하나라도 어긋나면 오류로 멈춘다.
--   npx supabase@3.7.0 db query --remote --file supabase/checks/access.sql

begin;

do $$
declare
  admin constant uuid := '00000000-0000-4000-8000-000000000001';
  stranger constant uuid := '00000000-0000-4000-8000-000000000002';
  approved constant uuid := '00000000-0000-4000-8000-000000000003';
  desk constant uuid := '00000000-0000-4000-8000-000000000004';
  assistant constant uuid := '00000000-0000-4000-8000-000000000005';
  staff_tables constant text[] := array[
    'terms', 'profiles', 'levels', 'settings', 'classes', 'students', 'class_enrollments',
    'class_list', 'student_list', 'enrollment_history', 'teachers', 'teacher_list',
    'class_teacher_history', 'class_teacher_changes', 'staff_allowlist',
    'exams', 'exam_classes', 'report_cards', 'report_card_subjects', 'exam_average_snapshots',
    'award_results', 'exam_averages', 'report_card_list', 'exam_class_list', 'award_result_list',
    'student_contacts', 'student_guardians',
    'writing_sentences', 'writing_tests', 'writing_test_classes', 'writing_test_students',
    'writing_test_class_list',
    'writing_test_list', 'exam_templates', 'textbooks', 'textbook_pages', 'textbook_list',
    'exam_papers'
  ];
  teacher uuid;
  term uuid;
  class uuid;
  open_term uuid;
  exam uuid;
  regular uuid;
  student uuid;
  card uuid;
  writing uuid;
  book uuid;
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

  insert into public.staff_allowlist (email, name, role)
  values
    ('access-check-admin@example.com', '가상 원장', 'admin'),
    ('access-check-approved@example.com', '가상 선생님', 'teacher'),
    ('access-check-desk@example.com', '가상 데스크', 'desk'),
    ('access-check-assistant@example.com', '가상 조교', 'assistant');
  insert into auth.users (id, email)
  values
    (admin, 'access-check-admin@example.com'),
    (approved, 'access-check-approved@example.com'),
    (desk, 'access-check-desk@example.com'),
    (assistant, 'access-check-assistant@example.com'),
    (stranger, 'access-check-stranger@example.com');
  insert into public.terms (year, quarter, start_date, end_date, status)
  values (2099, 1, '2099-04-01', '2099-06-30', 'locked')
  returning id into term;
  insert into public.terms (year, quarter, start_date, end_date)
  values (2099, 2, '2099-10-01', '2099-12-31')
  returning id into open_term;

  -- 원장과 데스크실장: 반을 만들고 담당을 정한다. 출력 설정은 원장만 바꾼다.
  perform set_config('request.jwt.claims', json_build_object('sub', admin)::text, true);
  set local role authenticated;
  if not exists (select 1 from public.staff_requests where id = stranger) then
    raise exception '승인 대기 목록에 새 계정이 없습니다';
  end if;
  select id into teacher from public.teacher_list
  where email = 'access-check-assistant@example.com' and role = 'assistant';
  if teacher is null then
    raise exception '조교가 담당 목록에 없습니다';
  end if;
  perform public.save_output_settings(s.value, s.updated_at)
  from public.settings s where s.key = 'output';

  perform set_config('request.jwt.claims', json_build_object('sub', desk)::text, true);
  begin
    perform public.save_output_settings(s.value, s.updated_at)
    from public.settings s where s.key = 'output';
    raise exception '데스크실장이 출력 설정을 바꿀 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'stale_data' then raise; end if;
  end;
  select public.save_class(
    null, 'grammar', 'access-check', null, null, null, teacher, null, null, null,
    20, 4, 'basic', 'ko', null
  ) into class;
  select public.save_class(
    null, 'regular', 'access-check-regular', (select id from public.levels limit 1),
    null, null, teacher, null, null, null, 20, 4, 'basic', 'ko', null
  ) into regular;

  -- 데스크실장: 학생과 연락처는 고치고 점수는 고치지 못한다.
  select public.register_student('가상 학생', null, '2026-01-01', regular, class) into student;
  perform public.save_student_cell(student, 'mother_phone', '010-0000-0000', null);
  perform public.undo_withdraw(public.withdraw_students(array[student]));
  begin
    perform public.save_exam(null, open_term, 'midterm', '가상', '', '2099-04-01', null);
    raise exception '데스크실장이 시험을 만들 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  begin
    perform public.save_writing_sentence(null, '99-99', '가상', 'Fake.', false, null);
    raise exception '데스크실장이 문장 은행을 고칠 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  begin
    perform public.save_textbook(null, 'reading', 'access-check', null);
    raise exception '데스크실장이 교재를 등록할 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  begin
    insert into public.exam_papers (textbook_id, range_kind, file_path, file_name)
    values (gen_random_uuid(), 'all', 'access-check.pdf', 'access-check.pdf');
    raise exception '데스크실장이 시험지를 올릴 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('textbooks', 'access-check.pdf');
    raise exception '데스크실장이 교재 원본을 올릴 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;

  -- 선생님: 성적은 고치고 학생, 반, 허용 이메일, 분기는 고치지 못한다.
  perform set_config('request.jwt.claims', json_build_object('sub', approved)::text, true);
  begin
    perform public.register_student('가상 학생', null, '2026-01-01', null, null);
    raise exception '선생님 계정이 학생을 등록할 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  begin
    perform public.save_student_cell(student, 'phone', '010-0000-0000', null);
    raise exception '선생님 계정이 학생 연락처를 고칠 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'stale_data' then raise; end if;
  end;
  begin
    perform public.withdraw_students(array[student]);
    if exists (select 1 from public.student_list where id = student and status = 'withdrawn') then
      raise exception '선생님 계정이 학생을 퇴원시킬 수 있습니다';
    end if;
  end;
  begin
    perform public.add_staff('access-check-new@example.com', '가상 직원', 'admin');
    raise exception '선생님 계정이 허용 이메일을 추가할 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  begin
    perform public.set_staff_role('access-check-approved@example.com', 'admin', 'teacher');
    raise exception '선생님 계정이 자기 역할을 바꿀 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'admin_only' then raise; end if;
  end;
  begin
    perform public.unlock_term(term, '확인');
    raise exception '선생님 계정이 분기 잠금을 풀 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'admin_only' then raise; end if;
  end;
  select public.save_exam(null, open_term, 'midterm', '가상', '', '2099-04-01', null) into exam;
  -- 성적표를 만들면 재원생이 저절로 들어간다.
  select r.id into card from public.report_cards r where r.exam_id = exam and r.student_id = student;
  if card is null then
    raise exception '성적표에 재원생이 들어가지 않았습니다';
  end if;
  begin
    perform public.delete_student(student);
    raise exception '선생님 계정이 학생을 지울 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'role_not_allowed' then raise; end if;
  end;

  -- 조교: 선생님과 같다. 점수, 코멘트, 시상은 되고 학생과 반은 고치지 못한다.
  perform set_config('request.jwt.claims', json_build_object('sub', assistant)::text, true);
  perform public.save_report_cells(jsonb_build_array(
    jsonb_build_object('card_id', card, 'field', 'score.writing', 'value', '0'),
    jsonb_build_object('card_id', card, 'field', 'comment.writing', 'value', '가상')
  ));
  begin
    perform public.register_student('가상 학생', null, '2026-01-01', null, null);
    raise exception '조교가 학생을 등록할 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  begin
    perform public.set_class_teacher(regular, null, teacher);
    raise exception '조교가 담당을 바꿀 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'stale_data' then raise; end if;
  end;
  perform public.confirm_award(
    exam, regular, 'total', 1, public.award_preview(exam, regular, 'total') -> 'ranking'
  );
  perform public.save_writing_sentence(null, '99-99', '가상', 'Fake.', false, null);
  select public.save_writing_test(null, open_term, '가상 시험지', jsonb_build_array(
    jsonb_build_object('class_id', regular, 'class_name', '가상', 'students', jsonb_build_array(
      jsonb_build_object('student_id', student, 'student_name', '가상', 'units', '["99-99"]'::jsonb)
    ))
  )) into writing;
  select public.save_textbook(null, 'reading', 'access-check', null) into book;
  perform public.save_textbook_body(
    book, '[{"unit_no": 1, "unit_title": null, "text": "Fake."}]', false, null, null
  );
  perform public.save_exam_paper(
    null, book, 'unit', 1, 2, null, 'first', false, 'access-check.pdf', 'access-check.pdf', null
  );
  insert into storage.objects (bucket_id, name) values ('textbooks', 'access-check.pdf');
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
  begin
    perform public.delete_writing_test(writing);
    raise exception '잠긴 분기의 시험지를 지울 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'term_locked' then raise; end if;
  end;
  begin
    perform public.delete_exam(exam);
    raise exception '잠긴 분기의 성적표를 지울 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'term_locked' then raise; end if;
  end;
  foreach tbl in array staff_tables loop
    execute format('select count(*) from public.%I', tbl) into visible;
    if visible = 0 then raise exception '승인 계정에 % 표가 보이지 않습니다', tbl; end if;
  end loop;
  if not exists (select 1 from storage.objects where bucket_id = 'textbooks') then
    raise exception '승인 계정에 교재 원본이 보이지 않습니다';
  end if;
  reset role;

  -- 미승인 계정
  perform set_config('request.jwt.claims', json_build_object('sub', stranger)::text, true);
  set local role authenticated;
  foreach tbl in array staff_tables loop
    execute format('select count(*) from public.%I', tbl) into visible;
    if visible > 0 then raise exception '미승인 계정에 % 표가 보입니다', tbl; end if;
  end loop;
  if exists (select 1 from storage.objects where bucket_id = 'textbooks') then
    raise exception '미승인 계정에 교재 원본이 보입니다';
  end if;
  begin
    perform public.approve_staff(stranger, '가상', 'admin');
    raise exception '미승인 계정이 자신을 승인할 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'admin_only' then raise; end if;
  end;
  begin
    perform public.register_student('가상 학생', null, '2026-01-01', null, null);
    raise exception '미승인 계정이 학생을 등록할 수 있습니다';
  exception
    when insufficient_privilege then null;
  end;
  reset role;

  -- 로그아웃 상태
  perform set_config('request.jwt.claims', '', true);
  foreach tbl in array staff_tables || array['output_images', 'staff_requests'] loop
    begin
      set local role anon;
      execute format('select count(*) from public.%I', tbl) into visible;
      raise exception '로그아웃 상태에서 % 표를 읽을 수 있습니다', tbl;
    exception
      when insufficient_privilege then null;
    end;
  end loop;
  reset role;

  -- 원본 파일은 공개 주소로 열리지 않고, 로그아웃 상태에서는 보이지 않는다.
  if exists (select 1 from storage.buckets where id = 'textbooks' and public) then
    raise exception '교재 보관함이 공개되어 있습니다';
  end if;
  begin
    set local role anon;
    select count(*) from storage.objects where bucket_id = 'textbooks' into visible;
    if visible > 0 then raise exception '로그아웃 상태에서 교재 원본이 보입니다'; end if;
  exception
    when insufficient_privilege then null;
  end;
  reset role;

  -- 잠긴 분기
  begin
    update public.terms set end_date = '2099-06-29' where id = term;
    raise exception '잠긴 분기를 고칠 수 있습니다';
  exception
    when raise_exception then
      if sqlerrm <> 'term_locked' then raise; end if;
  end;
end;
$$;

rollback;

select '접근 권한 확인 통과' as result;
