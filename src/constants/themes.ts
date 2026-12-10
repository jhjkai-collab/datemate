// 🎨 앱 테마(색 묶음)들이에요. 마이 탭에서 고를 수 있어요.
// 새 테마를 만들고 싶으면 여기에 하나 더 적으면 돼요. (모든 칸을 똑같이 채워야 해요)
//
// 칸 설명
// - background: 화면 바탕      - backgroundElement: 카드·입력칸 바탕
// - backgroundSelected: 눌렀을 때·꺼진 점 바탕
// - text: 글자                 - textSecondary: 흐린 글자
// - accent: 주인공 색(버튼·선택) - accentSoft: 주인공 색의 연한 버전(배경용)
// - onAccent: 주인공 색 위에 쓰는 글자 색
// - accentText: 밝은 바탕 위에 쓰는 "주인공 색 글자" (accent보다 진해서 잘 읽혀요)
// - border: 얇은 테두리·구분선      - danger: 삭제·오류 (빨강)
// - success: 걷기·완료 (초록)        - scrim: 창이 뜰 때 뒤를 덮는 반투명 막
// - shadow: 그림자 색
// - outside: 컴퓨터 화면에서 앱 바깥쪽 바탕
//
// 👀 잘 보이게(가시성): 글자와 바탕의 밝기 차이(대비)를 4.5 : 1 이상으로 맞췄어요. (웹 접근성 기준 WCAG AA)
export type Palette = {
  text: string;
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  textSecondary: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  accentText: string;
  border: string;
  danger: string;
  success: string;
  scrim: string;
  shadow: string;
  outside: string;
};

export type ThemeId = 'sakura' | 'peach' | 'lavender' | 'night';

export type AppTheme = {
  id: ThemeId;
  name: string; // 마이 탭에 보이는 이름
  emoji: string;
  dark: boolean; // 어두운 테마인지 (위쪽 시계·배터리 글자 색 등에 써요)
  colors: Palette;
};

export const THEMES: AppTheme[] = [
  {
    id: 'sakura',
    name: '벚꽃 핑크',
    emoji: '🌸',
    dark: false,
    colors: {
      text: '#3B1F2B',
      background: '#FFF8FA',
      backgroundElement: '#FFEAF1',
      backgroundSelected: '#FFD3E2',
      textSecondary: '#7A5562',
      accent: '#DB2F6C',
      accentSoft: '#FFDCE8',
      onAccent: '#FFFFFF',
      accentText: '#B8245A',
      border: '#F6D3E0',
      danger: '#D13438',
      success: '#1B7F45',
      scrim: 'rgba(59, 15, 35, 0.45)',
      shadow: '#B8245A',
      outside: '#FCE4EC',
    },
  },
  {
    id: 'peach',
    name: '피치 코랄',
    emoji: '🍑',
    dark: false,
    colors: {
      text: '#3D2219',
      background: '#FFF9F5',
      backgroundElement: '#FFECE3',
      backgroundSelected: '#FFD8C7',
      textSecondary: '#7B5548',
      accent: '#D33F2C',
      accentSoft: '#FFDDD0',
      onAccent: '#FFFFFF',
      accentText: '#A8381A',
      border: '#F8D9CB',
      danger: '#D13438',
      success: '#1B7F45',
      scrim: 'rgba(61, 25, 12, 0.45)',
      shadow: '#A8381A',
      outside: '#FDE7DC',
    },
  },
  {
    id: 'lavender',
    name: '라벤더',
    emoji: '💜',
    dark: false,
    colors: {
      text: '#2B2140',
      background: '#FBF9FF',
      backgroundElement: '#F0EAFF',
      backgroundSelected: '#E0D4FF',
      textSecondary: '#5B5275',
      accent: '#7C4DE6',
      accentSoft: '#E7DEFF',
      onAccent: '#FFFFFF',
      accentText: '#6A3FD0',
      border: '#E2D8F7',
      danger: '#D13438',
      success: '#1B7F45',
      scrim: 'rgba(30, 15, 60, 0.45)',
      shadow: '#6A3FD0',
      outside: '#ECE5FB',
    },
  },
  {
    id: 'night',
    name: '밤 데이트',
    emoji: '🌙',
    dark: true,
    colors: {
      text: '#FFF1F5',
      background: '#1C1418',
      backgroundElement: '#2B1F25',
      backgroundSelected: '#3D2B34',
      textSecondary: '#C8A9B6',
      accent: '#FF7EA6',
      accentSoft: '#4A2A38',
      onAccent: '#2A0F1A',
      accentText: '#FF9EBD',
      border: '#3D2B34',
      danger: '#FF7B7B',
      success: '#5FD08A',
      scrim: 'rgba(0, 0, 0, 0.6)',
      shadow: '#000000',
      outside: '#120C0F',
    },
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'sakura';
