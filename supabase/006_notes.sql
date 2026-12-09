-- ✏️ 직접 적기 허용 (SQL Editor에 붙여 넣고 Run)
-- 지도에 없는 항목(예: "치킨 시켜 먹기")은 id가 "note:적은 글자", 지도 주소는 빈칸이에요.
-- 보안 규칙(005)은 "카카오맵 주소만 허용"이라서, 직접 적은 항목도 들어갈 수 있게 조금 넓혀요.
-- 여전히 막는 것: 이상한 웹 주소, 너무 긴 글자.

alter table public.slot_picks drop constraint if exists slot_picks_sane;
alter table public.slot_picks add constraint slot_picks_sane check (
  (
    place_url ~ '^https?://place\.map\.kakao\.com/[0-9]+$' -- 카카오 장소
    or (place_url = '' and place_id like 'note:%' and length(place_name) <= 30) -- 직접 적기
  )
  and length(place_name) <= 100
  and length(place_address) <= 200
  and length(place_id) <= 40
) not valid;

alter table public.plan_slots drop constraint if exists plan_slots_sane;
alter table public.plan_slots add constraint plan_slots_sane check (
  end_at - start_at <= interval '12 hours'
  and (
    confirmed_place_url is null
    or confirmed_place_url ~ '^https?://place\.map\.kakao\.com/[0-9]+$'
    or (confirmed_place_url = '' and confirmed_place_id like 'note:%')
  )
  and coalesce(length(confirmed_place_name), 0) <= 100
  and coalesce(length(confirmed_place_address), 0) <= 200
  and coalesce(length(confirmed_place_id), 0) <= 40
) not valid;
