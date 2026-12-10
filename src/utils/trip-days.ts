// 🧳 몇 박 며칠 만남을 "1일차, 2일차 …"로 나누는 계산 모음이에요.
// - 당일치기는 endDate가 null이고, 하루짜리(1일차)만 있어요.
// - 1박 이상이면 meetAt(첫날 만나는 시각)부터 endDate(마지막 날)까지 날짜마다 하루씩 있어요.
import type { Slot } from '@/types/plan';
import { daysFrom, formatWeekday } from '@/utils/format';

const HOUR_MS = 60 * 60 * 1000;
export const DAY_START_HOUR = 9; // 2일차부터 타임라인이 시작하는 시각 (아침 9시)
export const EARLIEST_HOUR = 5; // 더 이른 시간 보기로 앞당길 수 있는 가장 이른 시각
// 새벽 5시 전에 시작하는 일정은 "전날 밤"으로 쳐요. (예: 1일차 밤 1시 술자리 → 1일차)
const LATE_NIGHT_HOURS = EARLIEST_HOUR;
export const MAX_NIGHTS = 13; // 최대 13박 14일 (데이터베이스 규칙과 같아요)

// 하루 정보
export type TripDay = {
  index: number; // 0부터 (0 = 1일차)
  date: Date; // 그날 0시
  label: string; // "1일차"
  dateLabel: string; // "12/20 (토)"
};

// 그날 0시
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

// 만남 기간에서 너무 먼 일정은 화면에서 빼요. (첫날 하루 전 ~ 마지막 날 이틀 뒤까지만)
// 왜? 누가 일부러 2099년 같은 일정을 넣으면 타임라인 칸이 수백만 개가 돼서 앱이 멈춰요.
// 데이터베이스(015 명령문)도 막지만, 예전에 들어간 값이 있을 수 있어서 화면에서도 한 번 더 걸러요.
export function inTripRange<T extends { startAt: Date; endAt: Date }>(
  meetAt: Date,
  endDate: Date | null,
  slot: T,
): boolean {
  const first = startOfDay(meetAt);
  const last = startOfDay(endDate ?? meetAt);
  const from = new Date(first.getFullYear(), first.getMonth(), first.getDate() - 1);
  const to = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 3);
  return slot.startAt >= from && slot.endAt <= to;
}

// 며칠짜리인지 (당일치기 = 1)
export function dayCount(meetAt: Date, endDate: Date | null): number {
  if (!endDate) return 1;
  return Math.max(1, daysFrom(meetAt, endDate) + 1);
}

// 날짜별 하루 목록
export function tripDays(meetAt: Date, endDate: Date | null): TripDay[] {
  const first = startOfDay(meetAt);
  return Array.from({ length: dayCount(meetAt, endDate) }, (_, index) => {
    const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + index);
    return {
      index,
      date,
      label: `${index + 1}일차`,
      dateLabel: `${date.getMonth() + 1}/${date.getDate()} (${formatWeekday(date)})`,
    };
  });
}

// "2박 3일" / 당일치기면 "당일치기"
export function formatTripLength(meetAt: Date, endDate: Date | null): string {
  const days = dayCount(meetAt, endDate);
  return days <= 1 ? '당일치기' : `${days - 1}박 ${days}일`;
}

// "12/20 (토) ~ 12/22 (월)" 같은 기간 글자 (당일치기면 빈 글자)
export function formatTripRange(meetAt: Date, endDate: Date | null): string {
  if (!endDate || dayCount(meetAt, endDate) <= 1) return '';
  const days = tripDays(meetAt, endDate);
  return `${days[0].dateLabel} ~ ${days[days.length - 1].dateLabel}`;
}

// 일정 하나가 몇 일차에 속하는지 (0부터). 새벽 5시 전 일정은 전날로 쳐요.
export function dayIndexOf(meetAt: Date, startAt: Date, count: number): number {
  const shifted = new Date(startAt.getTime() - LATE_NIGHT_HOURS * HOUR_MS);
  const index = daysFrom(meetAt, shifted);
  return Math.min(Math.max(index, 0), count - 1); // 범위를 벗어나면 첫날·마지막 날에 붙여요
}

// 그날의 일정만
export function slotsOfDay(meetAt: Date, slots: Slot[], day: number, count: number): Slot[] {
  return slots.filter((s) => dayIndexOf(meetAt, s.startAt, count) === day);
}

// 그날 타임라인이 시작하는 시각.
// - 1일차: 만나는 시각 / 2일차부터: 아침 9시 (earlierHours만큼 앞당길 수 있어요)
// - 그보다 이른 일정이 이미 있으면 그 일정부터 보여 줘요. (안 그러면 일정이 화면에서 사라져요)
export function dayOrigin(meetAt: Date, day: TripDay, daySlots: Slot[], earlierHours = 0): Date {
  let origin =
    day.index === 0
      ? meetAt
      : new Date(
          day.date.getTime() + Math.max(EARLIEST_HOUR, DAY_START_HOUR - earlierHours) * HOUR_MS,
        );
  for (const s of daySlots) if (s.startAt < origin) origin = s.startAt;
  return origin;
}

// Date ↔ 데이터베이스 날짜 글자 "2026-12-22"
export function toDateString(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}
export function fromDateString(text: string): Date {
  const [y, m, d] = text.split('-').map(Number);
  return new Date(y, m - 1, d); // 그 날짜의 0시 (내 폰 시간 기준)
}
