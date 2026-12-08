-- participants(참여자) 표를 만드는 명령문이에요. (6번 기능)
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고, 아무것도 선택하지 않은 상태에서 Run 을 누르세요.

create table if not exists public.participants (
  -- 참여자마다 붙는 고유 번호. 7번 투표에서 "누가 투표했는지" 구별할 때 써요.
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- 어느 만남에 참여했는지. references: sessions 표의 id를 가리킨다는 뜻 (두 표를 연결)
  -- on delete cascade: 만남이 지워지면 그 만남의 참여자도 같이 지워져요.
  session_id uuid not null references public.sessions(id) on delete cascade,
  -- 참여자 닉네임 (2~10자)
  nickname text not null check (char_length(nickname) between 2 and 10),
  -- 같은 만남 안에서 닉네임이 겹치지 않게 해요.
  unique (session_id, nickname)
);

-- 앱(anon)이 이 표에 들어갈 권한. (요즘 Supabase는 이게 없으면 permission denied 오류가 나요)
grant select, insert on public.participants to anon;

-- 표를 잠그고, 아래 규칙으로 허락한 일만 할 수 있게 해요.
alter table public.participants enable row level security;

-- 여러 번 실행해도 오류가 안 나게, 같은 이름의 규칙이 있으면 먼저 지워요.
drop policy if exists "앱에서 참여하기 허용" on public.participants;
create policy "앱에서 참여하기 허용"
  on public.participants for insert
  to anon
  with check (true);

drop policy if exists "앱에서 참여자 보기 허용" on public.participants;
create policy "앱에서 참여자 보기 허용"
  on public.participants for select
  to anon
  using (true);
