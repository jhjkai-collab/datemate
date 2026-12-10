// 일정 종류(밥 / 카페 / 술 / 놀거리)마다 보여 줄 글자와, 장소를 찾을 때 쓸 취향 목록이에요.
// ⚠️ meal / cafe / bar / play 는 데이터베이스에 저장되는 이름(id)이라 절대 바꾸면 안 돼요. 보이는 글자만 바꿔요.
import type { SlotKind } from '@/types/plan';
import type { TasteId } from '@/types/session';

type SlotKindInfo = {
  emoji: string; // 종류를 한눈에 알아보는 그림 글자
  name: string; // 이름만 (예: '밥')
  label: string; // 그림 + 이름 (예: '🍽️ 밥'). 타임라인의 일정 제목 줄 등에서 써요
  hint: string; // 일정 넣기 창의 큰 타일에 보이는 짧은 예시
  tastes: TasteId[]; // 이 종류에 속하는 취향들
  fallback: TasteId[]; // 만남을 만들 때 이 종류의 취향을 하나도 안 골랐으면 대신 쓸 것
};

export const SLOT_KINDS: Record<SlotKind, SlotKindInfo> = {
  meal: {
    emoji: '🍽️',
    name: '밥',
    label: '🍽️ 밥',
    hint: '식당·맛집',
    tastes: ['korean', 'western', 'chinese', 'japanese', 'food_etc'],
    fallback: ['food_etc'], // "맛집"으로 검색
  },
  cafe: {
    emoji: '☕',
    name: '카페',
    label: '☕ 카페',
    hint: '커피·디저트',
    tastes: ['cafe'],
    fallback: ['cafe'],
  },
  // 예전엔 카페와 술이 한 종류라 추천이 섞여서 찾기 힘들었어요. 그래서 따로 나눴어요.
  bar: {
    emoji: '🍻',
    name: '술',
    label: '🍻 술',
    hint: '술집·바',
    tastes: ['bar'],
    fallback: ['bar'],
  },
  play: {
    emoji: '🎉',
    name: '놀거리',
    label: '🎉 놀거리',
    hint: '영화·게임 등',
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
export const SLOT_KIND_ORDER: SlotKind[] = ['meal', 'cafe', 'bar', 'play'];

// 이 일정에서 검색할 취향: 만남 만들 때 고른 것 중 이 종류에 속하는 것. 없으면 기본값.
export function tastesForKind(kind: SlotKind, sessionTastes: TasteId[]): TasteId[] {
  const info = SLOT_KINDS[kind];
  const chosen = sessionTastes.filter((t) => info.tastes.includes(t));
  return chosen.length > 0 ? chosen : info.fallback;
}
