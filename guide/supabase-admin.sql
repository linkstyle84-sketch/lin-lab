-- 연구소장 회원관리용 RPC (SQL Editor에서 한 번 실행 / 재실행 OK)
-- 호출자 이메일이 linkstyle84@gmail.com 일 때만 동작

-- grade 컬럼 없으면 추가
alter table public.members
  add column if not exists grade text default 'researcher';

alter table public.members
  add column if not exists nickname text;

-- 기존 jsonb 함수가 있으면 교체: 행 집합으로 반환 (JS에서 배열로 받음)
drop function if exists public.admin_list_members();

create or replace function public.admin_list_members()
returns table (
  google_sub text,
  email text,
  name text,
  nickname text,
  age14 boolean,
  joined_at timestamptz,
  last_seen timestamptz,
  grade text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if caller <> 'linkstyle84@gmail.com' then
    raise exception '연구소장만 볼 수 있습니다.';
  end if;

  return query
  select
    m.google_sub::text,
    m.email::text,
    m.name::text,
    m.nickname::text,
    coalesce(m.age14, false),
    m.joined_at,
    m.last_seen,
    coalesce(nullif(trim(m.grade), ''), 'researcher')::text
  from public.members m
  order by m.joined_at desc nulls last;
end;
$$;

create or replace function public.admin_set_member_grade(target_email text, next_grade text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := lower(coalesce(auth.jwt() ->> 'email', ''));
  email_norm text := lower(trim(coalesce(target_email, '')));
  grade_norm text := lower(trim(coalesce(next_grade, '')));
  updated public.members%rowtype;
begin
  if caller <> 'linkstyle84@gmail.com' then
    raise exception '연구소장만 등급을 변경할 수 있습니다.';
  end if;
  if email_norm = '' then
    raise exception '회원 이메일이 없습니다.';
  end if;
  if email_norm = 'linkstyle84@gmail.com' then
    raise exception '연구소장 계정 등급은 변경할 수 없습니다.';
  end if;
  if grade_norm not in ('researcher', 'junior', 'associate', 'principal', 'chief') then
    raise exception '부여 가능한 등급이 아닙니다.';
  end if;

  update public.members
     set grade = grade_norm
   where lower(email) = email_norm
   returning * into updated;

  if updated.email is null then
    raise exception '회원을 찾지 못했습니다.';
  end if;

  return jsonb_build_object('email', updated.email, 'grade', updated.grade);
end;
$$;

create or replace function public.admin_remove_member(target_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := lower(coalesce(auth.jwt() ->> 'email', ''));
  key_norm text := lower(trim(coalesce(target_key, '')));
begin
  if caller <> 'linkstyle84@gmail.com' then
    raise exception '연구소장만 삭제할 수 있습니다.';
  end if;
  if key_norm = '' then
    raise exception '삭제 대상이 없습니다.';
  end if;
  if key_norm = 'linkstyle84@gmail.com' then
    raise exception '연구소장 계정은 삭제할 수 없습니다.';
  end if;

  delete from public.members
  where lower(email) = key_norm
     or lower(coalesce(google_sub, '')) = key_norm;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.admin_list_members() from public;
revoke all on function public.admin_set_member_grade(text, text) from public;
revoke all on function public.admin_remove_member(text) from public;

grant execute on function public.admin_list_members() to authenticated;
grant execute on function public.admin_set_member_grade(text, text) to authenticated;
grant execute on function public.admin_remove_member(text) to authenticated;

-- 연구소장이 members 전체를 직접 select 할 수 있게 (RPC 백업)
do $$
begin
  create policy "members_director_select"
    on public.members
    for select
    to authenticated
    using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'linkstyle84@gmail.com');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy "members_director_update"
    on public.members
    for update
    to authenticated
    using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'linkstyle84@gmail.com')
    with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'linkstyle84@gmail.com');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy "members_director_delete"
    on public.members
    for delete
    to authenticated
    using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'linkstyle84@gmail.com');
exception
  when duplicate_object then null;
end $$;
