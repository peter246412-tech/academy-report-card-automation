-- 미리보기와 브라우저 테스트용 가상 데이터. 실제 Supabase에는 실행하지 않는다.
insert into public.staff_allowlist (email, name, role)
values
  ('preview@example.com', '미리보기', 'admin'),
  ('teacher-preview@example.com', '가상선생', 'teacher'),
  ('desk-preview@example.com', '가상데스크', 'desk'),
  ('assistant-preview@example.com', '가상조교', 'assistant');
-- 마지막 계정은 허용 이메일에 없어 승인 대기로 들어간다. id는 src/lib/preview-user.ts와 같다.
insert into auth.users (id, email, raw_user_meta_data)
values
  ('00000000-0000-4000-8000-000000000000', 'preview@example.com', null),
  ('00000000-0000-4000-8000-0000000000a1', 'teacher-preview@example.com', null),
  ('00000000-0000-4000-8000-0000000000a2', 'desk-preview@example.com', null),
  ('00000000-0000-4000-8000-0000000000a3', 'assistant-preview@example.com', null),
  ('00000000-0000-4000-8000-0000000000a4', 'waiting-preview@example.com', '{"full_name": "가상대기"}');

insert into public.classes (
  kind, name, level_id, days, time_slot, default_vocab_book, default_wg_book, default_rl_book
)
select 'regular', v.name, l.id, v.days, v.time_slot, v.vocab, v.wg, v.rl
from (values
  ('Starter1', 'Starter', '월수', '2:00-3:30', '가상 단어 1', '가상 쓰기 1', '가상 읽기 1'),
  ('Beginner1', 'Beginner', '월수', '3:30-5:00', '가상 단어 2', '가상 쓰기 2', '가상 읽기 2'),
  ('Beginner2', 'Beginner', '화목', '3:30-5:00', '가상 단어 2', '가상 쓰기 2', '가상 읽기 2'),
  ('Inter1', 'Inter', '화목', '5:30-7:30', '가상 단어 4', '가상 쓰기 4', '가상 읽기 4')
) v (name, level, days, time_slot, vocab, wg, rl)
join public.levels l on l.name = v.level;

insert into public.classes (kind, name, days, time_slot)
values ('grammar', 'A', '금', '3:30-5:30'), ('grammar', 'B', '금', '3:30-5:30');

insert into public.teachers (name, email, role)
values ('가상하나', 'preview@example.com', 'teacher'), ('가상두리', null, 'assistant');
update public.classes set teacher_id = (select id from public.teachers where name = '가상하나')
where name in ('Starter1', 'Beginner1');
update public.classes set teacher_id = (select id from public.teachers where name = '가상두리')
where name in ('Beginner2', 'A');

select public.register_student(
  v.name, v.grade, '2026-09-01',
  (select id from public.classes where kind = 'regular' and name = v.regular),
  (select id from public.classes where kind = 'grammar' and name = v.grammar)
)
from (values
  ('김가상', 1, 'Starter1', null),
  ('이예시', 2, 'Starter1', null),
  ('박샘플', 3, 'Beginner1', 'B'),
  ('최보기', 3, 'Beginner1', 'B'),
  ('정연습', 4, 'Beginner2', 'A'),
  ('남궁시험', 5, 'Inter1', 'A'),
  ('김가상', 5, 'Inter1', 'A'),
  ('한미정', 2, null, null)
) v (name, grade, regular, grammar);

select public.save_student_cell(s.id, v.field, v.value, null)
from public.students s
join (values
  ('이예시', 'mother_phone', '010-0000-1234'), ('이예시', 'phone', '010-0000-5678'),
  ('정연습', 'mother_phone', '010-0000-4321'), ('정연습', 'father_phone', '010-0000-8765')
) v (name, field, value) on v.name = s.name;

select public.set_student_status(id, 'paused', 'enrolled', '2026-11-02')
from public.students where name = '최보기';

insert into public.exams (term_id, kind, report_title, output_month)
select id, 'midterm', 'English Achievement Report – 2nd Semester Midterm 2026', '2026-10-01'
from public.terms where year = 2026 and quarter = 2;

-- 가상 문장 은행. 단원 5개에 20문장씩이고 1-4의 첫 문장은 출제에서 뺀다.
insert into public.writing_sentences (unit, sort_no, korean, english, excluded)
select
  u.unit, (w.no - 1) * 4 + v.no, w.ko || ' ' || u.ko || ' ' || v.ko || '.',
  w.en || ' ' || v.en || ' ' || u.en || '.', u.unit = '1-4' and w.no = 1 and v.no = 1
from (values
  ('1-1', '매일', 'every day'), ('1-2', '아침마다', 'every morning'),
  ('1-3', '일요일에', 'on Sundays'), ('1-4', '비가 오는 날에', 'on rainy days'),
  ('2-1', '점심을 먹은 뒤에', 'after lunch')
) u (unit, ko, en)
cross join (values
  (1, '그 고양이는', 'The cat'), (2, '내 동생은', 'My brother'), (3, '그 로봇은', 'The robot'),
  (4, '우리 삼촌은', 'My uncle'), (5, '그 화가는', 'The painter')
) w (no, ko, en)
cross join (values
  (1, '공원을 걷는다', 'walks in the park'), (2, '노래를 부른다', 'sings a song'),
  (3, '창문을 닦는다', 'cleans the window'), (4, '그림을 그린다', 'draws a picture')
) v (no, ko, en);

-- 가상 교재. 본문은 지어낸 글이다.
insert into public.textbooks (area, name)
values
  ('reading', '가상 읽기 1'), ('reading', '가상 읽기 2'), ('writing', '가상 쓰기 1'),
  ('grammar', '가상 문법 1'), ('listening', '가상 듣기 1'), ('vocabulary', '가상 단어 1'),
  ('vocabulary', '가상 단어 2');

insert into public.textbook_pages (textbook_id, page_no, unit_no, unit_title, body)
select b.id, v.page_no, v.unit_no, v.unit_title, v.body
from public.textbooks b
join (values
  ('가상 읽기 1', 4, null, null, E'Answer Key\nUnit 1 a duck, Unit 2 at six'),
  ('가상 읽기 1', 1, 1, 'The Paper Boat', E'Unit 1 The Paper Boat\nMina folds a blue paper boat. She puts it in the pond. The wind pushes the boat to a duck. The duck follows the boat all afternoon.'),
  ('가상 읽기 1', 2, 2, 'A Loud Clock', E'Unit 2 A Loud Clock\nGrandpa has a loud clock. It rings at six every morning. One day the clock stops. Grandpa wakes up at nine and laughs.'),
  ('가상 읽기 1', 3, 3, 'The Lost Mitten', E'Unit 3 The Lost Mitten\nJoon drops a mitten in the snow. A small dog finds it. The dog carries it to his door. Joon gives the dog a warm hug.'),
  ('가상 문법 1', 1, 1, 'be동사', E'Chapter 1 be동사\n1. She ( am / is ) my friend.\n2. They ( is / are ) in the park.'),
  ('가상 문법 1', 2, 2, '일반동사', E'Chapter 2 일반동사\n1. He ( play / plays ) the drum.\n2. We ( like / likes ) noodles.')
) v (name, page_no, unit_no, unit_title, body) on v.name = b.name;
