-- 성적표 자동 구성, 평가 과목 없애기, 응시 안 함, 시상 제외·포함, 삭제.
--   성적표를 만들면 재원생이 반별로 저절로 들어가고, 뒤에 추가된 학생도 저절로 들어간다.
--   아직 아무것도 입력하지 않은 성적표는 학생관리를 따라가고, 입력한 성적표는 그때의 반을 지킨다.
--   과목 네 칸은 늘 있고 빈칸은 평균, 시상, 성적표에서 빠진다.

drop view public.exam_class_list, public.exam_averages;
drop view private.live_averages, private.assessed_scores;
drop function public.start_exam_class(uuid, uuid, text[]);
drop function public.save_exam_subjects(uuid, uuid, text[], text[]);
drop function public.remove_report_card(uuid);
drop function public.import_report_cards(uuid, jsonb, jsonb, jsonb, date, boolean);

alter table public.exam_classes
drop column subjects,
-- 이 반의 성적표를 통째로 지웠다. 되돌리기 전에는 학생을 자동으로 넣지 않는다.
add column is_removed boolean not null default false;

-- 다른 학생과 본 과목이 달라 비교할 수 없을 때 선생님이 고른 답.
alter table public.report_cards
add column award_choice text check (award_choice in ('include', 'exclude'));

-- 권한 확인 -------------------------------------------------------------------

create function private.require_role(variadic p_roles text[])
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.has_role(variadic p_roles) then
    raise exception 'role_not_allowed';
  end if;
end;
$$;

-- 평균 -----------------------------------------------------------------------

-- Grammar는 시험 당시 문법반, 나머지는 정규반 기준. 0점은 넣고 결시와 빈칸은 뺀다.
create view private.live_averages with (security_invoker = true) as
select
  b.exam_id, b.subject, b.class_id,
  round(avg(b.score), 1)::numeric(4, 1) as average, count(*)::int as score_count
from (
  select
    c.exam_id, s.subject, s.score,
    case when s.subject = 'grammar' then c.grammar_class_id else c.class_id end as class_id
  from public.report_card_subjects s
  join public.report_cards c on c.id = s.report_card_id
  where c.is_target and s.score is not null
) b
where b.class_id is not null
group by b.exam_id, b.subject, b.class_id;

create view public.exam_averages with (security_invoker = true) as
select
  concat_ws(':', a.exam_id, a.subject, a.class_id) as id,
  a.exam_id, a.subject, a.class_id, c.name as class_name, a.average, a.score_count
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

-- card_count는 '응시 안 함'까지 센 수, entered_count는 점수나 결시를 하나라도 넣은 학생 수.
create view public.exam_class_list with (security_invoker = true) as
select
  ec.id, ec.exam_id, ec.class_id, ec.class_name_snapshot, ec.is_removed, ec.updated_at,
  e.output_month,
  count(c.id)::int as card_count,
  count(c.id) filter (where c.is_target)::int as student_count,
  count(c.id) filter (where c.is_target and exists (
    select 1 from public.report_card_subjects s
    where s.report_card_id = c.id and (s.score is not null or s.absent)
  ))::int as entered_count,
  (
    select count(*) from public.award_results a
    where a.exam_id = ec.exam_id and a.class_id = ec.class_id
  )::int as award_count
from public.exam_classes ec
join public.exams e on e.id = ec.exam_id
left join public.report_cards c on c.exam_id = ec.exam_id and c.class_id = ec.class_id
group by ec.id, e.id;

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
  c.award_choice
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

-- 자동 구성 -------------------------------------------------------------------

-- 점수, 결시, 코멘트, 평가를 하나도 넣지 않은 성적표. src/lib/report-cards.ts의 isBlankCard와 같다.
create function private.is_blank_card(p_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.report_cards c
    where c.id = p_id and c.is_target
      and coalesce(c.rating_vocabulary, c.rating_homework, c.rating_participation) is null
      and not exists (
        select 1 from public.report_card_subjects s
        where s.report_card_id = c.id
          and (s.score is not null or s.absent or s.comment is not null)
      )
  );
$$;

-- 열린 분기의 성적표를 지금 학생관리에 맞춘다. 데스크실장이 학생을 고쳐도 돌아야 하므로 definer다.
--   p_exam_id: 이 성적표만. null이면 열린 분기 전부
--   p_student_id: 이 학생만. null이면 빠진 학생을 넣기만 하고, 있는 성적표는 건드리지 않는다.
create function private.sync_report_cards(p_exam_id uuid, p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
begin
  -- 성적표를 만드는 순간에 학생을 추가해도 한쪽이 다른 쪽을 놓치지 않게 한 번에 하나씩 한다.
  perform pg_advisory_xact_lock(hashtext('sync_report_cards'));

  for item in
    select
      e.id as exam_id, s.id as student_id, s.school_grade,
      -- 재원생이 다니는 정규반. 넣지 않을 학생이면 null이다.
      case when s.status = 'enrolled' and not coalesce(ec.is_removed, false) then c.id end
        as class_id,
      coalesce(ec.class_name_snapshot, c.name) as class_name,
      c.default_vocab_book, c.default_wg_book, c.default_rl_book,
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
    where p_exam_id is null or e.id = p_exam_id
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
    elsif p_student_id is null or not private.is_blank_card(item.card_id) then
      continue;
    elsif item.class_id is null then
      delete from public.report_card_subjects where report_card_id = item.card_id;
      delete from public.report_cards where id = item.card_id;
    elsif item.card_class_id <> item.class_id then
      update public.report_cards
      set class_id = item.class_id, class_name_snapshot = item.class_name,
        school_grade_snapshot = coalesce(item.school_grade, school_grade_snapshot),
        grammar_class_id = item.grammar_id, grammar_class_name_snapshot = item.grammar_name,
        vocab_book = item.default_vocab_book, wg_book = item.default_wg_book,
        rl_book = item.default_rl_book
      where id = item.card_id;
    else
      update public.report_cards set school_grade_snapshot = item.school_grade
      where id = item.card_id and item.school_grade is not null
        and school_grade_snapshot is distinct from item.school_grade;
    end if;
  end loop;
end;
$$;

create function private.sync_new_exam()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_report_cards(new.id, null);
  return null;
end;
$$;
create trigger exams_fill_report_cards after insert on public.exams
for each row execute function private.sync_new_exam();

-- 지웠던 반의 성적표를 다시 만든다.
create function private.sync_restored_exam_class()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_report_cards(new.exam_id, null);
  return null;
end;
$$;
create trigger exam_classes_fill_report_cards after update on public.exam_classes
for each row when (old.is_removed and not new.is_removed)
execute function private.sync_restored_exam_class();

create function private.sync_changed_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_report_cards(null, new.id);
  return null;
end;
$$;
create trigger students_sync_report_cards after update on public.students
for each row
when (
  old.status is distinct from new.status or old.school_grade is distinct from new.school_grade
)
execute function private.sync_changed_student();

create function private.sync_changed_enrollment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.class_kind = 'regular' then
    perform private.sync_report_cards(null, new.student_id);
    return null;
  end if;
  -- 문법반은 Grammar 점수를 넣기 전까지만 따라간다. 넣은 뒤에는 시험 당시 문법반이다.
  update public.report_cards r
  set grammar_class_id = n.id, grammar_class_name_snapshot = n.name
  from public.exams e
  join public.terms t on t.id = e.term_id and t.status = 'open'
  left join (
    select c.id, c.name from public.class_enrollments g
    join public.classes c on c.id = g.class_id
    where g.student_id = new.student_id and g.class_kind = 'grammar' and g.end_date is null
  ) n on true
  where r.exam_id = e.id and r.student_id = new.student_id
    and r.grammar_class_id is distinct from n.id
    and not exists (
      select 1 from public.report_card_subjects s
      where s.report_card_id = r.id and s.subject = 'grammar'
        and (s.score is not null or s.absent)
    );
  return null;
end;
$$;
create trigger class_enrollments_sync_report_cards
after insert or update of class_id, end_date on public.class_enrollments
for each row execute function private.sync_changed_enrollment();

-- 명단에 없는 학생(휴원생, 다른 반 학생)을 직접 넣는다. 이미 있으면 다시 응시로 바꾸기만 한다.
create or replace function public.add_report_card(
  p_exam_id uuid, p_class_id uuid, p_student_id uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  card public.report_cards;
begin
  insert into public.report_cards (
    exam_id, student_id, class_id, class_name_snapshot, school_grade_snapshot,
    grammar_class_id, grammar_class_name_snapshot, vocab_book, wg_book, rl_book
  )
  select
    p_exam_id, s.id, c.id, ec.class_name_snapshot, s.school_grade,
    g.id, g.name, c.default_vocab_book, c.default_wg_book, c.default_rl_book
  from public.students s
  join public.classes c on c.id = p_class_id
  join public.exam_classes ec
    on ec.exam_id = p_exam_id and ec.class_id = c.id and not ec.is_removed
  left join public.class_enrollments e
    on e.student_id = s.id and e.class_kind = 'grammar' and e.end_date is null
  left join public.classes g on g.id = e.class_id
  where s.id = p_student_id
  on conflict (exam_id, student_id) do nothing
  returning * into card;
  if card.id is not null then
    return card.id;
  end if;

  select * into card from public.report_cards r
  where r.exam_id = p_exam_id and r.student_id = p_student_id;
  if card.id is null then
    raise exception 'stale_data';
  end if;
  if card.class_id <> p_class_id then
    raise exception 'student_in_other_class';
  end if;
  update public.report_cards set is_target = true where id = card.id and not is_target;
  return card.id;
end;
$$;

-- '응시 안 함'을 켜고 끈다. 입력한 내용은 지우지 않는다.
create function public.set_report_card_target(p_id uuid, p_target boolean)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.report_cards set is_target = p_target where id = p_id and is_target <> p_target;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 시상 -----------------------------------------------------------------------

create function public.set_award_choice(p_card_id uuid, p_choice text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.report_cards set award_choice = p_choice where id = p_card_id;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 한 정규반의 순위표. 동점은 같은 순위(1, 2, 2, 4)로 매기고, 순위는 반올림하지 않은 점수로 정한다.
--   총점과 평균은 같은 과목을 본 학생끼리 비교한다. 가장 많은 학생이 본 과목 묶음이 기준이고,
--   기준과 다르게 본 학생은 선생님이 고른 대로 넣거나 뺀다. 과목별 시상은 그 과목을 본 학생끼리 비교한다.
--   결시가 있는 학생은 모든 시상에서 뺀다.
--   시험 후 퇴원한 학생은 빼되, 분기를 잠근 뒤에 퇴원한 학생은 그 분기의 순위에 남긴다.
--   반환: questions(본 과목이 다른 학생), ranking(순위), unranked(순위에 넣지 않은 학생과 이유)
--   scores에는 본 과목만 있다. 값은 점수나 결시 'X'
create or replace function public.award_preview(p_exam_id uuid, p_class_id uuid, p_criteria text)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  preview jsonb;
begin
  if not exists (
    select 1 from public.exam_classes ec
    where ec.exam_id = p_exam_id and ec.class_id = p_class_id and not ec.is_removed
  ) then
    raise exception 'stale_data';
  end if;

  with cards as (
    select
      c.id, c.student_id, st.name, c.award_choice,
      st.status = 'withdrawn' and (
        t.status = 'open' or st.withdrawn_at <= (t.updated_at at time zone 'Asia/Seoul')::date
      ) as is_withdrawn
    from public.report_cards c
    join public.students st on st.id = c.student_id
    join public.exams e on e.id = c.exam_id
    join public.terms t on t.id = e.term_id
    where c.exam_id = p_exam_id and c.class_id = p_class_id and c.is_target
  ),
  totals as (
    select
      s.report_card_id,
      array_agg(s.subject order by s.subject) as subjects,
      bool_or(s.absent) as is_absent,
      sum(s.score) as total,
      avg(s.score) as average,
      max(s.score) filter (where s.subject = p_criteria) as subject_score,
      jsonb_object_agg(
        s.subject, case when s.absent then to_jsonb('X'::text) else to_jsonb(s.score) end
      ) as scores
    from public.report_card_subjects s
    join cards c on c.id = s.report_card_id
    where s.score is not null or s.absent
    group by s.report_card_id
  ),
  base as (
    select t.subjects
    from cards c
    join totals t on t.report_card_id = c.id
    where not c.is_withdrawn and not t.is_absent
    group by t.subjects
    order by count(*) desc, cardinality(t.subjects) desc, t.subjects
    limit 1
  ),
  students as (
    select
      c.id as card_id, c.student_id, c.name, c.award_choice, t.subjects, t.total, t.average,
      coalesce(t.scores, '{}') as scores,
      case p_criteria
        when 'total' then t.total
        when 'average' then t.average
        else t.subject_score
      end as points,
      case
        when c.is_withdrawn then 'withdrawn'
        when t.is_absent then 'absent'
        when t.report_card_id is null
          or (p_criteria not in ('total', 'average') and t.subject_score is null) then 'blank'
        when p_criteria in ('total', 'average') and t.subjects <> (select b.subjects from base b)
          then case c.award_choice
            when 'include' then null
            when 'exclude' then 'excluded'
            else 'undecided'
          end
      end as reason,
      not c.is_withdrawn and not t.is_absent and p_criteria in ('total', 'average')
        and t.subjects <> (select b.subjects from base b) as is_different
    from cards c
    left join totals t on t.report_card_id = c.id
  ),
  ranked as (
    select s.*, rank() over (order by s.points desc) as place from students s where s.reason is null
  )
  select jsonb_build_object(
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'card_id', s.card_id, 'name', s.name, 'choice', s.award_choice,
        'lacks', to_jsonb(array(select unnest(b.subjects) except select unnest(s.subjects))),
        'extra', to_jsonb(array(select unnest(s.subjects) except select unnest(b.subjects)))
      ) order by s.name, s.student_id), '[]')
      from students s cross join base b where s.is_different
    ),
    'ranking', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'student_id', r.student_id, 'name', r.name, 'rank', r.place,
        'total', r.total, 'average', round(r.average, 1), 'scores', r.scores
      ) order by r.place, r.name, r.student_id), '[]')
      from ranked r
    ),
    'unranked', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'student_id', s.student_id, 'name', s.name, 'reason', s.reason,
        'total', s.total, 'average', round(s.average, 1), 'scores', s.scores
      ) order by s.name, s.student_id), '[]')
      from students s where s.reason is not null
    )
  ) into preview;
  return preview;
end;
$$;

-- 화면에서 본 순위표와 지금 순위표가 다르면 확정하지 않는다.
create or replace function public.confirm_award(
  p_exam_id uuid,
  p_class_id uuid,
  p_criteria text,
  p_top_n int,
  p_expected_ranking jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  preview jsonb := public.award_preview(p_exam_id, p_class_id, p_criteria);
begin
  if preview -> 'questions' @> '[{"choice": null}]' then
    raise exception 'award_undecided';
  end if;
  if preview -> 'ranking' = '[]' then
    raise exception 'award_no_candidates';
  end if;
  if preview -> 'ranking' <> p_expected_ranking then
    raise exception 'stale_data';
  end if;
  insert into public.award_results (exam_id, class_id, criteria, top_n, result, confirmed_by)
  values (
    p_exam_id, p_class_id, p_criteria, p_top_n, preview -> 'ranking', (select auth.uid())
  )
  on conflict (exam_id, class_id, criteria) do update
  set top_n = excluded.top_n, result = excluded.result,
    confirmed_at = now(), confirmed_by = excluded.confirmed_by;
end;
$$;

-- 기존 성적 가져오기 -------------------------------------------------------------

-- 한 줄이라도 실패하면 아무것도 저장하지 않는다. 같은 파일을 다시 올려도 학생이나 성적표가 늘지 않는다.
-- CSV의 빈칸은 기존 값을 지우지 않으며, p_overwrite가 아니면 이미 입력된 값도 바꾸지 않는다.
-- 아직 아무것도 입력하지 않은 성적표에 저절로 들어간 교재와 학년은 입력된 값으로 치지 않는다.
--   p_new_classes: [{"kind", "name", "level_id", "days", "time_slot"}]
--   p_rows: [{"student_id", "name", "legacy_id", "school_grade", "class_name", "grammar_class_name",
--             "vocab_book", ..., "subjects": {"writing": {"score", "comment"}}}]
create function public.import_report_cards(
  p_exam_id uuid,
  p_new_classes jsonb,
  p_rows jsonb,
  p_enrolled_at date,
  p_overwrite boolean
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  item record;
  regular public.classes;
  grammar public.classes;
  student uuid;
  card uuid;
  replace_card boolean;
  new_students int := 0;
  cards int := 0;
begin
  -- 같은 파일을 두 번 눌러도 하나씩 처리한다.
  perform pg_advisory_xact_lock(hashtext('import_report_cards'));

  insert into public.classes (kind, name, level_id, days, time_slot)
  select x.kind, x.name, x.level_id, x.days, x.time_slot
  from jsonb_to_recordset(p_new_classes)
    x (kind text, name text, level_id uuid, days text, time_slot text);

  for item in
    select * from jsonb_to_recordset(p_rows) x (
      student_id uuid, name text, legacy_id text, school_grade smallint,
      class_name text, grammar_class_name text,
      vocab_book text, wg_book text, rl_book text,
      rating_vocabulary text, rating_homework text, rating_participation text, subjects jsonb
    )
  loop
    select * into regular from public.classes c
    where c.kind = 'regular' and c.is_active
      and c.name_key = lower(regexp_replace(item.class_name, '[[:space:]-]+', '', 'g'));
    if regular.id is null then
      raise exception 'class_not_active';
    end if;
    grammar := null;
    if item.grammar_class_name is not null then
      select * into grammar from public.classes c
      where c.kind = 'grammar' and c.is_active
        and c.name_key = lower(regexp_replace(item.grammar_class_name, '[[:space:]-]+', '', 'g'));
      if grammar.id is null then
        raise exception 'class_not_active';
      end if;
    end if;

    insert into public.exam_classes (exam_id, class_id, class_name_snapshot)
    values (p_exam_id, regular.id, regular.name)
    on conflict (exam_id, class_id) do nothing;
    update public.exam_classes set is_removed = false
    where exam_id = p_exam_id and class_id = regular.id and is_removed;

    student := item.student_id;
    if student is null then
      student := public.register_student(
        item.name, item.school_grade, p_enrolled_at, regular.id, grammar.id
      );
      new_students := new_students + 1;
    end if;
    if item.legacy_id is not null then
      update public.students set legacy_id = item.legacy_id
      where id = student and legacy_id is null;
    end if;

    replace_card := p_overwrite or coalesce((
      select private.is_blank_card(r.id) from public.report_cards r
      where r.exam_id = p_exam_id and r.student_id = student
    ), false);

    insert into public.report_cards (
      exam_id, student_id, class_id, class_name_snapshot, school_grade_snapshot,
      grammar_class_id, grammar_class_name_snapshot, vocab_book, wg_book, rl_book,
      rating_vocabulary, rating_homework, rating_participation
    )
    values (
      p_exam_id, student, regular.id, regular.name, item.school_grade,
      grammar.id, grammar.name, item.vocab_book, item.wg_book, item.rl_book,
      item.rating_vocabulary, item.rating_homework, item.rating_participation
    )
    on conflict (exam_id, student_id) do update
    set school_grade_snapshot = private.merge_value(
        report_cards.school_grade_snapshot, excluded.school_grade_snapshot, replace_card),
      grammar_class_id = private.merge_value(
        report_cards.grammar_class_id, excluded.grammar_class_id, replace_card),
      grammar_class_name_snapshot = private.merge_value(
        report_cards.grammar_class_name_snapshot, excluded.grammar_class_name_snapshot,
        replace_card),
      vocab_book = private.merge_value(report_cards.vocab_book, excluded.vocab_book, replace_card),
      wg_book = private.merge_value(report_cards.wg_book, excluded.wg_book, replace_card),
      rl_book = private.merge_value(report_cards.rl_book, excluded.rl_book, replace_card),
      rating_vocabulary = private.merge_value(
        report_cards.rating_vocabulary, excluded.rating_vocabulary, replace_card),
      rating_homework = private.merge_value(
        report_cards.rating_homework, excluded.rating_homework, replace_card),
      rating_participation = private.merge_value(
        report_cards.rating_participation, excluded.rating_participation, replace_card)
    returning id into card;
    cards := cards + 1;

    insert into public.report_card_subjects (
      report_card_id, exam_id, subject, score, absent, comment
    )
    select
      card, p_exam_id, s.key,
      case when s.value ->> 'score' <> 'X' then (s.value ->> 'score')::numeric end,
      (s.value ->> 'score') is not distinct from 'X',
      s.value ->> 'comment'
    from jsonb_each(item.subjects) s
    where s.value ->> 'score' is not null or s.value ->> 'comment' is not null
    on conflict (report_card_id, subject) do update
    set (score, absent) = (
        select
          case when k.keep then report_card_subjects.score else excluded.score end,
          case when k.keep then report_card_subjects.absent else excluded.absent end
        from (
          select (excluded.score is null and not excluded.absent)
            or (not p_overwrite
              and (report_card_subjects.score is not null or report_card_subjects.absent)) as keep
        ) k
      ),
      comment = private.merge_value(
        report_card_subjects.comment, excluded.comment, p_overwrite),
      comment_original = case
        when p_overwrite and excluded.comment is distinct from report_card_subjects.comment
          and excluded.comment is not null then null
        else report_card_subjects.comment_original
      end;
  end loop;

  return jsonb_build_object('cards', cards, 'new_students', new_students);
end;
$$;

-- 삭제 -----------------------------------------------------------------------
-- 표에는 delete 권한을 주지 않고 아래 함수로만 지운다. 역할은 함수 안에서 확인한다.
-- 잠긴 분기의 기록은 표마다 붙은 트리거가 막는다.

create function private.delete_report_cards(p_card_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.report_card_subjects where report_card_id = any (p_card_ids);
  delete from public.report_cards where id = any (p_card_ids);
end;
$$;

-- 중간·기말 성적표를 통째로 지운다.
create function public.delete_exam(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role('admin', 'teacher', 'assistant');
  delete from public.award_results where exam_id = p_id;
  perform private.delete_report_cards(array(
    select c.id from public.report_cards c where c.exam_id = p_id
  ));
  delete from public.exam_classes where exam_id = p_id;
  delete from public.exams where id = p_id;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 한 반의 성적표를 지운다. 반과 학생은 그대로 있다.
create function public.delete_exam_class(p_exam_id uuid, p_class_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role('admin', 'teacher', 'assistant');
  update public.exam_classes set is_removed = true
  where exam_id = p_exam_id and class_id = p_class_id and not is_removed;
  if not found then
    raise exception 'stale_data';
  end if;
  delete from public.award_results where exam_id = p_exam_id and class_id = p_class_id;
  perform private.delete_report_cards(array(
    select c.id from public.report_cards c where c.exam_id = p_exam_id and c.class_id = p_class_id
  ));
end;
$$;

-- 지운 반의 성적표를 지금 재원생으로 다시 만든다. 지운 점수는 돌아오지 않는다.
create function public.restore_exam_class(p_exam_id uuid, p_class_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.exam_classes set is_removed = false
  where exam_id = p_exam_id and class_id = p_class_id and is_removed;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

create function public.delete_writing_sentence(p_id uuid, p_expected_updated_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role('admin', 'teacher', 'assistant');
  delete from public.writing_sentences where id = p_id and updated_at = p_expected_updated_at;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 지우면 함께 사라지는 기록. 확인창과 삭제 함수가 같은 수를 쓴다. 빈 성적표는 기록이 아니다.
create function public.student_records(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'cards', (
      select count(*) from public.report_cards c
      where c.student_id = p_id and not private.is_blank_card(c.id)
    ),
    'papers', (select count(*) from public.writing_test_students w where w.student_id = p_id),
    'history', (
      select count(*) from public.class_enrollments e
      where e.student_id = p_id and e.end_date is not null
    ),
    'locked', exists (
      select 1 from public.terms t
      where t.status = 'locked' and t.id in (
        select e.term_id from public.report_cards c
        join public.exams e on e.id = c.exam_id where c.student_id = p_id
        union all
        select w.term_id from public.writing_test_students s
        join public.writing_tests w on w.id = s.test_id where s.student_id = p_id
      )
    )
  );
$$;

create function public.class_records(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'students', (
      select count(*) from public.class_enrollments e where e.class_id = p_id and e.end_date is null
    ),
    'cards', (
      select count(*) from public.report_cards c
      where p_id in (c.class_id, c.grammar_class_id) and not private.is_blank_card(c.id)
    ),
    'history', (
      select count(*) from public.class_enrollments e
      where e.class_id = p_id and e.end_date is not null
    ),
    'locked', exists (
      select 1 from public.terms t
      where t.status = 'locked' and t.id in (
        select e.term_id from public.exam_classes ec
        join public.exams e on e.id = ec.exam_id where ec.class_id = p_id
        union all
        select e.term_id from public.report_cards c
        join public.exams e on e.id = c.exam_id where c.grammar_class_id = p_id
        union all
        select w.term_id from public.writing_test_classes c
        join public.writing_tests w on w.id = c.test_id where c.class_id = p_id
      )
    )
  );
$$;

create function public.delete_student(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  records jsonb;
begin
  perform private.require_role('admin', 'desk');
  perform 1 from public.students s where s.id = p_id for update;
  if not found then
    raise exception 'stale_data';
  end if;
  records := public.student_records(p_id);
  if (records ->> 'locked')::boolean then
    raise exception 'student_in_locked_term';
  end if;
  if (records ->> 'cards')::int + (records ->> 'papers')::int + (records ->> 'history')::int > 0
    and not private.is_admin()
  then
    raise exception 'student_records_admin_only';
  end if;

  delete from public.writing_test_students where student_id = p_id;
  perform private.delete_report_cards(array(
    select c.id from public.report_cards c where c.student_id = p_id
  ));
  -- 확정한 시상 명단에도 이름이 남지 않게 한다.
  update public.award_results a
  set result = (
    select coalesce(jsonb_agg(r.value order by r.no), '[]')
    from jsonb_array_elements(a.result) with ordinality r (value, no)
    where r.value ->> 'student_id' <> p_id::text
  )
  where a.result @> jsonb_build_array(jsonb_build_object('student_id', p_id));
  delete from public.student_guardians where student_id = p_id;
  delete from public.student_contacts where student_id = p_id;
  delete from public.class_enrollments where student_id = p_id;
  delete from public.students where id = p_id;
end;
$$;

-- 시험지에 적힌 반 이름은 남고, 시험지와 이 반의 연결만 끊는다.
create function public.delete_class(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  records jsonb;
begin
  perform private.require_role('admin', 'desk');
  perform 1 from public.classes c where c.id = p_id for update;
  if not found then
    raise exception 'stale_data';
  end if;
  records := public.class_records(p_id);
  if (records ->> 'students')::int > 0 then
    raise exception 'class_has_students';
  end if;
  if (records ->> 'locked')::boolean then
    raise exception 'class_in_locked_term';
  end if;
  if (records ->> 'cards')::int > 0 and not private.is_admin() then
    raise exception 'class_records_admin_only';
  end if;

  delete from public.award_results where class_id = p_id;
  perform private.delete_report_cards(array(
    select c.id from public.report_cards c where c.class_id = p_id
  ));
  delete from public.exam_classes where class_id = p_id;
  update public.report_cards set grammar_class_id = null, grammar_class_name_snapshot = null
  where grammar_class_id = p_id;
  update public.writing_test_classes set class_id = null where class_id = p_id;
  delete from public.class_teacher_history where class_id = p_id;
  delete from public.class_enrollments where class_id = p_id;
  delete from public.classes where id = p_id;
end;
$$;

-- 잘못 연 분기를 지운다. 성적표나 시험지가 있으면 먼저 지워야 한다.
create function public.delete_term(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if exists (select 1 from public.exams e where e.term_id = p_id)
    or exists (select 1 from public.writing_tests w where w.term_id = p_id)
  then
    raise exception 'term_has_records';
  end if;
  delete from public.terms where id = p_id;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 권한 -----------------------------------------------------------------------

revoke all on public.exam_averages, public.exam_class_list, private.live_averages
from anon, authenticated;
grant select on public.exam_averages, public.exam_class_list, private.live_averages
to authenticated;

revoke execute on function
  private.require_role(text[]),
  private.is_blank_card(uuid),
  private.sync_report_cards(uuid, uuid),
  private.sync_new_exam(),
  private.sync_restored_exam_class(),
  private.sync_changed_student(),
  private.sync_changed_enrollment(),
  private.delete_report_cards(uuid[])
from public;
grant execute on function private.is_blank_card(uuid) to authenticated;

revoke execute on function
  public.set_report_card_target(uuid, boolean),
  public.set_award_choice(uuid, text),
  public.import_report_cards(uuid, jsonb, jsonb, date, boolean),
  public.delete_exam(uuid),
  public.delete_exam_class(uuid, uuid),
  public.restore_exam_class(uuid, uuid),
  public.delete_writing_sentence(uuid, timestamptz),
  public.student_records(uuid),
  public.class_records(uuid),
  public.delete_student(uuid),
  public.delete_class(uuid),
  public.delete_term(uuid)
from public, anon;
grant execute on function
  public.set_report_card_target(uuid, boolean),
  public.set_award_choice(uuid, text),
  public.import_report_cards(uuid, jsonb, jsonb, date, boolean),
  public.delete_exam(uuid),
  public.delete_exam_class(uuid, uuid),
  public.restore_exam_class(uuid, uuid),
  public.delete_writing_sentence(uuid, timestamptz),
  public.student_records(uuid),
  public.class_records(uuid),
  public.delete_student(uuid),
  public.delete_class(uuid),
  public.delete_term(uuid)
to authenticated;

-- 이미 만들어 둔 성적표에도 지금 재원생을 넣는다.
select private.sync_report_cards(null, null);
