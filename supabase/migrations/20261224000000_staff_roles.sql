-- 데스크실장과 조교 역할. 새 값은 다음 migration부터 쓸 수 있어 파일을 나눈다.
alter type public.staff_role add value 'desk';
alter type public.staff_role add value 'assistant';
