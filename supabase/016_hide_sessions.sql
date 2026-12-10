-- 016: 목록에서 지운 만남을 "계정에" 기억하기
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 Run 하세요. (여러 번 실행해도 괜찮아요)
--
-- 왜? 예전엔 "지운 만남" 목록을 그 폰(브라우저)에만 적어 뒀어요.
-- 그래서 다른 폰·컴퓨터·카카오톡 안 브라우저에서 열면, 데이터베이스에서 내 만남을 다시 찾아오면서
-- 지운 만남이 또 나타났어요. 이제 지웠다는 표시를 내 참여 기록(participants)에 같이 남겨요.

-- 1) 참여 기록에 "목록에서 지운 시각" 칸 추가 (비어 있으면 = 안 지움)
alter table public.participants add column if not exists hidden_at timestamptz;

-- 2) 내 참여 기록에만 "지움" 표시하기 (남의 기록은 못 건드려요)
create or replace function public.hide_session(sid uuid) returns void
language sql security definer set search_path = public as $$
  update participants set hidden_at = now()
  where session_id = sid and user_id = auth.uid();
$$;
revoke all on function public.hide_session(uuid) from public, anon;
grant execute on function public.hide_session(uuid) to authenticated;
