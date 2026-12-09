-- 🧹 정리 + 🔒 횟수 제한 + ⚡ 실시간 (SQL Editor에 붙여 넣고 Run)
-- 여러 번 실행해도 괜찮아요.

-- ─────────────────────────────────────────
-- 1) 안 쓰는 데이터 정리
-- ─────────────────────────────────────────
-- 예전 👍👎 투표 표 (지금은 각자 고르기로 바뀌어서 안 써요)
drop table if exists public.votes;
-- 예전 "만남 하나에 장소 하나 확정" 칸들 (지금은 일정 칸마다 확정해요)
alter table public.sessions drop column if exists confirmed_place_id;
alter table public.sessions drop column if exists confirmed_place_name;
alter table public.sessions drop column if exists confirmed_place_address;
alter table public.sessions drop column if exists confirmed_place_url;
alter table public.sessions drop column if exists confirmed_at;

-- 1인 예산: 화면에서 뺐어요. 초대 미리보기 함수가 이 칸을 쓰고 있어서 함수를 먼저 지워요.
drop function if exists public.get_invite(uuid);
alter table public.sessions drop column if exists budget_per_person;

-- 초대 미리보기 다시 만들기 (예산 없이)
create function public.get_invite(sid uuid)
returns table (title text, host_nickname text, area text, meet_at timestamptz, tastes text[])
language sql stable security definer set search_path = public as $$
  select title, host_nickname, area, meet_at, tastes from sessions where id = sid;
$$;
revoke all on function public.get_invite(uuid) from public, anon;
grant execute on function public.get_invite(uuid) to authenticated;

-- ─────────────────────────────────────────
-- 2) 횟수 제한 (장난으로 무한정 만드는 것 막기)
--  - 만남 만들기: 한 사람이 하루(24시간)에 20개까지
--  - 만남 참여: 한 사람이 하루에 50번까지
-- ─────────────────────────────────────────
create index if not exists sessions_host_created on public.sessions (host_user_id, created_at);
create index if not exists participants_user_created on public.participants (user_id, created_at);

create or replace function public.limit_sessions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from sessions
      where host_user_id = auth.uid() and created_at > now() - interval '24 hours') >= 20 then
    raise exception '오늘은 만남을 너무 많이 만들었어요. 내일 다시 해 주세요.';
  end if;
  return new;
end $$;
drop trigger if exists limit_sessions on public.sessions;
create trigger limit_sessions before insert on public.sessions
  for each row execute function public.limit_sessions();

create or replace function public.limit_joins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from participants
      where user_id = auth.uid() and created_at > now() - interval '24 hours') >= 50 then
    raise exception '오늘은 만남 참여를 너무 많이 했어요. 내일 다시 해 주세요.';
  end if;
  return new;
end $$;
drop trigger if exists limit_joins on public.participants;
create trigger limit_joins before insert on public.participants
  for each row execute function public.limit_joins();

-- ─────────────────────────────────────────
-- 3) 실시간 반영: 이 표들이 바뀌면 앱에 바로 알려 줘요 (Supabase Realtime)
-- 보안 규칙(RLS)이 그대로 적용돼서, 참여한 만남의 변화만 받아요.
-- ─────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['sessions', 'participants', 'plan_slots', 'slot_picks'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
