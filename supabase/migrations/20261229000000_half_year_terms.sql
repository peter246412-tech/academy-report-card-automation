-- 분기는 반년이다. 1분기는 1~6월, 2분기는 7~12월. 시험 달(4·6·10·12월)은 그대로다.
-- 잠긴 분기의 기간도 맞춰야 하므로 이 작업 동안만 보호를 끈다.
alter table public.terms disable trigger terms_protect_locked;
update public.terms
set
  start_date = make_date(year, case when quarter = 1 then 1 else 7 end, 1),
  end_date = case when quarter = 1 then make_date(year, 6, 30) else make_date(year, 12, 31) end;
alter table public.terms enable trigger terms_protect_locked;
