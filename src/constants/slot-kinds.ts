// 일정 칸 종류(밥 / 카페·술 / 놀거리)마다 보여 줄 글자와, 장소를 찾을 때 쓸 취향 목록이에요.
import type { SlotKind } from '@/types/plan';
import type { TasteId } from '@/types/session';

type SlotKindInfo = {
  label: string; // 화면에 보여 줄 이름
  tastes: TasteId[]; // 이 종류에 속하는 취향들
  fallback: TasteId[]; // 만남을 만들 때 이 종류의 취향을 하나도 안 골랐으면 대신 쓸 것
};

export const SLOT_KINDS: Record<SlotKind, SlotKindInfo> = {
  meal: {
    label: '🍽️ 밥',
    tastes: ['korean', 'western', 'chinese', 'japanese', 'food_etc'],
    fallback: ['food_etc'], // "맛집"으로 검색
  },
  cafe: { label: '☕ 카페·술', tastes: ['cafe', 'bar'], fallback: ['cafe'] },
  play: {
    label: '🎉 놀거리',
    tastes: [
      'movie',
      'exhibition',
      'game',
      'karaoke',
      'activity',
      'outdoor',
      'shopping',
      'workshop',
      'healing',
    ],
    fallback: ['game', 'karaoke', 'movie', 'activity'],
  },
};

// 화면에서 순서대로 보여 줄 종류 목록
export const SLOT_KIND_ORDER: SlotKind[] = ['meal', 'cafe', 'play'];

// 이 칸에서 검색할 취향: 만남 만들 때 고른 것 중 이 종류에 속하는 것. 없으면 기본값.
export function tastesForKind(kind: SlotKind, sessionTastes: TasteId[]): TasteId[] {
  const info = SLOT_KINDS[kind];
  const chosen = sessionTastes.filter((t) => info.tastes.includes(t));
  return chosen.length > 0 ? chosen : info.fallback;
}

// 일정 칸 길이로 고를 수 있는 시간 (1~4시간)
export const SLOT_HOURS = [1, 2, 3, 4];
