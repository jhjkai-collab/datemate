// 타임라인의 "1시간 간격 시간 점"을 만드는 함수들이에요.
// 만나는 시간부터 1시간씩 점이 생기고, 일정을 넣을수록 아래로 계속 늘어나요. (완료하기 전까지)
import type { Slot } from '@/types/plan';

export const HOUR_MS = 60 * 60 * 1000; // 1시간을 밀리초(1/1000초)로
export const EXTRA_HOURS = 4; // 마지막 일정 뒤로 빈 점을 몇 개 더 보여 줄지 (아래로 내리면 이만큼씩 더 늘어나요)

// 시간 점 몇 번째인지 → 그 시각. (0번 = 만나는 시간)
export function pointTime(meetAt: Date, index: number): Date {
  return new Date(meetAt.getTime() + index * HOUR_MS);
}

// 그 시각이 몇 번째 점인지. (일정은 항상 점 위에서 시작하고 끝나요)
export function pointIndex(meetAt: Date, time: Date): number {
  return Math.round((time.getTime() - meetAt.getTime()) / HOUR_MS);
}

// 보여 줄 점의 개수. 완료 전: 마지막 일정 끝 + 여유 시간(extraHours)까지 / 완료 후: 마지막 일정 끝까지
export function pointCount(
  meetAt: Date,
  slots: Slot[],
  completed: boolean,
  extraHours = EXTRA_HOURS,
): number {
  const lastEnd = Math.max(0, ...slots.map((s) => pointIndex(meetAt, s.endAt)));
  return completed ? lastEnd + 1 : lastEnd + extraHours + 1;
}

// 새 칸(start~start+hours)이 이미 있는 칸과 겹치는지 확인해요.
export function overlaps(meetAt: Date, slots: Slot[], startIndex: number, hours: number): boolean {
  const end = startIndex + hours;
  return slots.some((s) => {
    const a = pointIndex(meetAt, s.startAt);
    const b = pointIndex(meetAt, s.endAt);
    return startIndex < b && a < end; // 두 구간이 조금이라도 겹치면 true
  });
}

// 이 점에서 시작하면 최대 몇 시간까지 넣을 수 있는지 (다음 일정 전까지)
export function maxHoursFrom(meetAt: Date, slots: Slot[], startIndex: number, limit = 4): number {
  let hours = 0;
  while (hours < limit && !overlaps(meetAt, slots, startIndex + hours, 1)) hours++;
  return hours;
}

// 시각 → "13:00"
export function formatClock(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
