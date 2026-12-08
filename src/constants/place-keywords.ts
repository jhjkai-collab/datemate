// 사용자가 고른 것(TasteId) → 카카오에서 검색할 검색어로 바꾸는 표예요.
// 예: 지역이 "강남역"이고 '카페'를 골랐으면 → "강남역 카페"로 검색해요.
import type { TasteId } from '@/types/session';

// 카카오의 분류 코드. 이걸 같이 보내면 그 분류의 장소만 돌려줘요.
// FD6 = 음식점, CE7 = 카페 (전체 목록은 카카오 로컬 API 문서에 있어요)
type KakaoCategory = 'FD6' | 'CE7';

type SearchRule = {
  keywords: string[]; // 검색어 목록. 여러 개면 골고루 섞어서 보여 줘요.
  category?: KakaoCategory; // 분류 코드 (없어도 돼요. ? = 선택 칸)
};

// Record<TasteId, SearchRule>: "모든 TasteId마다 SearchRule이 하나씩 있어야 해"라는 뜻.
// 새 취향을 types/session.ts에 추가하고 여기를 안 채우면, TypeScript가 빨간 줄로 알려 줘요.
export const SEARCH_RULES: Record<TasteId, SearchRule> = {
  // 🍽️ 밥
  korean: { keywords: ['한식'], category: 'FD6' },
  western: { keywords: ['양식'], category: 'FD6' },
  chinese: { keywords: ['중식'], category: 'FD6' },
  japanese: { keywords: ['일식'], category: 'FD6' },
  food_etc: { keywords: ['맛집'], category: 'FD6' },
  // ☕ 카페·술
  cafe: { keywords: ['카페'], category: 'CE7' },
  bar: { keywords: ['술집'], category: 'FD6' },
  // 🎉 놀거리 (분류 코드 없이 검색어만 써요)
  movie: { keywords: ['영화관', '공연장'] },
  exhibition: { keywords: ['전시', '미술관'] },
  game: { keywords: ['피시방', '보드게임카페', '방탈출'] },
  karaoke: { keywords: ['노래방'] },
  activity: { keywords: ['볼링장', '클라이밍', '당구장'] },
  outdoor: { keywords: ['공원', '산책로'] },
  shopping: { keywords: ['쇼핑', '소품샵'] },
  workshop: { keywords: ['공방', '원데이클래스'] },
  healing: { keywords: ['찜질방', '만화카페'] },
};
