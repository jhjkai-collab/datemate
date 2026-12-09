// 🎨 앱 테마(색 묶음)들이에요. 마이 탭에서 고를 수 있어요.
// 새 테마를 만들고 싶으면 여기에 하나 더 적으면 돼요. (모든 칸을 똑같이 채워야 해요)
//
// 칸 설명
// - background: 화면 바탕      - backgroundElement: 카드·입력칸 바탕
// - backgroundSelected: 눌렀을 때·꺼진 점 바탕
// - text: 글자                 - textSecondary: 흐린 글자
// - accent: 주인공 색(버튼·선택) - accentSoft: 주인공 색의 연한 버전(배경용)
// - onAccent: 주인공 색 위에 쓰는 글자 색
// - outside: 컴퓨터 화면에서 앱 바깥쪽 바탕
export type Palette = {
  text: string;
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  textSecondary: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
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
      textSecondary: '#8C6673',
      accent: '#FF5C8D',
      accentSoft: '#FFD9E6',
      onAccent: '#FFFFFF',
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
      textSecondary: '#8F6B5D',
      accent: '#FF7A59',
      accentSoft: '#FFDCCF',
      onAccent: '#FFFFFF',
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
      textSecondary: '#6F6588',
      accent: '#9B6BFF',
      accentSoft: '#E5DAFF',
      onAccent: '#FFFFFF',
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
      onAccent: '#FFFFFF',
      outside: '#120C0F',
    },
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'sakura';
