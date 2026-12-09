-- 011: 일정 칸 길이 바꾸기
-- 지금까지는 칸의 "확정 장소"만 바꿀 수 있었어요.
-- 이제 끝 시각(end_at)도 바꿀 수 있게 열어 줘요. 누가 바꿀 수 있는지는 원래 규칙 그대로
-- "만든 사람(방장)만"이에요. (005의 "만든 사람만 확정" 규칙이 update 전체에 적용돼요)
-- 12시간 넘는 칸은 005의 plan_slots_sane 검사가 막아 줘요.
grant update (end_at) on public.plan_slots to authenticated;
