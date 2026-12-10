-- 015: 보안 점검(직접 공격해 보기)에서 뚫린 곳 막기
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 Run 하세요. (여러 번 실행해도 괜찮아요)
--
-- 막는 것
--  B1·B2  닉네임에 보이지 않는 글자·HTML → 한글·영문·숫자 2~10자만 (앱 규칙과 같게)
--  B3     만남의 지역·제목에 줄바꿈·보이지 않는 글자, 없는 취향 값
--  B4~B6  아주 먼 미래·과거 일정 (화면 칸이 수백만 개가 돼서 앱이 멈춰요)
--  B7     좌표에 NaN·무한대
--  C1     방장이 친구와 같은 닉네임으로 바꾸면 친구가 방장처럼 보이던 문제
--  추가   한 만남에 참여자 20명까지, 장소 검색은 한 사람이 하루 2000번까지
--
-- 왜 "트리거"로 막나요?
--   검사 규칙(check)을 새로 걸면, 예전에 저장된 줄을 고칠 때도 다시 검사해서 예전 만남이 갑자기
--   안 고쳐질 수 있어요. 트리거는 "그 칸을 새로 넣거나 바꿀 때만" 검사하게 만들 수 있어요.

-- ─────────────────────────────────────────
-- 1) 닉네임: 한글·영문·숫자 2~10자 (참여할 때, 만남 만들 때)
create or replace function public.check_nickname(name text) returns void
language plpgsql immutable as $$
begin
  if name is null or name !~ '^[가-힣a-zA-Z0-9]{2,10}$' then
    raise exception '닉네임은 한글·영문·숫자 2~10자만 쓸 수 있어요' using errcode = '23514';
  end if;
end $$;

create or replace function public.guard_participant_nickname() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.nickname is distinct from old.nickname then
    perform public.check_nickname(new.nickname);
  end if;
  return new;
end $$;
drop trigger if exists guard_participant_nickname on public.participants;
create trigger guard_participant_nickname before insert or update on public.participants
  for each row execute function public.guard_participant_nickname();

-- ─────────────────────────────────────────
-- 2) 만남: 닉네임·지역·제목·취향 검사
create or replace function public.guard_session_values() returns trigger
language plpgsql as $$
declare
  -- 줄바꿈 같은 조종 문자 + 보이지 않는 글자(폭 0 공백, 글자 방향 뒤집기 등)
  bad text := '[\u0000-\u001f\u007f​-‏‪-‮⁠-⁤﻿]';
  -- 앱이 지금까지 써 온 취향 값 전부 (예전 값도 남겨 둬요. 예전 만남을 고칠 수 있게)
  allowed text[] := array['korean','western','chinese','japanese','food_etc','etc','cafe','bar',
    'movie','exhibition','game','karaoke','activity','outdoor','shopping','workshop','healing',
    'board_game','escape_room','indoor','park','pc_bang','play_etc'];
begin
  if tg_op = 'INSERT' or new.host_nickname is distinct from old.host_nickname then
    perform public.check_nickname(new.host_nickname);
  end if;
  if (tg_op = 'INSERT' or new.area is distinct from old.area) and new.area ~ bad then
    raise exception '지역에 쓸 수 없는 글자가 있어요' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.title is distinct from old.title) and new.title ~ bad then
    raise exception '제목에 쓸 수 없는 글자가 있어요' using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.tastes is distinct from old.tastes)
     and (cardinality(new.tastes) not between 1 and 20 or not (new.tastes <@ allowed)) then
    raise exception '고를 수 없는 취향이 있어요' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists guard_session_values on public.sessions;
create trigger guard_session_values before insert or update on public.sessions
  for each row execute function public.guard_session_values();

-- ─────────────────────────────────────────
-- 3) 일정 시간: 만남 기간 근처만 (첫날 하루 전 ~ 마지막 날 이틀 뒤)
--    넉넉하게 잡은 이유: 날짜를 바꾸거나 기간을 줄였을 때 남아 있는 일정도 옮길 수 있게요.
create or replace function public.guard_slot_time() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_day date;
  last_day date;
begin
  if tg_op = 'UPDATE' and new.start_at = old.start_at and new.end_at = old.end_at then
    return new; -- 시간을 안 바꾸면 검사할 필요가 없어요 (확정만 바꾸는 경우 등)
  end if;
  select (meet_at at time zone 'Asia/Seoul')::date,
         coalesce(end_date, (meet_at at time zone 'Asia/Seoul')::date)
    into first_day, last_day
    from sessions where id = new.session_id;
  if new.start_at < ((first_day - 1)::timestamp at time zone 'Asia/Seoul')
     or new.end_at > ((last_day + 3)::timestamp at time zone 'Asia/Seoul') then
    raise exception '만남 기간에서 너무 먼 시간이에요' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists guard_slot_time on public.plan_slots;
create trigger guard_slot_time before insert or update on public.plan_slots
  for each row execute function public.guard_slot_time();

-- ─────────────────────────────────────────
-- 4) 좌표: 진짜 숫자만 (NaN·무한대 막기). NaN은 어떤 범위에도 안 들어가서 between으로 걸러져요.
alter table public.slot_picks drop constraint if exists slot_picks_coords;
alter table public.slot_picks add constraint slot_picks_coords check (
  (x is null or x between -180 and 180) and (y is null or y between -90 and 90)
) not valid;
alter table public.plan_slots drop constraint if exists plan_slots_coords;
alter table public.plan_slots add constraint plan_slots_coords check (
  (confirmed_x is null or confirmed_x between -180 and 180)
  and (confirmed_y is null or confirmed_y between -90 and 90)
) not valid;
alter table public.favorites drop constraint if exists favorites_coords;
alter table public.favorites add constraint favorites_coords check (
  (x is null or x between -180 and 180) and (y is null or y between -90 and 90)
) not valid;

-- ─────────────────────────────────────────
-- 5) 한 만남에 참여자 20명까지 (가짜 사용자로 도배 막기) + 하루 참여 50번 (원래 규칙)
create or replace function public.limit_joins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from participants
      where user_id = auth.uid() and created_at > now() - interval '24 hours') >= 50 then
    raise exception '오늘은 만남 참여를 너무 많이 했어요. 내일 다시 해 주세요.';
  end if;
  if (select count(*) from participants where session_id = new.session_id) >= 20 then
    raise exception '이 만남은 인원이 꽉 찼어요 (최대 20명)';
  end if;
  return new;
end $$;

-- ─────────────────────────────────────────
-- 6) 닉네임 바꾸기: 그 만남에 같은 닉네임이 있으면 그 만남의 방장 이름도 그대로 둬요 (C1)
create or replace function public.rename_me(new_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인 표가 없어요'; end if;
  if new_name !~ '^[가-힣a-zA-Z0-9]{2,10}$' then raise exception '닉네임 규칙에 맞지 않아요'; end if;
  update participants p set nickname = new_name
    where p.user_id = auth.uid()
      and not exists (
        select 1 from participants q
        where q.session_id = p.session_id and q.nickname = new_name and q.id <> p.id
      );
  update sessions s set host_nickname = new_name
    where s.host_user_id = auth.uid()
      and not exists (
        select 1 from participants q
        where q.session_id = s.id and q.nickname = new_name and q.user_id <> auth.uid()
      );
end $$;
revoke all on function public.rename_me(text) from public, anon;
grant execute on function public.rename_me(text) to authenticated;

-- ─────────────────────────────────────────
-- 7) 장소 검색: 한 사람이 하루 2000번까지 (원래: 1분 120번, 전체 하루 30000번)
create or replace function public.kakao_quota_ok() returns boolean
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  n_user int;
  n_day int;
  n_all int;
begin
  if uid is null then return false; end if;
  insert into kakao_usage (bucket, window_start, count) values ('u:' || uid, date_trunc('minute', now()), 1)
    on conflict (bucket, window_start) do update set count = kakao_usage.count + 1
    returning count into n_user;
  insert into kakao_usage (bucket, window_start, count) values ('d:' || uid, date_trunc('day', now()), 1)
    on conflict (bucket, window_start) do update set count = kakao_usage.count + 1
    returning count into n_day;
  insert into kakao_usage (bucket, window_start, count) values ('all', date_trunc('day', now()), 1)
    on conflict (bucket, window_start) do update set count = kakao_usage.count + 1
    returning count into n_all;
  if random() < 0.01 then
    delete from kakao_usage where window_start < now() - interval '2 days';
  end if;
  return n_user <= 120 and n_day <= 2000 and n_all <= 30000;
end $$;
revoke all on function public.kakao_quota_ok() from public, anon;
grant execute on function public.kakao_quota_ok() to authenticated;
