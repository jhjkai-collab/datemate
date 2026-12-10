// 글자 부품. 글자 크기·굵기를 "종류(type)"로 정해 두고 모든 화면에서 똑같이 써요.
// 종류 (큰 것 → 작은 것)
// - title: 화면 제목 (한 화면에 하나)        - subtitle: 아래에서 올라오는 창·큰 묶음 제목
// - heading: 카드·묶음 제목                 - default: 본문
// - small / smallBold: 작은 글자            - caption: 아주 작은 설명·시간
// - link / linkPrimary: 누를 수 있는 글자    - code: 코드 글자
import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?:
    | 'default'
    | 'title'
    | 'subtitle'
    | 'heading'
    | 'small'
    | 'smallBold'
    | 'caption'
    | 'link'
    | 'linkPrimary'
    | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  // 링크 글자(linkPrimary)는 "잘 읽히는 주인공 색(accentText)"으로 보여 줘요
  const color =
    type === 'linkPrimary' && !themeColor ? theme.accentText : theme[themeColor ?? 'text'];
  return <Text style={[styles[type], { color }, style]} {...rest} />;
}

const styles = StyleSheet.create({
  title: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: 800,
    letterSpacing: -0.4, // 큰 글자는 자간을 살짝 좁히면 더 단단해 보여요
  },
  subtitle: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: 700,
    letterSpacing: -0.2,
  },
  heading: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 600,
  },
  link: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 600,
  },
  linkPrimary: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
