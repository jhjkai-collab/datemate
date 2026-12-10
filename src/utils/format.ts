// 숫자나 날짜를 사람이 읽기 쉬운 글자로 바꿔 주는 함수 모음이에요.
// 여러 화면에서 똑같이 쓰려고 따로 빼 두었어요. (마이 탭, 만남 화면, 초대 화면 등)
import { TASTE_GROUPS } from '@/constants/session-options';
import type { TasteId } from '@/types/session';

// 요일 글자. getDay()가 0(일요일) ~ 6(토요일)을 돌려줘서, 그 순서대로 적어 뒀어요.
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const DAY_MS = 24 * 60 * 60 * 1000; // 하루를 밀리초(1/1000초)로

// 고른 취향을 묶음별 글자 줄로. 예: ["🍽️ 밥: 한식, 일식", "🎉 놀거리: 노래방"]
// filter: 조건에 맞는 것만 남기기, map: 하나씩 바꾸기, join: 목록을 글자 하나로 잇기
export function formatTasteLines(tastes: TasteId[]): string[] {
  const lines: string[] = [];
  for (const group of TASTE_GROUPS) {
    const picked = group.options.filter((o) => tastes.includes(o.id)).map((o) => o.label);
    if (picked.length > 0) lines.push(`${group.title}: ${picked.join(', ')}`); // 안 고른 묶음은 건너뛰어요
  }
  return lines;
}

// Date → "12월 8일 (월) 19:00" 같은 글자.
export function formatMeetAt(date: Date): string {
  // padStart(2, '0'): 한 자리 숫자 앞에 0을 붙여요. (5 → "05")
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${DAYS[date.getDay()]}) ${hh}:${mm}`;
}

// Date → 요일 한 글자. 예: "월"
export function formatWeekday(date: Date): string {
  return DAYS[date.getDay()];
}

// from 날짜에서 to 날짜까지 며칠인지 세요. 시각은 빼고 "날짜"만 비교해요.
// 0 = 같은 날, 1 = 다음 날, -1 = 전날
export function daysFrom(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate()); // 그날 0시
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  // Math.round: 서머타임처럼 하루가 23·25시간인 날의 오차를 없애요
  return Math.round((end.getTime() - start.getTime()) / DAY_MS);
}

// 만남 날짜를 오늘(now)과 비교한 짧은 글자.
// 다가오는 날: "오늘", "내일", "D-3" / 지난 날: "어제", "5일 전"
export function formatDday(date: Date, now: Date): string {
  const diff = daysFrom(now, date);
  if (diff === 0) return '오늘';
  if (diff === 1) return '내일';
  if (diff > 1) return `D-${diff}`;
  if (diff === -1) return '어제';
  return `${-diff}일 전`;
}

// 만남 제목을 안 적었을 때 쓰는 자동 제목. 예: "12월 12일 (금) 강남역 만남"
export function autoTitle(meetAt: Date, area: string): string {
  const place = area.trim() || '우리';
  return `${meetAt.getMonth() + 1}월 ${meetAt.getDate()}일 (${DAYS[meetAt.getDay()]}) ${place} 만남`;
}

export const TITLE_MAX = 20; // 만남 제목 글자 수 제한
