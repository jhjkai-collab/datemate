// "만남(세션)" 정보가 어떤 모양인지 정해 두는 설계도예요.
// TypeScript의 type은 "이 데이터에는 이런 칸이 있고, 각 칸에는 이런 종류의 값이 들어가"라고 약속하는 문법이에요.
// 약속과 다른 값을 넣으면 앱을 실행하기 전에 편집기가 빨간 줄로 알려 줘서 실수를 미리 막아 줘요.

// 취향의 id. '|'는 "또는"이라는 뜻이라, 아래 글자 중 하나만 들어갈 수 있어요.
export type TasteId =
  // 🍽️ 밥
  | 'korean'
  | 'western'
  | 'chinese'
  | 'japanese'
  | 'food_etc'
  // ☕ 카페·술
  | 'cafe'
  | 'bar'
  // 🎉 놀거리
  | 'movie'
  | 'exhibition'
  | 'game'
  | 'karaoke'
  | 'activity'
  | 'outdoor'
  | 'shopping'
  | 'workshop'
  | 'healing';

// 세션 만들기 화면에서 사용자가 입력하는 내용 전체
export type SessionDraft = {
  title: string; // 만남 제목 (비워 두면 날짜·지역으로 자동 제목)
  meetAt: Date; // 만나는 날짜·시간 (몇 박 며칠이면 첫날 만나는 시각)
  endDate: Date | null; // 몇 박 며칠일 때 마지막 날 (그날 0시). 당일치기면 null
  area: string; // 지역 (예: "강남역")
  tastes: TasteId[]; // 고른 취향 전부 (밥·카페·놀거리 섞여 있어도 돼요). TasteId[] 는 "TasteId 여러 개를 담은 목록"
};
