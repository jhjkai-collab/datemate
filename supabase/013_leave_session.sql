-- 013: 만남에서 나가기
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 Run 하세요. (여러 번 실행해도 괜찮아요)
--  - 나는 "내 참여 기록"만 지울 수 있어요. 남의 기록은 못 지워요.
--  - 만든 사람은 나갈 수 없어요. (만든 사람이 없으면 확정·완료를 할 사람이 없어지니까요)
--  - 내가 고른 장소(slot_picks)는 참여 기록이 지워질 때 함께 지워져요. (004의 on delete cascade)
grant delete on public.participants to authenticated;

drop policy if exists "나만 나가기" on public.participants;
create policy "나만 나가기" on public.participants for delete to authenticated
  using (user_id = auth.uid() and not public.is_host(session_id));

-- ─────────────────────────────────────────
-- 만든 사람이 만남 화면에서 "뭐 할까요?"(취향)도 고칠 수 있게
--  - 누가 고칠 수 있는지는 005의 "만든 사람만" 규칙(host_user_id = 나)이 지켜 줘요.
-- ─────────────────────────────────────────
grant update (tastes) on public.sessions to authenticated;
