-- 게시판 조회수를 서버에 남긴다 (v5.69)
-- Supabase 대시보드 → SQL Editor 에서 이 파일 전체를 한 번 실행하면 된다. 여러 번 실행해도 안전하다.

-- 1) posts 에 views 컬럼 (없을 때만)
alter table public.posts
  add column if not exists views integer not null default 0;

-- 2) 조회수 +1 함수 — anon 은 이 함수만 부를 수 있고 posts 를 직접 UPDATE 하지는 못한다
create or replace function public.increment_post_views(p_post_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v integer;
begin
  update public.posts
     set views = coalesce(views, 0) + 1
   where id::text = p_post_id
  returning views into v;

  return coalesce(v, 0);
end;
$$;

revoke all on function public.increment_post_views(text) from public;
grant execute on function public.increment_post_views(text) to anon, authenticated;

-- 3) 확인 (선택) — 컬럼과 함수가 보이면 성공
-- select column_name, data_type, column_default
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'posts' and column_name = 'views';
-- select proname, prosecdef from pg_proc where proname = 'increment_post_views';
