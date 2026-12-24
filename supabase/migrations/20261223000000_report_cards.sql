-- 시험, 반별 평가 과목, 성적표, 평균, 시상.
-- 평균과 순위는 여기서만 계산한다. 화면은 계산된 값을 보여주기만 한다.

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms (id),
  kind text not null check (kind in ('midterm', 'final')),
  report_title text not null check (btrim(report_title) <> ''),
  comment_section_title text not null default 'Report cards for',
  -- 출력월의 1일.
  output_month date not null check (extract(day from output_month) = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  constraint exams_one_kind_per_term unique (term_id, kind)
);

-- 시험마다 반별로 정한 평가 과목. 이 행이 있으면 그 반은 성적 입력을 시작한 것이다.
create table public.exam_classes (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id),
  class_id uuid not null,
  class_kind text not null default 'regular' check (class_kind = 'regular'),
  class_name_snapshot text not null,
  subjects text[] not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  unique (exam_id, class_id),
  foreign key (class_id, class_kind) references public.classes (id, kind),
  constraint exam_classes_valid_subjects check (
    cardinality(subjects) > 0
    and subjects <@ array['writing', 'grammar', 'reading', 'listening']
  )
);

-- 학생 한 명의 시험 한 번. 반·학년·교재는 작성 당시의 값이며 나중에 반을 옮겨도 바뀌지 않는다.
create table public.report_cards (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null,
  student_id uuid not null references public.students (id),
  class_id uuid not null,
  class_name_snapshot text not null,
  school_grade_snapshot smallint check (school_grade_snapshot between 1 and 6),
  grammar_class_id uuid,
  grammar_class_kind text not null default 'grammar' check (grammar_class_kind = 'grammar'),
  grammar_class_name_snapshot text,
  vocab_book text,
  wg_book text,
  rl_book text,
  rating_vocabulary text check (rating_vocabulary in ('Need Improvement', 'Good', 'Perfect')),
  rating_homework text check (rating_homework in ('Need Improvement', 'Good', 'Perfect')),
  rating_participation text check (rating_participation in ('Need Improvement', 'Good', 'Perfect')),
  -- 대상에서 빼도 입력한 내용은 지우지 않는다. 평균과 시상에서만 빠진다.
  is_target boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  unique (exam_id, student_id),
  unique (id, exam_id),
  foreign key (exam_id, class_id) references public.exam_classes (exam_id, class_id),
  foreign key (grammar_class_id, grammar_class_kind) references public.classes (id, kind),
  check ((grammar_class_id is null) = (grammar_class_name_snapshot is null))
);
create index report_cards_class on public.report_cards (exam_id, class_id);
create index report_cards_grammar_class on public.report_cards (exam_id, grammar_class_id);
create index report_cards_student on public.report_cards (student_id);

-- 0점은 score = 0, 결시(X)는 absent, 미입력은 둘 다 비어 있거나 행이 없는 상태다.
-- 문법반이 없는 학생의 Grammar는 '해당 없음'이다. 저장하지 않고 private.assessed_scores에서 판단한다.
create table public.report_card_subjects (
  id uuid primary key default gen_random_uuid(),
  report_card_id uuid not null,
  exam_id uuid not null,
  subject text not null check (subject in ('writing', 'grammar', 'reading', 'listening')),
  score numeric(5, 2) check (score between 0 and 100),
  absent boolean not null default false,
  comment text check (length(comment) <= 5000),
  -- AI로 다듬기 전 원문.
  comment_original text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  unique (report_card_id, subject),
  foreign key (report_card_id, exam_id) references public.report_cards (id, exam_id),
  check (not (absent and score is not null))
);
create index report_card_subjects_exam on public.report_card_subjects (exam_id);

-- 분기를 잠글 때의 평균. 잠금을 풀면 지우고 다시 계산한다.
create table public.exam_average_snapshots (
  exam_id uuid not null references public.exams (id),
  subject text not null,
  class_id uuid not null references public.classes (id),
  average numeric(4, 1) not null,
  score_count int not null,
  created_at timestamptz not null default now(),
  primary key (exam_id, subject, class_id)
);

create table public.award_results (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null,
  class_id uuid not null,
  criteria text not null
    check (criteria in ('total', 'average', 'writing', 'grammar', 'reading', 'listening')),
  top_n smallint not null check (top_n between 1 and 50),
  -- 확정한 순간의 순위표 전체. 이후 점수가 바뀌어도 그대로 남는다.
  result jsonb not null,
  confirmed_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles (id) on delete set null,
  unique (exam_id, class_id, criteria),
  foreign key (exam_id, class_id) references public.exam_classes (exam_id, class_id)
);

create trigger exams_set_updated before insert or update on public.exams
for each row execute function private.set_updated();
create trigger exam_classes_set_updated before insert or update on public.exam_classes
for each row execute function private.set_updated();
create trigger report_cards_set_updated before insert or update on public.report_cards
for each row execute function private.set_updated();
create trigger report_card_subjects_set_updated before insert or update on public.report_card_subjects
for each row execute function private.set_updated();

-- 잠긴 분기 보호 --------------------------------------------------------------

create trigger exams_reject_locked_term before insert or update or delete on public.exams
for each row execute function private.reject_locked_term();

-- reject_locked_term과 같은 일을 exam_id가 있는 표에서 한다.
create function private.reject_locked_exam()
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
    affected := array[new.exam_id];
  elsif tg_op = 'DELETE' then
    affected := array[old.exam_id];
  else
    affected := array[old.exam_id, new.exam_id];
  end if;

  for term_status in
    select t.status from public.terms t
    where t.id in (select e.term_id from public.exams e where e.id = any (affected))
    order by t.id for share
  loop
    if term_status = 'locked' then
      raise exception 'term_locked' using hint = '잠긴 분기의 자료는 고칠 수 없습니다.';
    end if;
  end loop;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger exam_classes_reject_locked before insert or update or delete on public.exam_classes
for each row execute function private.reject_locked_exam();
create trigger report_cards_reject_locked before insert or update or delete on public.report_cards
for each row execute function private.reject_locked_exam();
create trigger report_card_subjects_reject_locked
before insert or update or delete on public.report_card_subjects
for each row execute function private.reject_locked_exam();
create trigger award_results_reject_locked before insert or update or delete on public.award_results
for each row execute function private.reject_locked_exam();

-- 평균 -----------------------------------------------------------------------

-- 평균과 시상에 쓰는 점수. 대상 학생의, 그 반에서 평가하는 과목만 센다.
create view private.assessed_scores with (security_invoker = true) as
select
  c.exam_id, c.id as report_card_id, c.class_id, c.grammar_class_id, a.subject,
  s.score, coalesce(s.absent, false) as absent,
  a.subject = 'grammar' and c.grammar_class_id is null as not_applicable
from public.report_cards c
join public.exam_classes ec on ec.exam_id = c.exam_id and ec.class_id = c.class_id
cross join lateral unnest(ec.subjects) a (subject)
left join public.report_card_subjects s on s.report_card_id = c.id and s.subject = a.subject
where c.is_target;

-- Grammar는 시험 당시 문법반, 나머지는 정규반 기준. 0점은 넣고 결시, 미입력, 해당 없음은 뺀다.
create view private.live_averages with (security_invoker = true) as
select
  b.exam_id, b.subject, b.class_id,
  round(avg(b.score), 1)::numeric(4, 1) as average, count(*)::int as score_count
from (
  select
    s.exam_id, s.subject, s.score,
    case when s.subject = 'grammar' then s.grammar_class_id else s.class_id end as class_id
  from private.assessed_scores s
  where s.score is not null and not s.not_applicable
) b
group by b.exam_id, b.subject, b.class_id;

create function private.freeze_exam_averages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = old.status then
    return null;
  end if;
  delete from public.exam_average_snapshots s
  using public.exams e
  where e.id = s.exam_id and e.term_id = new.id;
  if new.status = 'locked' then
    insert into public.exam_average_snapshots (exam_id, subject, class_id, average, score_count)
    select a.exam_id, a.subject, a.class_id, a.average, a.score_count
    from private.live_averages a
    join public.exams e on e.id = a.exam_id
    where e.term_id = new.id;
  end if;
  return null;
end;
$$;

create trigger terms_freeze_exam_averages after update of status on public.terms
for each row execute function private.freeze_exam_averages();

-- 화면에서 읽는 목록 ------------------------------------------------------------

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

create view public.report_card_list with (security_invoker = true) as
select
  c.id, c.exam_id, c.student_id, st.name as student_name, st.status as student_status,
  c.class_id, c.class_name_snapshot, c.school_grade_snapshot,
  c.grammar_class_id, c.grammar_class_name_snapshot,
  c.vocab_book, c.wg_book, c.rl_book,
  c.rating_vocabulary, c.rating_homework, c.rating_participation,
  c.is_target, c.updated_at, p.name as updated_by_name,
  coalesce(s.scores, '{}') as scores,
  coalesce(s.comments, '{}') as comments,
  coalesce(s.originals, '{}') as originals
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

create view public.exam_class_list with (security_invoker = true) as
select
  ec.id, ec.exam_id, ec.class_id, ec.class_name_snapshot, ec.subjects, ec.updated_at,
  e.output_month,
  (
    select count(*) from public.report_cards c
    where c.exam_id = ec.exam_id and c.class_id = ec.class_id and c.is_target
  )::int as student_count,
  (
    select count(distinct s.report_card_id) from private.assessed_scores s
    where s.exam_id = ec.exam_id and s.class_id = ec.class_id
      and s.score is null and not s.absent and not s.not_applicable
  )::int as missing_count,
  (
    select count(*) from public.award_results a
    where a.exam_id = ec.exam_id and a.class_id = ec.class_id
  )::int as award_count
from public.exam_classes ec
join public.exams e on e.id = ec.exam_id;

create view public.award_result_list with (security_invoker = true) as
select
  a.id, a.exam_id, a.class_id, a.criteria, a.top_n, a.result, a.confirmed_at,
  p.name as confirmed_by_name
from public.award_results a
left join public.profiles p on p.id = a.confirmed_by;

-- 저장 -----------------------------------------------------------------------

create function public.save_exam(
  p_id uuid,
  p_term_id uuid,
  p_kind text,
  p_report_title text,
  p_comment_section_title text,
  p_output_month date,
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
    insert into public.exams (term_id, kind, report_title, comment_section_title, output_month)
    values (p_term_id, p_kind, p_report_title, p_comment_section_title, p_output_month)
    returning id into saved;
    return saved;
  end if;
  update public.exams
  set kind = p_kind, report_title = p_report_title,
    comment_section_title = p_comment_section_title, output_month = p_output_month
  where id = p_id and updated_at = p_expected_updated_at
  returning id into saved;
  if saved is null then
    raise exception 'stale_data';
  end if;
  return saved;
end;
$$;

-- 성적표 한 장을 지금의 반·학년·교재로 만든다. 이미 있으면 다시 대상에 넣기만 한다.
create function public.add_report_card(p_exam_id uuid, p_class_id uuid, p_student_id uuid)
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
  join public.exam_classes ec on ec.exam_id = p_exam_id and ec.class_id = c.id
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

-- 평가 과목을 정하고, 지금 그 반의 재원생으로 성적표를 만든다. 휴원생은 넣지 않는다.
create function public.start_exam_class(p_exam_id uuid, p_class_id uuid, p_subjects text[])
returns int
language plpgsql
set search_path = ''
as $$
declare
  created int;
begin
  insert into public.exam_classes (exam_id, class_id, class_name_snapshot, subjects)
  select p_exam_id, c.id, c.name, p_subjects
  from public.classes c where c.id = p_class_id and c.kind = 'regular'
  on conflict (exam_id, class_id) do nothing;
  if not found then
    raise exception 'stale_data';
  end if;

  select count(public.add_report_card(p_exam_id, p_class_id, s.id)) into created
  from public.class_enrollments e
  join public.students s on s.id = e.student_id
  where e.class_id = p_class_id and e.end_date is null and s.status = 'enrolled'
    -- 이 시험을 이미 다른 반에서 본 학생은 그 기록을 그대로 둔다.
    and not exists (
      select 1 from public.report_cards r where r.exam_id = p_exam_id and r.student_id = s.id
    );
  return created;
end;
$$;

create function public.save_exam_subjects(
  p_exam_id uuid,
  p_class_id uuid,
  p_subjects text[],
  p_expected_subjects text[]
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.exam_classes set subjects = p_subjects
  where exam_id = p_exam_id and class_id = p_class_id and subjects = p_expected_subjects;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

create function public.remove_report_card(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.report_cards set is_target = false where id = p_id and is_target;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 표에서 고친 칸을 저장한다. 다른 사람이 먼저 바꾼 칸은 덮어쓰지 않고 지금 값을 돌려준다.
--   p_changes: [{"card_id", "field", "value", "expected"}]
--   field: score.<과목>, comment.<과목>, 또는 아래 case에 적은 열 이름
--   반환: [{"card_id", "field", "current"}]
create function public.save_report_cells(p_changes jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  change record;
  card public.report_cards;
  cell public.report_card_subjects;
  subj text;
  current_value text;
  conflicts jsonb := '[]';
begin
  for change in
    select x.card_id, x.field, nullif(x.value, '') as value, nullif(x.expected, '') as expected
    from jsonb_to_recordset(p_changes) x (card_id uuid, field text, value text, expected text)
    -- 여러 사람이 동시에 저장해도 서로 기다리다 멈추지 않게 같은 순서로 잠근다.
    order by x.card_id
  loop
    select * into card from public.report_cards r where r.id = change.card_id for update;
    if card.id is null then
      raise exception 'stale_data';
    end if;

    if change.field ~ '^(score|comment)\.(writing|grammar|reading|listening)$' then
      subj := split_part(change.field, '.', 2);
      insert into public.report_card_subjects (report_card_id, exam_id, subject)
      values (card.id, card.exam_id, subj)
      on conflict (report_card_id, subject) do nothing;
      select * into cell from public.report_card_subjects s
      where s.report_card_id = card.id and s.subject = subj;
      current_value := case
        when change.field like 'comment.%' then cell.comment
        when cell.absent then 'X'
        else trim_scale(cell.score)::text
      end;
    else
      current_value := case change.field
        when 'rating_vocabulary' then card.rating_vocabulary
        when 'rating_homework' then card.rating_homework
        when 'rating_participation' then card.rating_participation
        when 'vocab_book' then card.vocab_book
        when 'wg_book' then card.wg_book
        when 'rl_book' then card.rl_book
        when 'school_grade' then card.school_grade_snapshot::text
        when 'grammar_class' then card.grammar_class_id::text
      end;
    end if;

    continue when current_value is not distinct from change.value;
    if current_value is distinct from change.expected then
      conflicts := conflicts || jsonb_build_object(
        'card_id', change.card_id, 'field', change.field, 'current', current_value
      );
      continue;
    end if;

    if change.field like 'score.%' then
      update public.report_card_subjects
      set absent = change.value is not distinct from 'X',
        score = case when change.value <> 'X' then change.value::numeric end
      where id = cell.id;
    elsif change.field like 'comment.%' then
      update public.report_card_subjects
      set comment = change.value,
        comment_original = case when change.value is not null then comment_original end
      where id = cell.id;
    else
      case change.field
        when 'rating_vocabulary' then
          update public.report_cards set rating_vocabulary = change.value where id = card.id;
        when 'rating_homework' then
          update public.report_cards set rating_homework = change.value where id = card.id;
        when 'rating_participation' then
          update public.report_cards set rating_participation = change.value where id = card.id;
        when 'vocab_book' then
          update public.report_cards set vocab_book = change.value where id = card.id;
        when 'wg_book' then
          update public.report_cards set wg_book = change.value where id = card.id;
        when 'rl_book' then
          update public.report_cards set rl_book = change.value where id = card.id;
        when 'school_grade' then
          update public.report_cards set school_grade_snapshot = change.value::smallint
          where id = card.id;
        when 'grammar_class' then
          update public.report_cards
          set grammar_class_id = change.value::uuid,
            grammar_class_name_snapshot =
              (select c.name from public.classes c where c.id = change.value::uuid)
          where id = card.id;
        else
          raise exception 'unknown_field';
      end case;
    end if;
    -- 점수나 코멘트만 바뀌어도 학생 줄에 마지막 수정자와 시각을 남긴다.
    update public.report_cards set updated_at = now() where id = card.id;
  end loop;
  return conflicts;
end;
$$;

-- AI가 다듬은 코멘트를 넣고 원문을 따로 남긴다. 처리하는 사이 선생님이 고친 과목은 건너뛴다.
--   p_comments: [{"subject", "source", "polished"}]. 반환: 저장한 과목
create function public.save_polished_comments(p_card_id uuid, p_comments jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  saved jsonb;
begin
  with changed as (
    update public.report_card_subjects s
    set comment = x.polished, comment_original = coalesce(s.comment_original, s.comment)
    from jsonb_to_recordset(p_comments) x (subject text, source text, polished text)
    where s.report_card_id = p_card_id and s.subject = x.subject and s.comment = x.source
      and btrim(x.polished) <> ''
    returning s.subject
  )
  select coalesce(jsonb_agg(c.subject), '[]') into saved from changed c;
  if saved <> '[]' then
    update public.report_cards set updated_at = now() where id = p_card_id;
  end if;
  return saved;
end;
$$;

-- 원문으로 되돌린다. 화면에서 본 코멘트와 다르면 멈춘다.
create function public.restore_comment(p_card_id uuid, p_subject text, p_expected text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.report_card_subjects
  set comment = comment_original, comment_original = null
  where report_card_id = p_card_id and subject = p_subject and comment = p_expected
    and comment_original is not null;
  if not found then
    raise exception 'stale_data';
  end if;
  update public.report_cards set updated_at = now() where id = p_card_id;
end;
$$;

-- 시상 -----------------------------------------------------------------------

-- 한 정규반의 순위표. 동점은 같은 순위(1, 2, 2, 4)로 매기고, 순위는 반올림하지 않은 점수로 정한다.
--   결시가 있는 학생은 모든 시상에서 뺀다.
--   '해당 없음'이 있는 학생은 총점에서만 빼고, 평균은 응시한 과목으로 낸다.
--   시험 후 퇴원한 학생은 빼되, 분기를 잠근 뒤에 퇴원한 학생은 그 분기의 순위에 남긴다.
--   반환: missing(미입력 학생 이름), ranking(순위), unranked(순위에 넣지 않은 학생과 이유)
--   scores의 값: 점수, 결시 'X', 해당 없음 'na', 미입력 null
create function public.award_preview(p_exam_id uuid, p_class_id uuid, p_criteria text)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  assessed text[];
  preview jsonb;
begin
  select ec.subjects into assessed from public.exam_classes ec
  where ec.exam_id = p_exam_id and ec.class_id = p_class_id;
  if assessed is null then
    raise exception 'stale_data';
  end if;
  if p_criteria not in ('total', 'average') and not p_criteria = any (assessed) then
    raise exception 'subject_not_assessed';
  end if;

  with cards as (
    select
      c.id, c.student_id, st.name,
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
      bool_or(s.score is null and not s.absent and not s.not_applicable) as is_missing,
      bool_or(s.absent and not s.not_applicable) as is_absent,
      bool_or(s.not_applicable) as is_partial,
      sum(s.score) filter (where not s.not_applicable) as total,
      avg(s.score) filter (where not s.not_applicable) as average,
      max(s.score) filter (where s.subject = p_criteria and not s.not_applicable) as subject_score,
      jsonb_object_agg(s.subject, case
        when s.not_applicable then to_jsonb('na'::text)
        when s.absent then to_jsonb('X'::text)
        else to_jsonb(s.score)
      end) as scores
    from private.assessed_scores s
    where s.exam_id = p_exam_id and s.class_id = p_class_id
    group by s.report_card_id
  ),
  students as (
    select
      c.student_id, c.name, t.total, t.average, t.scores,
      case p_criteria
        when 'total' then t.total
        when 'average' then t.average
        else t.subject_score
      end as points,
      case
        when c.is_withdrawn then 'withdrawn'
        when t.is_missing then 'missing'
        when t.is_absent then 'absent'
        when (t.is_partial and p_criteria = 'total')
          or t.average is null
          or (p_criteria not in ('total', 'average') and t.subject_score is null) then 'na'
      end as reason
    from cards c
    join totals t on t.report_card_id = c.id
  ),
  ranked as (
    select s.*, rank() over (order by s.points desc) as place from students s where s.reason is null
  )
  select jsonb_build_object(
    'missing', (
      select coalesce(jsonb_agg(s.name order by s.name, s.student_id), '[]')
      from students s where s.reason = 'missing'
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
create function public.confirm_award(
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
  if preview -> 'missing' <> '[]' then
    raise exception 'award_missing_scores';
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

create function public.cancel_award(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.award_results where id = p_id;
  if not found then
    raise exception 'stale_data';
  end if;
end;
$$;

-- 기존 성적 가져오기 -------------------------------------------------------------

-- 한 줄이라도 실패하면 아무것도 저장하지 않는다. 같은 파일을 다시 올려도 학생이나 성적표가 늘지 않는다.
-- CSV의 빈칸은 기존 값을 지우지 않으며, p_overwrite가 아니면 이미 입력된 값도 바꾸지 않는다.
--   p_new_classes: [{"kind", "name", "level_id", "days", "time_slot"}]
--   p_exam_classes: [{"class_name", "subjects"}]
--   p_rows: [{"student_id", "name", "legacy_id", "school_grade", "class_name", "grammar_class_name",
--             "vocab_book", ..., "subjects": {"writing": {"score", "comment"}}}]
create function public.import_report_cards(
  p_exam_id uuid,
  p_new_classes jsonb,
  p_exam_classes jsonb,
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
  new_students int := 0;
  cards int := 0;
begin
  -- 같은 시험을 두 번 눌러도 하나씩 처리한다.
  perform pg_advisory_xact_lock(hashtext('import_report_cards'));

  insert into public.classes (kind, name, level_id, days, time_slot)
  select x.kind, x.name, x.level_id, x.days, x.time_slot
  from jsonb_to_recordset(p_new_classes)
    x (kind text, name text, level_id uuid, days text, time_slot text);

  insert into public.exam_classes (exam_id, class_id, class_name_snapshot, subjects)
  select p_exam_id, c.id, c.name, x.subjects
  from jsonb_to_recordset(p_exam_classes) x (class_name text, subjects text[])
  join public.classes c on c.kind = 'regular' and c.is_active
    and c.name_key = lower(regexp_replace(x.class_name, '[[:space:]-]+', '', 'g'))
  on conflict (exam_id, class_id) do nothing;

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
        report_cards.school_grade_snapshot, excluded.school_grade_snapshot, p_overwrite),
      grammar_class_id = private.merge_value(
        report_cards.grammar_class_id, excluded.grammar_class_id, p_overwrite),
      grammar_class_name_snapshot = private.merge_value(
        report_cards.grammar_class_name_snapshot, excluded.grammar_class_name_snapshot, p_overwrite),
      vocab_book = private.merge_value(report_cards.vocab_book, excluded.vocab_book, p_overwrite),
      wg_book = private.merge_value(report_cards.wg_book, excluded.wg_book, p_overwrite),
      rl_book = private.merge_value(report_cards.rl_book, excluded.rl_book, p_overwrite),
      rating_vocabulary = private.merge_value(
        report_cards.rating_vocabulary, excluded.rating_vocabulary, p_overwrite),
      rating_homework = private.merge_value(
        report_cards.rating_homework, excluded.rating_homework, p_overwrite),
      rating_participation = private.merge_value(
        report_cards.rating_participation, excluded.rating_participation, p_overwrite)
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

create function private.merge_value(p_current anyelement, p_incoming anyelement, p_overwrite boolean)
returns anyelement
language sql
immutable
set search_path = ''
as $$
  select case when p_overwrite then coalesce(p_incoming, p_current)
    else coalesce(p_current, p_incoming) end;
$$;

-- 기존 학생을 CSV와 맞춰 볼 수 있게 학생ID를 목록에 넣는다.
create or replace view public.student_list with (security_invoker = true) as
select
  s.id, s.name, s.school_grade, s.status, s.enrolled_at, s.paused_at, s.withdrawn_at, s.updated_at,
  r.class_id as regular_class_id, rc.name as regular_class_name,
  g.class_id as grammar_class_id, gc.name as grammar_class_name,
  s.legacy_id
from public.students s
left join public.class_enrollments r
  on r.student_id = s.id and r.class_kind = 'regular' and r.end_date is null
left join public.classes rc on rc.id = r.class_id
left join public.class_enrollments g
  on g.student_id = s.id and g.class_kind = 'grammar' and g.end_date is null
left join public.classes gc on gc.id = g.class_id;

-- 접근 권한 --------------------------------------------------------------------

alter table public.exams enable row level security;
alter table public.exam_classes enable row level security;
alter table public.report_cards enable row level security;
alter table public.report_card_subjects enable row level security;
alter table public.exam_average_snapshots enable row level security;
alter table public.award_results enable row level security;

revoke all on public.exams, public.exam_classes, public.report_cards, public.report_card_subjects,
  public.exam_average_snapshots, public.award_results, public.exam_averages,
  public.report_card_list, public.exam_class_list, public.award_result_list,
  private.assessed_scores, private.live_averages
from anon, authenticated;

grant select on public.exam_average_snapshots, public.exam_averages, public.report_card_list,
  public.exam_class_list, public.award_result_list, private.assessed_scores, private.live_averages
to authenticated;
grant select, insert, update on public.exams, public.exam_classes, public.report_cards,
  public.report_card_subjects to authenticated;
grant select, insert, update, delete on public.award_results to authenticated;

create policy "Staff read exams" on public.exams
for select to authenticated using ((select private.is_staff()));
create policy "Staff add exams" on public.exams
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit exams" on public.exams
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff read exam classes" on public.exam_classes
for select to authenticated using ((select private.is_staff()));
create policy "Staff add exam classes" on public.exam_classes
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit exam classes" on public.exam_classes
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff read report cards" on public.report_cards
for select to authenticated using ((select private.is_staff()));
create policy "Staff add report cards" on public.report_cards
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit report cards" on public.report_cards
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff read report card subjects" on public.report_card_subjects
for select to authenticated using ((select private.is_staff()));
create policy "Staff add report card subjects" on public.report_card_subjects
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit report card subjects" on public.report_card_subjects
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "Staff read frozen averages" on public.exam_average_snapshots
for select to authenticated using ((select private.is_staff()));

create policy "Staff read awards" on public.award_results
for select to authenticated using ((select private.is_staff()));
create policy "Staff add awards" on public.award_results
for insert to authenticated with check ((select private.is_staff()));
create policy "Staff edit awards" on public.award_results
for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "Staff delete awards" on public.award_results
for delete to authenticated using ((select private.is_staff()));

revoke execute on function private.reject_locked_exam(), private.freeze_exam_averages(),
  private.merge_value(anyelement, anyelement, boolean) from public;
grant execute on function private.merge_value(anyelement, anyelement, boolean) to authenticated;

revoke execute on function
  public.save_exam(uuid, uuid, text, text, text, date, timestamptz),
  public.add_report_card(uuid, uuid, uuid),
  public.start_exam_class(uuid, uuid, text[]),
  public.save_exam_subjects(uuid, uuid, text[], text[]),
  public.remove_report_card(uuid),
  public.save_report_cells(jsonb),
  public.save_polished_comments(uuid, jsonb),
  public.restore_comment(uuid, text, text),
  public.award_preview(uuid, uuid, text),
  public.confirm_award(uuid, uuid, text, int, jsonb),
  public.cancel_award(uuid),
  public.import_report_cards(uuid, jsonb, jsonb, jsonb, date, boolean)
from public, anon;
grant execute on function
  public.save_exam(uuid, uuid, text, text, text, date, timestamptz),
  public.add_report_card(uuid, uuid, uuid),
  public.start_exam_class(uuid, uuid, text[]),
  public.save_exam_subjects(uuid, uuid, text[], text[]),
  public.remove_report_card(uuid),
  public.save_report_cells(jsonb),
  public.save_polished_comments(uuid, jsonb),
  public.restore_comment(uuid, text, text),
  public.award_preview(uuid, uuid, text),
  public.confirm_award(uuid, uuid, text, int, jsonb),
  public.cancel_award(uuid),
  public.import_report_cards(uuid, jsonb, jsonb, jsonb, date, boolean)
to authenticated;
