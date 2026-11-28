-- 사이트 닉네임 컬럼 (SQL Editor에서 실행)
alter table public.members
  add column if not exists nickname text;

-- 선택: 닉네임 본인만 수정 가능하게 이미 update 정책이 있다면 추가 작업 불필요
