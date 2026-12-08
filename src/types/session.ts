// "만남(세션)" 정보가 어떤 모양인지 정해 두는 설계도예요.
// TypeScript의 type은 "이 데이터에는 이런 칸이 있고, 각 칸에는 이런 종류의 값이 들어가"라고 약속하는 문법이에요.
// 약속과 다른 값을 넣으면 앱을 실행하기 전에 편집기가 빨간 줄로 알려 줘서 실수를 미리 막아 줘요.

// 예산 구간의 id. '|'는 "또는"이라는 뜻이라, 이 다섯 글자 중 하나만 들어갈 수 있어요.
export type BudgetId = 'under10k' | '10k-20k' | '20k-30k' | '30k-50k' | 'over50k';

// 취향의 id. 마찬가지로 이 네 가지 중 하나예요.
export type TasteId = 'korean' | 'western' | 'cafe' | 'bar';

// 세션 만들기 화면에서 사용자가 입력하는 내용 전체
export type SessionDraft = {
  meetAt: Date; // 만나는 날짜·시간
  area: string; // 지역 (예: "강남역")
  budget: BudgetId; // 1인 예산 구간 (하나만)
  tastes: TasteId[]; // 취향 (여러 개 가능). TasteId[] 는 "TasteId 여러 개를 담은 목록"이라는 뜻
};
