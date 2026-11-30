-- 연구소장 회원관리용 RPC (SQL Editor에서 한 번 실행)
-- 호출자 이메일이 linkstyle84@gmail.com 일 때만 동작

create or replace function public.admin_list_members()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := lower(coalesce(auth.jwt() ->> 'email', ''));
  payload jsonb;
begin
  if caller <> 'linkstyle84@gmail.com' then
    raise exception '연구소장만 볼 수 있습니다.';
  end if;

  select coalesce(jsonb_agg(row_to_json(m)::jsonb), '[]'::jsonb)
    into payload
  from (
    select google_sub, email, name, nickname, age14, joined_at, last_seen, grade
    from public.members
    order by joined_at desc nulls last
  ) m;

  return payload;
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
