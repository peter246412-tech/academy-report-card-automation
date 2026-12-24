-- 개발용 가상 데이터. 실제 직원 이메일이나 학생 정보를 넣지 않는다.

insert into public.terms (year, quarter, start_date, end_date, status)
values
  (2026, 1, '2026-04-01', '2026-06-30', 'locked'),
  (2026, 2, '2026-10-01', '2026-12-31', 'open')
on conflict (year, quarter) do nothing;
