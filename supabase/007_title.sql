-- ✨ 만남 제목 (SQL Editor에 붙여 넣고 Run)
-- 비어 있으면(null) 앱이 "12월 12일 (금) 강남역 만남" 같은 자동 제목을 보여 줘요.

alter table public.sessions add column if not exists title text;
alter table public.sessions drop constraint if exists sessions_title_len;
alter table public.sessions add constraint sessions_title_len
  check (title is null or char_length(title) between 1 and 20);

-- 만들 때 제목을 넣을 수 있고, 만든 사람은 나중에 바꿀 수 있어요. (바꾸기 규칙은 005의 "만든 사람만"이 그대로 지켜요)
grant insert (title) on public.sessions to authenticated;
grant update (title) on public.sessions to authenticated;

-- 초대 미리보기에도 제목을 보여 줘요. 돌려주는 모양이 바뀌어서 지우고 다시 만들어요.
drop function if exists public.get_invite(uuid);
create function public.get_invite(sid uuid)
returns table (title text, host_nickname text, area text, meet_at timestamptz, budget_per_person int, tastes text[])
language sql stable security definer set search_path = public as $$
  select title, host_nickname, area, meet_at, budget_per_person, tastes from sessions where id = sid;
$$;
revoke all on function public.get_invite(uuid) from public, anon;
grant execute on function public.get_invite(uuid) to authenticated;
