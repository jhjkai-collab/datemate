-- sessions(만남) 표를 만드는 명령문이에요.
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고 Run 을 누르면 돼요. (한 번만 하면 돼요)
-- "--" 로 시작하는 줄은 설명(주석)이라 실행되지 않아요.

create table if not exists public.sessions (
  -- 만남마다 자동으로 붙는 고유 번호 (예: 3f9c1e2a-...). 링크 공유(6번)에 쓸 거예요.
  id uuid primary key default gen_random_uuid(),
  -- 저장된 시각. 비워 두면 지금 시각이 자동으로 들어가요.
  created_at timestamptz not null default now(),
  -- 만남을 만든 사람의 닉네임 (2~10자)
  host_nickname text not null check (char_length(host_nickname) between 2 and 10),
  -- 만나는 날짜·시간 (timestamptz = 시간대 정보까지 함께 저장)
  meet_at timestamptz not null,
  -- 지역 (예: 강남역)
  area text not null check (char_length(area) between 2 and 20),
  -- 1인 예산 (원). 0 ~ 100000 사이만 허용
  budget_per_person integer not null check (budget_per_person between 0 and 100000),
  -- 고른 것들 (예: {korean,cafe,movie}). text[] = 글자 목록
  tastes text[] not null check (cardinality(tastes) >= 1)
);

-- 앱(anon)이 이 표에 "접근할 권한" 자체를 줘요.
-- 요즘 Supabase 프로젝트는 새 표를 자동으로 열어 주지 않아서, 이 줄이 없으면 "permission denied" 오류가 나요.
-- (수정 update·삭제 delete 권한은 주지 않아요)
grant select, insert on public.sessions to anon;

-- RLS(행 수준 보안): 표를 기본으로 잠가 두고, 아래 규칙(policy)으로 허락한 일만 할 수 있게 해요.
alter table public.sessions enable row level security;

-- 지금은 로그인 없이 닉네임만 쓰니까, 앱(anon)이 만남을 저장(insert)하고 읽을(select) 수 있게 열어 둬요.
-- 수정·삭제는 허락하지 않았어요. 더 단단한 보안은 나중에 보안 단계에서 다뤄요.
create policy "앱에서 만남 저장 허용"
  on public.sessions for insert
  to anon
  with check (true);

create policy "앱에서 만남 읽기 허용"
  on public.sessions for select
  to anon
  using (true);
