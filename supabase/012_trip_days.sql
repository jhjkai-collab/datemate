-- 012: 몇 박 며칠 만남 + 언제·어디서 고치기
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 Run 하세요. (여러 번 실행해도 괜찮아요)

-- ─────────────────────────────────────────
-- 1) "끝나는 날" 칸
--  - 당일치기는 비워 둬요(null).
--  - 1박 이상이면 마지막 날짜(예: 2026-12-22)를 넣어요. 날짜만 있고 시각은 없어요.
--  - 너무 긴 여행(장난)을 막으려고 최대 13박 14일까지만 허락해요.
-- ─────────────────────────────────────────
alter table public.sessions add column if not exists end_date date;
alter table public.sessions drop constraint if exists sessions_end_date_range;
alter table public.sessions add constraint sessions_end_date_range
  check (
    end_date is null
    or (end_date > (meet_at at time zone 'Asia/Seoul')::date
        and end_date <= (meet_at at time zone 'Asia/Seoul')::date + 13)
  );

-- 만들 때 끝나는 날을 넣을 수 있게
grant insert (end_date) on public.sessions to authenticated;

-- ─────────────────────────────────────────
-- 2) 만든 사람이 만남 화면에서 "언제·어디서"를 고칠 수 있게
--  - 누가 고칠 수 있는지는 005의 "만든 사람만 완료 표시" 규칙(host_user_id = 나)이 그대로 지켜 줘요.
--  - 칸 단위로 허락해서, 다른 칸(만든 사람 등)은 여전히 못 바꿔요.
-- ─────────────────────────────────────────
grant update (meet_at, area, end_date) on public.sessions to authenticated;

-- ─────────────────────────────────────────
-- 3) 초대 미리보기에도 끝나는 날을 보여 줘요
-- ─────────────────────────────────────────
drop function if exists public.get_invite(uuid);
create function public.get_invite(sid uuid)
returns table (title text, host_nickname text, area text, meet_at timestamptz, tastes text[], end_date date)
language sql stable security definer set search_path = public as $$
  select title, host_nickname, area, meet_at, tastes, end_date from sessions where id = sid;
$$;
revoke all on function public.get_invite(uuid) from public, anon;
grant execute on function public.get_invite(uuid) to authenticated;

-- ─────────────────────────────────────────
-- 4) 만나는 날짜를 바꾸면 이미 넣은 일정도 같은 날수만큼 옮겨요 (만든 사람만)
--  - 누가 바꿀 수 있는지는 005의 "만든 사람만 확정" 규칙(is_host)이 지켜 줘요.
-- ─────────────────────────────────────────
grant update (start_at, end_at) on public.plan_slots to authenticated;

-- ─────────────────────────────────────────
-- 5) 일정 종류에 "술(bar)"을 더해요. (예전엔 카페·술이 한 종류라 추천이 섞였어요)
-- ─────────────────────────────────────────
alter table public.plan_slots drop constraint if exists plan_slots_kind_check;
alter table public.plan_slots add constraint plan_slots_kind_check
  check (kind in ('meal', 'cafe', 'bar', 'play'));
