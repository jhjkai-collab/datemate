// 세션 만들기 화면에 쓰는 선택지와 숫자들이에요.
// 화면 코드와 따로 두면, 나중에 예산 범위나 취향을 바꿀 때 이 파일만 고치면 돼요.
import type { TasteId } from '@/types/session';

// 예산 드래그 막대(슬라이더) 설정. 단위는 원이에요.
export const BUDGET_MIN = 0; // 왼쪽 끝
export const BUDGET_MAX = 100000; // 오른쪽 끝 (10만원)
export const BUDGET_STEP = 5000; // 한 칸 움직일 때마다 5천원씩
export const BUDGET_DEFAULT = 30000; // 처음 위치 (3만원)

// id: 프로그램이 알아보는 이름 (저장할 때 이 값을 써요)
// label: 사람에게 보여 주는 글자
export const TASTE_OPTIONS: { id: TasteId; label: string }[] = [
  { id: 'korean', label: '🍚 한식' },
  { id: 'western', label: '🍝 양식' },
  { id: 'chinese', label: '🥟 중식' },
  { id: 'japanese', label: '🍣 일식' },
  { id: 'cafe', label: '☕ 카페' },
  { id: 'bar', label: '🍺 술집' },
  { id: 'etc', label: '✨ 기타' },
];

// 지역 이름의 최소 글자 수 (예: "홍대"는 2글자)
export const AREA_MIN_LENGTH = 2;
