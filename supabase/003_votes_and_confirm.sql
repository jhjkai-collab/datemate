-- 투표(7·8번)와 최종 확정(9번)에 필요한 표와 칸을 만드는 명령문이에요.
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고, 아무것도 선택하지 않은 상태에서 Run 을 누르세요.
-- 여러 번 실행해도 오류가 나지 않게 만들어 두었어요.

-- ─────────────────────────────────────────
-- 1) votes(투표) 표
-- ─────────────────────────────────────────
create table if not exists public.votes (
  -- 어느 만남의 투표인지 (만남이 지워지면 투표도 같이 지워져요)
  session_id uuid not null references public.sessions(id) on delete cascade,
  -- 누가 투표했는지 (참여자 표와 연결)
  participant_id uuid not null references public.participants(id) on delete cascade,
  -- 어느 장소에 투표했는지 (카카오 장소 id. 카카오 규칙상 장소 정보 자체는 저장하지 않고 id만 저장해요)
  place_id text not null,
  -- 1 = 👍 좋아요, 0 = 🤔 애매해요, -1 = 👎 싫어요
  value smallint not null,
  -- 마지막으로 투표한 시각
  updated_at timestamptz not null default now(),
  -- 한 사람은 한 장소에 투표 하나만. 다시 누르면 새 줄이 생기지 않고 "덮어쓰기"돼요.
  primary key (participant_id, place_id)
);

-- 투표 값은 1, 0, -1 셋 중 하나만 허용해요.
-- (이 명령문을 예전에 실행했다면 옛 규칙(1, -1)이 남아 있을 수 있어서, 지우고 새로 만들어요)
alter table public.votes drop constraint if exists votes_value_check;
alter table public.votes add constraint votes_value_check check (value in (1, 0, -1));

-- 앱(anon)이 투표를 보고(select), 새로 하고(insert), 바꿀(update) 수 있는 권한
grant select, insert, update on public.votes to anon;

alter table public.votes enable row level security;

drop policy if exists "앱에서 투표 보기 허용" on public.votes;
create policy "앱에서 투표 보기 허용" on public.votes for select to anon using (true);

drop policy if exists "앱에서 투표하기 허용" on public.votes;
create policy "앱에서 투표하기 허용" on public.votes for insert to anon with check (true);

drop policy if exists "앱에서 투표 바꾸기 허용" on public.votes;
create policy "앱에서 투표 바꾸기 허용" on public.votes for update to anon using (true) with check (true);

-- ─────────────────────────────────────────
-- 2) sessions 표에 "최종 확정한 장소" 칸 추가 (9번)
-- ─────────────────────────────────────────
-- add column if not exists: 칸이 없을 때만 새로 만들어요.
alter table public.sessions add column if not exists confirmed_place_id text;
alter table public.sessions add column if not exists confirmed_place_name text;
alter table public.sessions add column if not exists confirmed_place_address text;
alter table public.sessions add column if not exists confirmed_place_url text;
alter table public.sessions add column if not exists confirmed_at timestamptz;

-- 앱은 이 "확정" 칸들만 바꿀 수 있어요. 날짜·지역 같은 다른 칸은 못 바꿔요.
grant update (confirmed_place_id, confirmed_place_name, confirmed_place_address, confirmed_place_url, confirmed_at)
  on public.sessions to anon;

drop policy if exists "앱에서 장소 확정 허용" on public.sessions;
create policy "앱에서 장소 확정 허용" on public.sessions for update to anon using (true) with check (true);
