-- 성적표는 학생관리 정보를 그대로 쓴다.
--   작성 중인 성적표: 학년, 정규반, 문법반, 반 이름이 바뀌면 점수를 넣은 뒤에도 바로 따라간다.
--   잠근 분기: 이름만 지금 이름이고, 학년과 반은 시험 당시 그대로다.
-- 작성 중이란 열려 있는 가장 새 분기다. 고치려고 잠금을 푼 지난 분기는 학생관리를 따라가지 않는다.

create function private.follows_students(p_exam_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.exams e
    join public.terms t on t.id = e.term_id
    where e.id = p_exam_id and t.status = 'open'
      and not exists (
        select 1 from public.terms n where (n.year, n.quarter) > (t.year, t.quarter)
      )
  );
$$;

-- 학생관리에 맞춘다. 데스크실장이 학생을 고쳐도 돌아야 하므로 definer다.
--   p_exam_id: 이 성적표만. null이면 작성 중인 성적표 전부
--   p_student_id: 이 학생만. null이면 빠진 학생을 넣기만 하고, 있는 성적표는 건드리지 않는다.
create or replace function private.sync_report_cards(p_exam_id uuid, p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
  is_blank boolean;
begin
  -- 성적표를 만드는 순간에 학생을 추가해도 한쪽이 다른 쪽을 놓치지 않게 한 번에 하나씩 한다.
  perform pg_advisory_xact_lock(hashtext('sync_report_cards'));

  for item in
    select
      e.id as exam_id, s.id as student_id, s.school_grade, s.status,
      -- 재원생이 다니는 정규반. 넣지 않을 학생이면 null이다.
      case when s.status = 'enrolled' and not coalesce(ec.is_removed, false) then c.id end
        as class_id,
      c.name as class_name, c.default_vocab_book, c.default_wg_book, c.default_rl_book,
      g.id as grammar_id, g.name as grammar_name,
      r.id as card_id, r.class_id as card_class_id
    from public.exams e
    join public.terms t on t.id = e.term_id and t.status = 'open'
    join public.students s on p_student_id is null or s.id = p_student_id
    left join public.class_enrollments en
      on en.student_id = s.id and en.class_kind = 'regular' and en.end_date is null
    left join public.classes c on c.id = en.class_id
    left join public.exam_classes ec on ec.exam_id = e.id and ec.class_id = c.id
    left join public.class_enrollments gn
      on gn.student_id = s.id and gn.class_kind = 'grammar' and gn.end_date is null
    left join public.classes g on g.id = gn.class_id
    left join public.report_cards r on r.exam_id = e.id and r.student_id = s.id
    where e.id = p_exam_id or (p_exam_id is null and private.follows_students(e.id))
    order by e.id, s.id
  loop
    if item.class_id is not null and item.card_class_id is distinct from item.class_id
      and (item.card_id is null or p_student_id is not null)
    then
      insert into public.exam_classes (exam_id, class_id, class_name_snapshot)
      values (item.exam_id, item.class_id, item.class_name)
      on conflict (exam_id, class_id) do nothing;
    end if;

    if item.card_id is null then
      continue when item.class_id is null;
      insert into public.report_cards (
        exam_id, student_id, class_id, class_name_snapshot, school_grade_snapshot,
        grammar_class_id, grammar_class_name_snapshot, vocab_book, wg_book, rl_book
      )
      values (
        item.exam_id, item.student_id, item.class_id, item.class_name, item.school_grade,
        item.grammar_id, item.grammar_name,
        item.default_vocab_book, item.default_wg_book, item.default_rl_book
      )
      on conflict (exam_id, student_id) do nothing;
      continue;
    end if;

    continue when p_student_id is null;
    is_blank := private.is_blank_card(item.card_id);
    if item.class_id is null then
      if is_blank then
        delete from public.report_card_subjects where report_card_id = item.card_id;
        delete from public.report_cards where id = item.card_id;
        continue;
      end if;
      -- 퇴원한 학생의 점수는 시험 당시 반의 평균에 남는다.
      continue when item.status = 'withdrawn';
    end if;

    -- 점수와 코멘트, 직접 고친 교재는 지킨다. 다닐 정규반이 없으면 마지막 반에 둔다.
    update public.report_cards
    set class_id = coalesce(item.class_id, class_id),
      class_name_snapshot = case
        when item.class_id is null then class_name_snapshot else item.class_name end,
      school_grade_snapshot = item.school_grade,
      grammar_class_id = item.grammar_id,
      grammar_class_name_snapshot = item.grammar_name,
      vocab_book = case
        when is_blank and class_id <> item.class_id then item.default_vocab_book
        else vocab_book end,
      wg_book = case
        when is_blank and class_id <> item.class_id then item.default_wg_book else wg_book end,
      rl_book = case
        when is_blank and class_id <> item.class_id then item.default_rl_book else rl_book end
    where id = item.card_id and (
      class_id <> coalesce(item.class_id, class_id)
      or school_grade_snapshot is distinct from item.school_grade
      or grammar_class_id is distinct from item.grammar_id
    );
  end loop;
end;
$$;

create or replace function private.sync_changed_enrollment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_report_cards(null, new.student_id);
  return null;
end;
$$;

-- 반 이름을 바꾸면 작성 중인 성적표에도 바로 나온다. 그 밖의 화면은 늘 classes.name을 읽는다.
create function private.sync_renamed_class()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.exam_classes set class_name_snapshot = new.name
  where class_id = new.id and private.follows_students(exam_id);
  update public.report_cards set class_name_snapshot = new.name
  where class_id = new.id and private.follows_students(exam_id);
  update public.report_cards set grammar_class_name_snapshot = new.name
  where grammar_class_id = new.id and private.follows_students(exam_id);
  return null;
end;
$$;
create trigger classes_sync_report_cards after update on public.classes
for each row when (old.name is distinct from new.name)
execute function private.sync_renamed_class();

-- 화면에서 읽는 목록 ------------------------------------------------------------

-- 반 이름은 그 성적표에 적힌 이름이다. 잠근 분기는 시험 당시 이름이 나온다.
create or replace view public.exam_averages with (security_invoker = true) as
select
  concat_ws(':', a.exam_id, a.subject, a.class_id) as id,
  a.exam_id, a.subject, a.class_id,
  coalesce(
    case
      when a.subject = 'grammar' then (
        select r.grammar_class_name_snapshot from public.report_cards r
        where r.exam_id = a.exam_id and r.grammar_class_id = a.class_id limit 1
      )
      else (
        select ec.class_name_snapshot from public.exam_classes ec
        where ec.exam_id = a.exam_id and ec.class_id = a.class_id
      )
    end,
    c.name
  ) as class_name,
  a.average, a.score_count
from (
  select l.exam_id, l.subject, l.class_id, l.average, l.score_count
  from private.live_averages l
  join public.exams e on e.id = l.exam_id
  join public.terms t on t.id = e.term_id
  where t.status = 'open'
  union all
  select s.exam_id, s.subject, s.class_id, s.average, s.score_count
  from public.exam_average_snapshots s
) a
join public.classes c on c.id = a.class_id;

-- 작성 중인 성적표에서 퇴원한 학생은 학생 수에 넣지 않는다. 잠근 분기는 시험 당시 그대로 센다.
create or replace view public.exam_class_list with (security_invoker = true) as
select
  ec.id, ec.exam_id, ec.class_id, ec.class_name_snapshot, ec.is_removed, ec.updated_at,
  e.output_month,
  count(c.id)::int as card_count,
  count(c.id) filter (
    where c.is_target and (st.status <> 'withdrawn' or not private.follows_students(e.id))
  )::int as student_count,
  count(c.id) filter (
    where c.is_target and (st.status <> 'withdrawn' or not private.follows_students(e.id))
    and exists (
      select 1 from public.report_card_subjects s
      where s.report_card_id = c.id and (s.score is not null or s.absent)
    )
  )::int as entered_count,
  (
    select count(*) from public.award_results a
    where a.exam_id = ec.exam_id and a.class_id = ec.class_id
  )::int as award_count
from public.exam_classes ec
join public.exams e on e.id = ec.exam_id
left join public.report_cards c on c.exam_id = ec.exam_id and c.class_id = ec.class_id
left join public.students st on st.id = c.student_id
group by ec.id, e.id;

-- is_listed: 작성 중인 성적표에서 퇴원한 학생은 화면과 인쇄에서 빠지고 점수만 평균에 남는다.
create or replace view public.report_card_list with (security_invoker = true) as
select
  c.id, c.exam_id, c.student_id, st.name as student_name, st.status as student_status,
  c.class_id, c.class_name_snapshot, c.school_grade_snapshot,
  c.grammar_class_id, c.grammar_class_name_snapshot,
  c.vocab_book, c.wg_book, c.rl_book,
  c.rating_vocabulary, c.rating_homework, c.rating_participation,
  c.is_target, c.updated_at, p.name as updated_by_name,
  coalesce(s.scores, '{}') as scores,
  coalesce(s.comments, '{}') as comments,
  coalesce(s.originals, '{}') as originals,
  c.award_choice,
  st.status <> 'withdrawn' or not private.follows_students(c.exam_id) as is_listed
from public.report_cards c
join public.students st on st.id = c.student_id
left join public.profiles p on p.id = c.updated_by
left join lateral (
  select
    jsonb_object_agg(s.subject, case when s.absent then 'X' else trim_scale(s.score)::text end)
      as scores,
    jsonb_object_agg(s.subject, s.comment) as comments,
    jsonb_object_agg(s.subject, s.comment_original) as originals
  from public.report_card_subjects s
  where s.report_card_id = c.id
) s on true;

-- 시험지의 반 이름. 시스템에 있는 반이면 지금 이름이다.
create view public.writing_test_class_list with (security_invoker = true) as
select
  w.id, w.test_id, w.sort_no, w.class_id, coalesce(c.name, w.class_name) as class_name,
  w.reading_range
from public.writing_test_classes w
left join public.classes c on c.id = w.class_id;

-- 지금까지 만든 성적표도 한 번 맞춘다. 아래 트리거가 막지 않게 먼저 한다.
update public.exam_classes ec set class_name_snapshot = c.name
from public.classes c
where c.id = ec.class_id and ec.class_name_snapshot <> c.name
  and private.follows_students(ec.exam_id);
update public.report_cards r set class_name_snapshot = c.name
from public.classes c
where c.id = r.class_id and r.class_name_snapshot <> c.name
  and private.follows_students(r.exam_id);
select private.sync_report_cards(null, s.id) from public.students s;

-- 학년과 문법반은 학생관리에서만 고친다 ----------------------------------------------

-- 성적 파일이나 칸 저장이 작성 중인 성적표의 학년과 문법반을 바꾸려 하면 학생관리 값을 지킨다.
-- 학생관리를 따라가는 수정은 다른 트리거 안에서 일어나므로 깊이로 구분한다.
create function private.keep_student_info()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.follows_students(new.exam_id) then
    new.school_grade_snapshot := old.school_grade_snapshot;
    -- 문법반을 지울 때 비우는 것은 그대로 둔다.
    if new.grammar_class_id is not null then
      new.grammar_class_id := old.grammar_class_id;
      new.grammar_class_name_snapshot := old.grammar_class_name_snapshot;
    end if;
  end if;
  return new;
end;
$$;
create trigger report_cards_keep_student_info before update on public.report_cards
for each row when (
  pg_trigger_depth() = 0 and (
    old.school_grade_snapshot is distinct from new.school_grade_snapshot
    or old.grammar_class_id is distinct from new.grammar_class_id
  )
)
execute function private.keep_student_info();

-- 권한 -----------------------------------------------------------------------

revoke all on public.writing_test_class_list from anon, authenticated;
grant select on public.writing_test_class_list to authenticated;

revoke execute on function
  private.follows_students(uuid),
  private.sync_renamed_class(),
  private.keep_student_info()
from public;
grant execute on function private.follows_students(uuid) to authenticated;
