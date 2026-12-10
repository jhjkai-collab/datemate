/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
} as const;

// 화면에서 쓰는 색 이름들 (테마 색 묶음의 칸 이름). 실제 색은 constants/themes.ts 에 있어요
export type ThemeColor = keyof import('@/constants/themes').Palette;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

// 둥근 모서리 크기. 작은 것(칩) → 큰 것(아래에서 올라오는 창) 순서예요.
export const Radius = {
  sm: 10, // 작은 칩·뱃지
  md: 14, // 입력칸
  lg: 20, // 카드
  xl: 28, // 아래에서 올라오는 창(시트)
  pill: 999, // 알약 모양 버튼
} as const;

// 움직임(애니메이션) 규칙. 시간은 밀리초(1000 = 1초)예요.
// - fast: 누를 때 반응  - base: 상태가 바뀔 때  - slow: 화면이 처음 나타날 때
export const Motion = {
  fast: 150,
  base: 240,
  slow: 400,
  pressScale: 0.96, // 누르면 96% 크기로 살짝 작아져요
} as const;

// 웹에서는 transform·opacity 애니메이션만 네이티브 드라이버를 못 써요. 화면마다 이 값을 써요.
export const NATIVE_DRIVER = Platform.OS !== 'web';

// 화면을 끌면 키보드를 내리는 기능 (스크롤 화면의 keyboardDismissMode)
// 웹에서는 끕니다: 웹은 "스크롤이 조금이라도 움직이면" 키보드를 내려 버려요.
// 안드로이드 크롬은 키보드가 올라올 때 입력칸이 보이게 화면을 스스로 스크롤해서,
// 칸을 누르자마자 키보드가 다시 내려가 글자를 칠 수 없었어요. (안드로이드 닉네임 입력 안 됨 버그)
export const KEYBOARD_DISMISS_MODE = Platform.OS === 'web' ? 'none' : 'on-drag';

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
