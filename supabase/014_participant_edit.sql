-- 014: 초대받은 사람(참여자)도 일정을 고칠 수 있게
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 Run 하세요. (여러 번 실행해도 괜찮아요)
--
-- 바뀌는 것
--  - 참여자 누구나: 일정 시간·길이 바꾸기, 확정 안 된 일정 지우기, 완료된 만남 "다시 고치기"
--  - 방장만 (그대로): 장소 확정, 확정된 일정 지우기, 일정 완료, 만남 정보 고치기

-- ─────────────────────────────────────────
-- 1) 일정 칸 고치기: 참여자 누구나. 단, "확정"과 관련된 칸은 방장만.
--    표 규칙(RLS)은 "줄" 단위라서 "이 칸은 방장만"을 정할 수 없어요.
--    그래서 바꾸기 직전에 검사하는 함수(트리거)로 막아요.
-- ─────────────────────────────────────────
drop policy if exists "만든 사람만 확정" on public.plan_slots;
drop policy if exists "참여자는 일정 고치기" on public.plan_slots;
create policy "참여자는 일정 고치기" on public.plan_slots for update to authenticated
  using (public.is_participant(session_id)) with check (public.is_participant(session_id));

create or replace function public.guard_slot_confirm() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- 확정 정보가 하나라도 바뀌는데 방장이 아니면 막아요
  if (new.confirmed_place_id, new.confirmed_place_name, new.confirmed_place_address,
      new.confirmed_place_url, new.confirmed_x, new.confirmed_y)
     is distinct from
     (old.confirmed_place_id, old.confirmed_place_name, old.confirmed_place_address,
      old.confirmed_place_url, old.confirmed_x, old.confirmed_y)
     and not public.is_host(old.session_id) then
    raise exception '장소 확정은 만든 사람만 할 수 있어요' using errcode = '42501';
  end if;
  -- 일정을 다른 만남으로 옮기는 것도 막아요
  if new.session_id is distinct from old.session_id then
    raise exception '일정을 다른 만남으로 옮길 수 없어요' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_slot_confirm on public.plan_slots;
create trigger guard_slot_confirm before update on public.plan_slots
  for each row execute function public.guard_slot_confirm();

-- ─────────────────────────────────────────
-- 2) 일정 지우기: 방장은 다, 참여자는 아직 확정 안 된 일정만
-- ─────────────────────────────────────────
drop policy if exists "만든 사람만 일정 삭제" on public.plan_slots;
drop policy if exists "일정 지우기" on public.plan_slots;
create policy "일정 지우기" on public.plan_slots for delete to authenticated
  using (
    public.is_host(session_id)
    or (public.is_participant(session_id) and confirmed_place_id is null)
  );

-- ─────────────────────────────────────────
-- 3) 완료된 만남 "다시 고치기": 참여자 누구나
--    만남 표는 방장만 바꿀 수 있어서, "완료 풀기"만 하는 작은 함수를 따로 만들어요.
--    security definer: 이 함수 안에서는 규칙을 건너뛰지만, 함수가 직접 참여자인지 확인해요.
-- ─────────────────────────────────────────
create or replace function public.reopen_session(sid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(sid) then
    raise exception '이 만남의 참여자만 다시 고칠 수 있어요' using errcode = '42501';
  end if;
  update sessions set completed_at = null where id = sid;
end;
$$;

revoke all on function public.reopen_session(uuid) from public, anon;
grant execute on function public.reopen_session(uuid) to authenticated;
