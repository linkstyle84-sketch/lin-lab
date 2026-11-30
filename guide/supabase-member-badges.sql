-- 게시판 등에서 닉네임 뱃지용: 이메일 목록 → grade 조회 (개인정보 최소)
-- Supabase SQL Editor에서 한 번 실행

create or replace function public.member_grades_for(emails text[])
returns table(email text, grade text)
language sql
security definer
set search_path = public
as $$
  select m.email::text,
         case
           when lower(m.email) = 'linkstyle84@gmail.com' then 'master'
           else coalesce(nullif(trim(m.grade), ''), 'researcher')
         end as grade
  from public.members m
  where m.email = any (emails);
$$;

revoke all on function public.member_grades_for(text[]) from public;
grant execute on function public.member_grades_for(text[]) to anon, authenticated;
