-- 🔒 보안 강화 명령문 (웹 배포 전에 꼭 실행)
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고, 아무것도 선택하지 않은 상태에서 Run 을 누르세요.
-- 여러 번 실행해도 괜찮게 만들어 두었어요.
--
-- 바뀌는 점
--  - 예전: 공개 키만 있으면 누구나 모든 만남을 읽고 고칠 수 있었어요. (anon)
--  - 이제: 앱이 기기마다 "익명 로그인"을 해서 보이지 않는 이름표(auth.uid())를 받아요. (authenticated)
--          만남은 참여한 사람만 보고, 확정·삭제·완료는 만든 사람만 할 수 있어요.
--  - ⚠️ 이 명령문 전에 만든 테스트 만남들은 이름표가 없어서 더 이상 안 보여요. (지워지는 건 아니에요)
--
-- 이 명령문을 실행하기 전에: Authentication → Sign In / Providers → "Allow anonymous sign-ins" 를 켜 주세요.

-- ─────────────────────────────────────────
-- 0) 예전 규칙(정책)을 모두 지우고 권한도 거둬요. 아래에서 새로 만들어요.
-- ─────────────────────────────────────────
do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('sessions', 'participants', 'votes', 'plan_slots', 'slot_picks')
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

revoke all on public.sessions, public.participants, public.plan_slots, public.slot_picks
  from anon, authenticated;
-- votes(예전 👍👎 표)는 이제 안 써요. 표가 있으면 아무도 못 쓰게 잠가요.
do $$
begin
  if to_regclass('public.votes') is not null then
    revoke all on public.votes from anon, authenticated;
    alter table public.votes enable row level security;
  end if;
end $$;

-- ─────────────────────────────────────────
-- 1) 이름표 칸 추가: 누가 만들었는지 / 누가 참여했는지
-- ─────────────────────────────────────────
-- default auth.uid(): 앱이 따로 보내지 않아도 "지금 로그인한 사람"으로 자동으로 채워져요.
alter table public.sessions add column if not exists host_user_id uuid default auth.uid();
alter table public.participants add column if not exists user_id uuid default auth.uid();

-- 한 사람은 한 만남에 한 번만 참여할 수 있어요.
create unique index if not exists participants_session_user
  on public.participants (session_id, user_id);

-- ─────────────────────────────────────────
-- 2) 도우미 함수: "나는 이 만남 참여자인가?", "나는 이 만남을 만든 사람인가?"
-- security definer: 규칙 검사 안에서 다른 표를 볼 때 무한 반복이 생기지 않게, 함수 주인 권한으로 확인해요.
-- ─────────────────────────────────────────
create or replace function public.is_participant(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from participants where session_id = sid and user_id = auth.uid());
$$;

create or replace function public.is_host(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from sessions where id = sid and host_user_id = auth.uid());
$$;

-- 이 고른-장소 줄의 참여자가 "나"이고, 그 칸이 같은 만남에 있는지
create or replace function public.owns_pick(pid uuid, sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from participants p join plan_slots s on s.session_id = p.session_id
    where p.id = pid and s.id = sid and p.user_id = auth.uid()
  );
$$;

create or replace function public.slot_visible(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from plan_slots s where s.id = sid and public.is_participant(s.session_id));
$$;

-- 초대 화면용: 링크(만남 id)를 아는 사람에게만 "참여 전 미리보기" 정보를 조금 보여 줘요.
create or replace function public.get_invite(sid uuid)
returns table (host_nickname text, area text, meet_at timestamptz, budget_per_person int, tastes text[])
language sql stable security definer set search_path = public as $$
  select host_nickname, area, meet_at, budget_per_person, tastes from sessions where id = sid;
$$;

revoke all on function public.is_participant(uuid), public.is_host(uuid), public.owns_pick(uuid, uuid),
  public.slot_visible(uuid), public.get_invite(uuid) from public, anon;
grant execute on function public.is_participant(uuid), public.is_host(uuid), public.owns_pick(uuid, uuid),
  public.slot_visible(uuid), public.get_invite(uuid) to authenticated;

-- ─────────────────────────────────────────
-- 3) sessions(만남)
-- ─────────────────────────────────────────
grant select on public.sessions to authenticated;
grant insert (host_nickname, meet_at, area, budget_per_person, tastes) on public.sessions to authenticated;
grant update (completed_at) on public.sessions to authenticated;
alter table public.sessions enable row level security;

create policy "참여자만 만남 보기" on public.sessions for select to authenticated
  using (host_user_id = auth.uid() or public.is_participant(id));
create policy "내 이름으로만 만남 만들기" on public.sessions for insert to authenticated
  with check (host_user_id = auth.uid());
create policy "만든 사람만 완료 표시" on public.sessions for update to authenticated
  using (host_user_id = auth.uid()) with check (host_user_id = auth.uid());

-- ─────────────────────────────────────────
-- 4) participants(참여자)
-- ─────────────────────────────────────────
grant select on public.participants to authenticated;
grant insert (session_id, nickname) on public.participants to authenticated;
alter table public.participants enable row level security;

create policy "참여자끼리 보기" on public.participants for select to authenticated
  using (user_id = auth.uid() or public.is_participant(session_id));
create policy "나만 나를 참여시키기" on public.participants for insert to authenticated
  with check (user_id = auth.uid());

-- ─────────────────────────────────────────
-- 5) plan_slots(일정 칸)
-- ─────────────────────────────────────────
grant select, delete on public.plan_slots to authenticated;
grant insert (session_id, start_at, end_at, kind) on public.plan_slots to authenticated;
grant update (confirmed_place_id, confirmed_place_name, confirmed_place_address, confirmed_place_url,
  confirmed_x, confirmed_y) on public.plan_slots to authenticated;
alter table public.plan_slots enable row level security;

create policy "참여자만 일정 보기" on public.plan_slots for select to authenticated
  using (public.is_participant(session_id));
create policy "참여자만 일정 넣기" on public.plan_slots for insert to authenticated
  with check (public.is_participant(session_id));
create policy "만든 사람만 확정" on public.plan_slots for update to authenticated
  using (public.is_host(session_id)) with check (public.is_host(session_id));
create policy "만든 사람만 일정 삭제" on public.plan_slots for delete to authenticated
  using (public.is_host(session_id));

-- 이상한 값 막기: 한 칸은 12시간 이하, 확정 주소는 카카오맵 주소만, 글자 길이 제한
-- (not valid: 이미 있는 줄은 검사하지 않고, 앞으로 들어오는 줄만 검사해요)
alter table public.plan_slots drop constraint if exists plan_slots_sane;
alter table public.plan_slots add constraint plan_slots_sane check (
  end_at - start_at <= interval '12 hours'
  and (confirmed_place_url is null or confirmed_place_url ~ '^https?://place\.map\.kakao\.com/[0-9]+$')
  and coalesce(length(confirmed_place_name), 0) <= 100
  and coalesce(length(confirmed_place_address), 0) <= 200
  and coalesce(length(confirmed_place_id), 0) <= 30
) not valid;

-- 한 만남에 일정 칸은 최대 48개까지 (장난으로 수천 개 만드는 것 막기)
create or replace function public.limit_slots() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select count(*) from plan_slots where session_id = new.session_id) >= 48 then
    raise exception '일정 칸이 너무 많아요';
  end if;
  return new;
end $$;
drop trigger if exists limit_slots on public.plan_slots;
create trigger limit_slots before insert on public.plan_slots
  for each row execute function public.limit_slots();

-- ─────────────────────────────────────────
-- 6) slot_picks(각자 고른 장소)
-- ─────────────────────────────────────────
grant select, insert, update, delete on public.slot_picks to authenticated;
alter table public.slot_picks enable row level security;

create policy "참여자만 고른 것 보기" on public.slot_picks for select to authenticated
  using (public.slot_visible(slot_id));
create policy "내 것만 고르기" on public.slot_picks for insert to authenticated
  with check (public.owns_pick(participant_id, slot_id));
create policy "내 것만 바꾸기" on public.slot_picks for update to authenticated
  using (public.owns_pick(participant_id, slot_id)) with check (public.owns_pick(participant_id, slot_id));
create policy "내 것만 지우기" on public.slot_picks for delete to authenticated
  using (public.owns_pick(participant_id, slot_id));

alter table public.slot_picks drop constraint if exists slot_picks_sane;
alter table public.slot_picks add constraint slot_picks_sane check (
  place_url ~ '^https?://place\.map\.kakao\.com/[0-9]+$'
  and length(place_name) <= 100
  and length(place_address) <= 200
  and length(place_id) <= 30
) not valid;

-- ─────────────────────────────────────────
-- 7) 카카오 검색 횟수 제한 (서버 함수 kakao-search가 불러요)
--  - 한 사람: 1분에 120번까지 (만남 화면 하나 열 때 검색이 여러 번 일어나서 넉넉하게)
--  - 전체: 하루 30,000번까지 (카카오 무료 사용량 지키기)
-- ─────────────────────────────────────────
create table if not exists public.kakao_usage (
  bucket text not null, -- 'u:사람id' 또는 'all'
  window_start timestamptz not null, -- 1분 또는 하루 단위의 시작 시각
  count int not null default 0,
  primary key (bucket, window_start)
);
alter table public.kakao_usage enable row level security; -- 규칙이 없으니 앱에서는 아예 못 봐요
revoke all on public.kakao_usage from anon, authenticated;

create or replace function public.kakao_quota_ok() returns boolean
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  n_user int;
  n_all int;
begin
  if uid is null then return false; end if;
  insert into kakao_usage (bucket, window_start, count) values ('u:' || uid, date_trunc('minute', now()), 1)
    on conflict (bucket, window_start) do update set count = kakao_usage.count + 1
    returning count into n_user;
  insert into kakao_usage (bucket, window_start, count) values ('all', date_trunc('day', now()), 1)
    on conflict (bucket, window_start) do update set count = kakao_usage.count + 1
    returning count into n_all;
  -- 가끔(100번에 1번) 오래된 기록을 청소해요
  if random() < 0.01 then
    delete from kakao_usage where window_start < now() - interval '2 days';
  end if;
  return n_user <= 120 and n_all <= 30000;
end $$;

revoke all on function public.kakao_quota_ok() from public, anon;
grant execute on function public.kakao_quota_ok() to authenticated;
