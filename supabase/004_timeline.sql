-- 타임라인 일정에 필요한 표를 만드는 명령문이에요.
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고, 아무것도 선택하지 않은 상태에서 Run 을 누르세요.
-- 여러 번 실행해도 오류가 나지 않게 만들어 두었어요.

-- ─────────────────────────────────────────
-- 1) plan_slots(일정 칸) 표: "13:00~15:00 놀거리" 같은 칸 하나가 한 줄이에요.
-- ─────────────────────────────────────────
create table if not exists public.plan_slots (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  start_at timestamptz not null, -- 시작 시각
  end_at timestamptz not null, -- 끝 시각
  kind text not null check (kind in ('meal', 'cafe', 'play')), -- 밥 / 카페·술 / 놀거리
  -- 만든 사람이 "확정"한 장소. 확정 전이면 비어 있어요(null).
  confirmed_place_id text,
  confirmed_place_name text,
  confirmed_place_address text,
  confirmed_place_url text,
  confirmed_x double precision, -- 경도 (이동 시간 계산용)
  confirmed_y double precision, -- 위도
  check (end_at > start_at) -- 끝이 시작보다 늦어야 해요
);

grant select, insert, update, delete on public.plan_slots to anon;
alter table public.plan_slots enable row level security;

drop policy if exists "앱에서 일정 보기" on public.plan_slots;
create policy "앱에서 일정 보기" on public.plan_slots for select to anon using (true);
drop policy if exists "앱에서 일정 넣기" on public.plan_slots;
create policy "앱에서 일정 넣기" on public.plan_slots for insert to anon with check (true);
drop policy if exists "앱에서 일정 바꾸기" on public.plan_slots;
create policy "앱에서 일정 바꾸기" on public.plan_slots for update to anon using (true) with check (true);
drop policy if exists "앱에서 일정 지우기" on public.plan_slots;
create policy "앱에서 일정 지우기" on public.plan_slots for delete to anon using (true);

-- ─────────────────────────────────────────
-- 2) slot_picks(각자 고른 장소) 표: 한 사람은 한 칸에 장소 하나만 골라요. 다시 고르면 덮어써요.
-- ─────────────────────────────────────────
create table if not exists public.slot_picks (
  slot_id uuid not null references public.plan_slots(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  place_id text not null,
  place_name text not null,
  place_address text not null default '',
  place_url text not null default '',
  x double precision,
  y double precision,
  updated_at timestamptz not null default now(),
  primary key (slot_id, participant_id)
);

grant select, insert, update, delete on public.slot_picks to anon;
alter table public.slot_picks enable row level security;

drop policy if exists "앱에서 고른 장소 보기" on public.slot_picks;
create policy "앱에서 고른 장소 보기" on public.slot_picks for select to anon using (true);
drop policy if exists "앱에서 장소 고르기" on public.slot_picks;
create policy "앱에서 장소 고르기" on public.slot_picks for insert to anon with check (true);
drop policy if exists "앱에서 고른 장소 바꾸기" on public.slot_picks;
create policy "앱에서 고른 장소 바꾸기" on public.slot_picks for update to anon using (true) with check (true);
drop policy if exists "앱에서 고른 장소 지우기" on public.slot_picks;
create policy "앱에서 고른 장소 지우기" on public.slot_picks for delete to anon using (true);

-- ─────────────────────────────────────────
-- 3) sessions 표에 "일정 완료" 칸 추가. 완료 전까지는 타임라인이 계속 아래로 늘어나요.
-- ─────────────────────────────────────────
alter table public.sessions add column if not exists completed_at timestamptz;

grant update (completed_at) on public.sessions to anon;

drop policy if exists "앱에서 일정 완료 표시" on public.sessions;
create policy "앱에서 일정 완료 표시" on public.sessions for update to anon using (true) with check (true);
