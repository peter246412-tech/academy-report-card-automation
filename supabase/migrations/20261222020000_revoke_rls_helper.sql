-- Supabase의 '새 표에 RLS 자동 적용' 설정이 만든 함수에서 불필요한 실행 권한을 회수한다.
-- 이벤트 트리거는 실행 권한과 관계없이 계속 동작한다. 이 설정을 쓰지 않는 환경에는 함수가 없다.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
