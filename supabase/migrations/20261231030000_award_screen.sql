-- 시상을 한 화면에서 본다. 문법반도 Grammar 점수로 순위를 매기고 확정할 수 있다.

-- 문법반은 exam_classes에 없으므로 성적표와 반을 따로 가리킨다.
alter table public.award_results drop constraint award_results_exam_id_class_id_fkey;
alter table public.award_results
add constraint award_results_exam_id_fkey foreign key (exam_id) references public.exams (id),
add constraint award_results_class_id_fkey foreign key (class_id) references public.classes (id);

-- 한 반의 순위표. 문법반은 Grammar 점수로만 매긴다. 동점은 같은 순위(1, 2, 2, 4)로 매기고, 순위는 반올림하지 않은 점수로 정한다.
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
  ) and not (p_criteria = 'grammar' and exists (
    select 1 from public.report_cards c
    where c.exam_id = p_exam_id and c.grammar_class_id = p_class_id
  )) then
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
    where c.exam_id = p_exam_id and p_class_id in (c.class_id, c.grammar_class_id) and c.is_target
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

-- 한 회차의 모든 반 순위. {반 id: award_preview의 결과}
-- 정규반은 p_criteria로, 문법반은 늘 Grammar로 매긴다.
create function public.exam_award_previews(p_exam_id uuid, p_criteria text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(x.class_id, public.award_preview(p_exam_id, x.class_id, x.criteria)), '{}'
  )
  from (
    select ec.class_id, p_criteria as criteria
    from public.exam_classes ec
    where ec.exam_id = p_exam_id and not ec.is_removed and exists (
      select 1 from public.report_cards r
      where r.exam_id = ec.exam_id and r.class_id = ec.class_id and r.is_target
    )
    union all
    select distinct r.grammar_class_id, 'grammar'
    from public.report_cards r
    where r.exam_id = p_exam_id and r.is_target and r.grammar_class_id is not null
  ) x;
$$;

revoke execute on function public.exam_award_previews(uuid, text) from public, anon;
grant execute on function public.exam_award_previews(uuid, text) to authenticated;
