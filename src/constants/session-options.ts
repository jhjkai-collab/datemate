// 세션 만들기 화면에 보여 줄 선택지 목록이에요.
// 화면 코드와 따로 두면, 나중에 예산 구간이나 취향을 바꿀 때 이 파일만 고치면 돼요.
import type { BudgetId, TasteId } from '@/types/session';

// id: 프로그램이 알아보는 이름 (저장할 때 이 값을 써요)
// label: 사람에게 보여 주는 글자
export const BUDGET_OPTIONS: { id: BudgetId; label: string }[] = [
  { id: 'under10k', label: '1만원 이하' },
  { id: '10k-20k', label: '1~2만원' },
  { id: '20k-30k', label: '2~3만원' },
  { id: '30k-50k', label: '3~5만원' },
  { id: 'over50k', label: '5만원 이상' },
];

export const TASTE_OPTIONS: { id: TasteId; label: string }[] = [
  { id: 'korean', label: '🍚 한식' },
  { id: 'western', label: '🍝 양식' },
  { id: 'cafe', label: '☕ 카페' },
  { id: 'bar', label: '🍺 술집' },
];

// 지역 이름의 최소 글자 수 (예: "홍대"는 2글자)
export const AREA_MIN_LENGTH = 2;
