-- 게시글 목록 비공개 플래그 (선택). 없어도 제목 [비공개] 접두로 목록 숨김이 동작합니다.
alter table public.posts
  add column if not exists is_hidden boolean default false;

comment on column public.posts.is_hidden is 'true면 목록에 노출하지 않음(직접 링크·작성자만)';
