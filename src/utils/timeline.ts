// 타임라인의 "시간 점"을 만드는 함수들이에요.
// 시간은 30분짜리 "칸(step)" 단위로 세요. 스터디 플래너의 한 칸처럼요.
// 화면에는 정각마다(2칸마다) 점이 보이고, 30분에 끝난 일정 바로 뒤에도 점이 하나 생겨요.
import type { Slot } from '@/types/plan';

export const HOUR_MS = 60 * 60 * 1000; // 1시간을 밀리초(1/1000초)로
export const STEP_MIN = 30; // 한 칸 = 30분
export const STEP_MS = STEP_MIN * 60 * 1000; // 한 칸을 밀리초로
export const STEPS_PER_HOUR = 60 / STEP_MIN; // 1시간 = 2칸
export const MAX_SLOT_STEPS = 12 * STEPS_PER_HOUR; // 한 일정은 최대 12시간 (서버 규칙과 같아요)
export const EXTRA_HOURS = 4; // 마지막 일정 뒤로 빈 시간을 몇 시간 더 보여 줄지

// 몇 번째 칸인지 → 그 시각. (0번 = 만나는 시간)
export function pointTime(meetAt: Date, index: number): Date {
  return new Date(meetAt.getTime() + index * STEP_MS);
}

// 그 시각이 몇 번째 칸인지
export function pointIndex(meetAt: Date, time: Date): number {
  return Math.round((time.getTime() - meetAt.getTime()) / STEP_MS);
}

// 보여 줄 칸의 개수. 완료 전: 마지막 일정 끝 + 여유 시간(extraHours)까지 / 완료 후: 마지막 일정 끝까지
export function pointCount(
  meetAt: Date,
  slots: Slot[],
  completed: boolean,
  extraHours = EXTRA_HOURS,
): number {
  const lastEnd = Math.max(0, ...slots.map((s) => pointIndex(meetAt, s.endAt)));
  return completed ? lastEnd + 1 : lastEnd + extraHours * STEPS_PER_HOUR + 1;
}

// 새 일정(start부터 steps칸)이 이미 있는 일정과 겹치는지 확인해요.
export function overlaps(meetAt: Date, slots: Slot[], startIndex: number, steps: number): boolean {
  const end = startIndex + steps;
  return slots.some((s) => {
    const a = pointIndex(meetAt, s.startAt);
    const b = pointIndex(meetAt, s.endAt);
    return startIndex < b && a < end; // 두 구간이 조금이라도 겹치면 true
  });
}

// 이 칸에서 시작하면 최대 몇 칸까지 넣을 수 있는지 (다음 일정 전까지, 최대 12시간)
export function maxStepsFrom(
  meetAt: Date,
  slots: Slot[],
  startIndex: number,
  limit = MAX_SLOT_STEPS,
): number {
  let steps = 0;
  while (steps < limit && !overlaps(meetAt, slots, startIndex + steps, 1)) steps++;
  return steps;
}

// 일정 칸의 길이(칸 수)
export function slotSteps(slot: Slot): number {
  return Math.round((slot.endAt.getTime() - slot.startAt.getTime()) / STEP_MS);
}

// 칸 수 → "2시간 30분", "30분"
export function formatDuration(steps: number): string {
  const minutes = steps * STEP_MIN;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

// 시각 → "13:00"
export function formatClock(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
