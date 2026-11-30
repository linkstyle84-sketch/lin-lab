-- 댓글 본인 수정/삭제 RLS (SQL Editor에서 한 번 실행)

alter table public.comments enable row level security;

do $$
begin
  create policy "comments_author_update"
    on public.comments
    for update
    to authenticated
    using (
      author_id = auth.uid()
      or lower(coalesce(author_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
    with check (
      author_id = auth.uid()
      or lower(coalesce(author_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy "comments_author_delete"
    on public.comments
    for delete
    to authenticated
    using (
      author_id = auth.uid()
      or lower(coalesce(author_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy "comments_author_select"
    on public.comments
    for select
    to authenticated
    using (true);
exception
  when duplicate_object then null;
end $$;

grant select, insert, update, delete on public.comments to authenticated;
grant select on public.comments to anon;
