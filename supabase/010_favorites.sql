-- ❤️ 저장한 장소 (SQL Editor에 붙여 넣고 Run). 여러 번 실행해도 괜찮아요.
-- 장소 카드의 하트를 누르면 여기에 저장돼요. 내 것만 보이고, 카카오로 로그인하면 다른 폰에서도 보여요.

create table if not exists public.favorites (
  user_id uuid not null default auth.uid(),          -- 누구의 저장인지 (자동으로 나)
  place_id text not null,                             -- 카카오 장소 번호
  name text not null,
  category text not null default '',
  address text not null default '',
  place_url text not null,                            -- 카카오맵 주소
  taste_id text not null default '',                  -- 어떤 취향으로 찾은 곳인지 (밥/카페/놀거리 나누기용)
  x double precision,                                 -- 경도
  y double precision,                                 -- 위도
  created_at timestamptz not null default now(),
  primary key (user_id, place_id),                    -- 같은 장소는 한 번만 저장돼요
  -- 이상한 값이 못 들어오게 막는 규칙
  constraint favorites_values check (
    length(place_id) between 1 and 30
    and length(name) between 1 and 100
    and length(category) <= 100
    and length(address) <= 200
    and length(taste_id) <= 20
    and place_url ~ '^https?://place\.map\.kakao\.com/[0-9]+$'
  )
);

-- 보안 규칙: 내 것만 보고, 넣고, 지울 수 있어요
alter table public.favorites enable row level security;
revoke all on public.favorites from anon, authenticated;
grant select, delete on public.favorites to authenticated;
grant insert (place_id, name, category, address, place_url, taste_id, x, y) on public.favorites to authenticated;

drop policy if exists "내 저장만 보기" on public.favorites;
drop policy if exists "내 이름으로만 저장" on public.favorites;
drop policy if exists "내 저장만 지우기" on public.favorites;
create policy "내 저장만 보기" on public.favorites for select to authenticated using (user_id = auth.uid());
create policy "내 이름으로만 저장" on public.favorites for insert to authenticated with check (user_id = auth.uid());
create policy "내 저장만 지우기" on public.favorites for delete to authenticated using (user_id = auth.uid());

-- 한 사람당 300곳까지 (장난으로 무한정 저장하는 것 막기)
create or replace function public.limit_favorites() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from favorites where user_id = auth.uid()) >= 300 then
    raise exception '저장한 장소가 너무 많아요. 안 쓰는 곳을 지워 주세요.';
  end if;
  return new;
end $$;
drop trigger if exists limit_favorites on public.favorites;
create trigger limit_favorites before insert on public.favorites
  for each row execute function public.limit_favorites();

-- 로그인 전 기록 합치기(009)에 "저장한 장소"도 같이 옮기도록 다시 만들어요
create or replace function public.redeem_merge_ticket(t uuid) returns int
language plpgsql security definer set search_path = public as $$
declare old_id uuid; moved int := 0; n int;
begin
  delete from merge_tickets where ticket = t and created_at > now() - interval '30 minutes'
    returning user_id into old_id;
  if old_id is null or old_id = auth.uid() then return 0; end if;
  if not exists (select 1 from auth.users where id = old_id and is_anonymous) then return 0; end if;

  update sessions set host_user_id = auth.uid() where host_user_id = old_id;
  get diagnostics n = row_count; moved := moved + n;
  update participants p set user_id = auth.uid()
    where p.user_id = old_id
      and not exists (
        select 1 from participants q where q.session_id = p.session_id and q.user_id = auth.uid()
      );
  get diagnostics n = row_count; moved := moved + n;
  -- 저장한 장소: 새 계정에 이미 있는 곳은 건너뛰어요
  update favorites f set user_id = auth.uid()
    where f.user_id = old_id
      and not exists (select 1 from favorites g where g.user_id = auth.uid() and g.place_id = f.place_id);
  get diagnostics n = row_count; moved := moved + n;
  return moved;
end $$;
revoke all on function public.redeem_merge_ticket(uuid) from public, anon;
grant execute on function public.redeem_merge_ticket(uuid) to authenticated;
