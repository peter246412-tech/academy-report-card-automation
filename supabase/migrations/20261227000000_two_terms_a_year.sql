-- 분기는 1년에 2개다. 1분기는 4월 중간·6월 기말, 2분기는 10월 중간·12월 기말을 치른다.
-- 1년을 4개로 나누던 때의 2분기와 4분기가 지금의 1분기와 2분기다. 기간은 그대로 둔다.

-- 시험이 없던 옛 1·3분기는 비어 있을 때만 지운다. 기록이 있으면 아무것도 바꾸지 않고 멈춘다.
do $$
begin
  if exists (
    select 1 from public.terms t
    where t.quarter in (1, 3)
      and (
        exists (select 1 from public.exams e where e.term_id = t.id)
        or exists (select 1 from public.writing_tests w where w.term_id = t.id)
      )
  ) then
    raise exception 'old_term_has_records';
  end if;
end;
$$;

-- 잠긴 분기도 번호를 바꿔야 하므로 이 작업 동안만 보호를 끈다.
alter table public.terms disable trigger terms_protect_locked;
delete from public.terms where quarter in (1, 3);
update public.terms set quarter = 1 where quarter = 2;
update public.terms set quarter = 2 where quarter = 4;
alter table public.terms enable trigger terms_protect_locked;

alter table public.terms drop constraint terms_quarter_check;
alter table public.terms add constraint terms_quarter_check check (quarter in (1, 2));

-- 열린 분기의 성적표는 출력월을 시험 달에 맞춘다. 점수와 코멘트는 건드리지 않는다.
update public.exams e
set output_month = make_date(
  t.year,
  case when t.quarter = 1 then 4 else 10 end + case when e.kind = 'final' then 2 else 0 end,
  1
)
from public.terms t
where t.id = e.term_id and t.status = 'open';
