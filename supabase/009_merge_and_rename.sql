-- 🔀 로그인 전 기록 합치기 + ✏️ 닉네임 바꾸기 (SQL Editor에 붙여 넣고 Run)
-- 여러 번 실행해도 괜찮아요.

-- ─────────────────────────────────────────
-- 1) 로그인 전 기록 합치기
-- 로그인 안 한 채로(보이지 않는 이름표) 만든 만남을, 카카오로 로그인한 계정으로 옮겨요.
-- 순서: ① 로그인 전에 "합치기 표(ticket)"를 받아 폰에 적어 둠 → ② 카카오 로그인
--       → ③ 새 계정으로 그 표를 내면, 예전 이름표의 만남이 새 계정으로 옮겨져요.
-- 표는 받은 사람만 알고, 30분 안에 한 번만 쓸 수 있어요.
-- ─────────────────────────────────────────
create table if not exists public.merge_tickets (
  ticket uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.merge_tickets enable row level security;  -- 앱에서 직접은 못 읽어요
revoke all on public.merge_tickets from anon, authenticated;

-- ① 합치기 표 받기 (지금 이름표 기준)
create or replace function public.create_merge_ticket() returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception '로그인 표가 없어요'; end if;
  -- 내 예전 표와 오래된 표는 정리해요
  delete from merge_tickets where user_id = auth.uid() or created_at < now() - interval '1 hour';
  insert into merge_tickets (user_id) values (auth.uid()) returning ticket into t;
  return t;
end $$;

-- ③ 표를 내고 기록 옮기기. 옮긴 줄 수를 돌려줘요.
create or replace function public.redeem_merge_ticket(t uuid) returns int
language plpgsql security definer set search_path = public as $$
declare old_id uuid; moved int := 0; n int;
begin
  delete from merge_tickets where ticket = t and created_at > now() - interval '30 minutes'
    returning user_id into old_id;
  if old_id is null or old_id = auth.uid() then return 0; end if;
  -- 안전장치: "로그인 안 한 이름표"의 기록만 옮겨요. (다른 카카오 계정 기록은 절대 못 가져가요)
  if not exists (select 1 from auth.users where id = old_id and is_anonymous) then return 0; end if;

  update sessions set host_user_id = auth.uid() where host_user_id = old_id;
  get diagnostics n = row_count; moved := moved + n;
  -- 같은 만남에 두 이름표가 모두 참여했으면 그 만남은 건너뛰어요 (한 사람이 두 번 참여할 수 없어서)
  update participants p set user_id = auth.uid()
    where p.user_id = old_id
      and not exists (
        select 1 from participants q where q.session_id = p.session_id and q.user_id = auth.uid()
      );
  get diagnostics n = row_count; moved := moved + n;
  return moved;
end $$;

-- ─────────────────────────────────────────
-- 2) 닉네임 바꾸기: 내가 참여한 모든 만남의 닉네임도 같이 바꿔요.
-- (그 만남에 같은 닉네임을 쓰는 다른 사람이 있으면 그 만남만 그대로 둬요)
-- ─────────────────────────────────────────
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
  update sessions set host_nickname = new_name where host_user_id = auth.uid();
end $$;

revoke all on function public.create_merge_ticket(), public.redeem_merge_ticket(uuid),
  public.rename_me(text) from public, anon;
grant execute on function public.create_merge_ticket(), public.redeem_merge_ticket(uuid),
  public.rename_me(text) to authenticated;
