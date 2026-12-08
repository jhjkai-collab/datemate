// 세션 만들기 화면에 쓰는 선택지와 숫자들이에요.
// 화면 코드와 따로 두면, 나중에 예산 범위나 취향을 바꿀 때 이 파일만 고치면 돼요.
import type { TasteId } from '@/types/session';

// 예산 드래그 막대(슬라이더) 설정. 단위는 원이에요.
export const BUDGET_MIN = 0; // 왼쪽 끝
export const BUDGET_MAX = 100000; // 오른쪽 끝 (10만원)
export const BUDGET_STEP = 5000; // 한 칸 움직일 때마다 5천원씩
export const BUDGET_DEFAULT = 30000; // 처음 위치 (3만원)

// 선택지 하나의 모양. id: 프로그램이 알아보는 이름(저장할 때 씀), label: 사람에게 보여 주는 글자
export type TasteOption = { id: TasteId; label: string };

// 선택지 묶음의 모양. 묶음마다 제목과 선택지 목록이 있어요.
export type TasteGroup = { title: string; options: TasteOption[] };

// 밥·카페·놀거리 세 묶음. 묶음은 하나도 안 골라도 돼요. (밥만, 놀기만 하는 만남도 가능)
export const TASTE_GROUPS: TasteGroup[] = [
  {
    title: '🍽️ 밥',
    options: [
      { id: 'korean', label: '한식' },
      { id: 'western', label: '양식' },
      { id: 'chinese', label: '중식' },
      { id: 'japanese', label: '일식' },
      { id: 'food_etc', label: '기타' },
    ],
  },
  {
    title: '☕ 카페·술',
    options: [
      { id: 'cafe', label: '카페' },
      { id: 'bar', label: '술집' },
    ],
  },
  {
    // 너무 잘게 나누지 않고 굵직하게만 나눠요. 세부 장소(방탈출, 볼링장 등)는 추천 단계에서 찾아 줘요.
    title: '🎉 놀거리',
    options: [
      { id: 'movie', label: '영화' },
      { id: 'pc_bang', label: '피시방' },
      { id: 'indoor', label: '실내 놀거리' }, // 방탈출, 보드게임, 노래방, 전시 같은 곳
      { id: 'outdoor', label: '야외 나들이' }, // 공원, 산책, 한강 같은 곳
      { id: 'activity', label: '액티비티' }, // 볼링, 클라이밍, 스포츠 같은 몸 쓰는 놀이
    ],
  },
];

// 세 묶음을 한 줄로 펼친 전체 목록. flatMap: 목록 안의 목록을 하나로 합쳐요.
export const ALL_TASTE_OPTIONS: TasteOption[] = TASTE_GROUPS.flatMap((group) => group.options);

// 지역 이름의 최소 글자 수 (예: "홍대"는 2글자)
export const AREA_MIN_LENGTH = 2;
