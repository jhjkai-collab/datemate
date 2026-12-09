// 숫자나 날짜를 사람이 읽기 쉬운 글자로 바꿔 주는 함수 모음이에요.
// 여러 화면에서 똑같이 쓰려고 따로 빼 두었어요. (기록 화면 등에서도 다시 쓸 거예요)
import { BUDGET_MAX, TASTE_GROUPS } from '@/constants/session-options';
import type { TasteId } from '@/types/session';

// 예산 숫자 → 글자. (35000 → "35,000원", 0 → "0원", 100000 → "10만원 이상")
export function formatBudget(won: number): string {
  if (won >= BUDGET_MAX) return '10만원 이상';
  // 정규식(/.../): 글자 패턴 찾기. 여기서는 뒤에서부터 세 자리마다 쉼표를 넣어요.
  return `${String(won).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}원`;
}

// 예산 한도를 문장으로. 끝까지 밀었으면 "10만원 이상", 아니면 "35,000원 까지"
export function formatBudgetLimit(won: number): string {
  return won >= BUDGET_MAX ? formatBudget(won) : `${formatBudget(won)} 까지`;
}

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
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  // padStart(2, '0'): 한 자리 숫자 앞에 0을 붙여요. (5 → "05")
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${days[date.getDay()]}) ${hh}:${mm}`;
}

// 만남 제목을 안 적었을 때 쓰는 자동 제목. 예: "12월 12일 (금) 강남역 만남"
export function autoTitle(meetAt: Date, area: string): string {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const place = area.trim() || '우리';
  return `${meetAt.getMonth() + 1}월 ${meetAt.getDate()}일 (${days[meetAt.getDay()]}) ${place} 만남`;
}

export const TITLE_MAX = 20; // 만남 제목 글자 수 제한
