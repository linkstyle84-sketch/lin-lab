-- 사이트 닉네임 컬럼 + 본인 수정 권한 (SQL Editor에서 실행)
alter table public.members
  add column if not exists nickname text;

-- 본인 행 업데이트 (닉네임 포함). 이미 있으면 무시해도 됨
do $$
begin
  create policy "members_self_update"
    on public.members
    for update
    to authenticated
    using (lower(email) = lower(auth.jwt() ->> 'email'))
    with check (lower(email) = lower(auth.jwt() ->> 'email'));
exception
  when duplicate_object then null;
end $$;

-- 본인 행 조회
do $$
begin
  create policy "members_self_select"
    on public.members
    for select
    to authenticated
    using (lower(email) = lower(auth.jwt() ->> 'email'));
exception
  when duplicate_object then null;
end $$;
