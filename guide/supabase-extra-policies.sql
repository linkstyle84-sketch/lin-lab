-- 탈퇴 시 본인 members 행 삭제용 (한 번만 실행)
create policy "members_self_delete" on public.members
  for delete to authenticated
  using (email = auth.jwt() ->> 'email');
