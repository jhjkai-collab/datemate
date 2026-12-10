// 🧩 앱 전체에서 같이 쓰는 기본 부품들이에요. (버튼, 카드, 눌림 효과, 등장 애니메이션, 빈 화면)
// 화면마다 버튼을 따로 만들면 크기·색·말투가 조금씩 달라져요.
// 여기 있는 부품을 쓰면 모든 화면이 같은 규칙(docs/DESIGN.md)을 따르게 돼요.
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Motion, NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

// ── 색 도우미 ──
// '#C92A62' 같은 색에 투명도를 붙여요. alpha('#C92A62', 0.2) → 'rgba(201, 42, 98, 0.2)'
export function alpha(hex: string, opacity: number): string {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex; // rgba(...) 같은 다른 형식은 그대로 돌려줘요
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

// 은은한 그림자. 아이폰과 웹 모두 boxShadow 한 줄로 그려요.
// level 1: 카드처럼 살짝 / level 2: 주요 버튼·떠 있는 창처럼 조금 더
export function softShadow(color: string, level: 1 | 2 = 1): ViewStyle {
  return level === 1
    ? { boxShadow: `0px 4px 14px ${alpha(color, 0.1)}` }
    : { boxShadow: `0px 8px 22px ${alpha(color, 0.26)}` };
}

// ── 눌림 효과 ──
// 누르는 동안 살짝 작아졌다가, 떼면 스프링처럼 돌아와요. "눌렸다"는 느낌을 손에 바로 줘요.
// style에는 함수 말고 보통 스타일만 넘겨 주세요.
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number; // 누를 때 크기 (기본 0.96)
};

export function PressableScale({
  style,
  scaleTo = Motion.pressScale,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: PressableScaleProps) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1)); // 한 번만 만들어서 계속 써요

  function springTo(toValue: number) {
    Animated.spring(scale, {
      toValue,
      speed: 40, // 빠르게
      bounciness: 8, // 살짝 통통
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(event) => {
        if (!reduced) springTo(scaleTo);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        springTo(1);
        onPressOut?.(event);
      }}
      style={[style, { transform: [{ scale }] }]}
    />
  );
}

// ── 버튼 ──
// variant(모양)
// - primary: 화면의 주인공 행동 (한 화면에 하나)   - soft: 두 번째로 중요한 행동
// - outline: 테두리만 있는 보조 행동              - ghost: 글자만 있는 가벼운 행동
// - danger: 지우기처럼 되돌리기 어려운 행동
// size(크기): lg 56 / md 46 / sm 36 (높이, 픽셀)
export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'soft' | 'outline' | 'ghost' | 'danger';
  size?: 'lg' | 'md' | 'sm';
  icon?: string; // 글자 앞 이모지 (예: '💌')
  disabled?: boolean;
  loading?: boolean; // true면 빙글빙글 + 못 눌러요
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

const BUTTON_HEIGHT = { lg: 56, md: 46, sm: 36 } as const;
const BUTTON_FONT = { lg: 17, md: 16, sm: 14 } as const;

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  disabled,
  loading,
  style,
  accessibilityLabel,
  accessibilityHint,
}: ButtonProps) {
  const theme = useTheme();
  const off = disabled || loading;

  // 모양별 색 (바탕 / 글자 / 테두리)
  const look = {
    primary: { bg: theme.accent, fg: theme.onAccent, border: theme.accent },
    soft: { bg: theme.accentSoft, fg: theme.accentText, border: theme.accentSoft },
    outline: { bg: 'transparent', fg: theme.accentText, border: theme.accent },
    ghost: { bg: 'transparent', fg: theme.accentText, border: 'transparent' },
    danger: { bg: 'transparent', fg: theme.danger, border: theme.danger },
  }[variant];

  return (
    <PressableScale
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      hitSlop={size === 'sm' ? 6 : 0} // 작은 버튼은 손가락이 조금 빗나가도 눌리게
      style={[
        styles.button,
        {
          height: BUTTON_HEIGHT[size],
          paddingHorizontal: size === 'sm' ? Spacing.three : Spacing.four,
          backgroundColor: look.bg,
          borderColor: look.border,
        },
        variant === 'primary' && !off && softShadow(theme.shadow, 2),
        off && styles.off,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <ThemedText
          numberOfLines={1}
          style={[styles.buttonText, { color: look.fg, fontSize: BUTTON_FONT[size] }]}>
          {icon ? `${icon}  ${label}` : label}
        </ThemedText>
      )}
    </PressableScale>
  );
}

// ── 카드 ──
// 정보를 한 덩어리로 묶는 상자. tone: plain(기본) / accent(연한 주인공 색) / outline(테두리만)
export function Card({
  tone = 'plain',
  style,
  ...rest
}: ViewProps & { tone?: 'plain' | 'accent' | 'outline' }) {
  const theme = useTheme();
  const look = {
    plain: { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundElement },
    accent: { backgroundColor: theme.accentSoft, borderColor: theme.accentSoft },
    outline: { backgroundColor: theme.background, borderColor: theme.border },
  }[tone];
  return <View style={[styles.card, look, style]} {...rest} />;
}

// ── 묶음 제목 ──
// 예) "함께하는 사람"  [오른쪽에 작은 버튼]
export function SectionHeader({
  title,
  hint,
  right,
}: {
  title: string;
  hint?: string; // 제목 아래 한 줄 설명 (꼭 필요할 때만)
  right?: ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flex}>
        <ThemedText type="heading">{title}</ThemedText>
        {hint ? (
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

// ── 빈 화면 ──
// 아무것도 없을 때 "다음에 뭘 하면 되는지" 알려 줘요. 빈 화면은 행동으로 초대하는 자리예요.
export function EmptyState({
  emoji,
  title,
  body,
  action,
}: {
  emoji: string;
  title: string;
  body?: string;
  action?: ReactNode; // 보통 <Button size="md" .../>
}) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyBadge, { backgroundColor: theme.accentSoft }]}>
        <ThemedText style={styles.emptyEmoji}>{emoji}</ThemedText>
      </View>
      <ThemedText type="heading" style={styles.center}>
        {title}
      </ThemedText>
      {body ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          {body}
        </ThemedText>
      ) : null}
      {action}
    </View>
  );
}

// ── 등장 애니메이션 ──
// 화면이 처음 나타날 때 아래에서 살짝 떠오르며 나타나요.
// ⚠️ 한 화면에 한 번만 쓰세요. (모든 상자마다 쓰면 산만하고 흔한 느낌이 나요)
export function FadeIn({
  delay = 0,
  style,
  children,
}: {
  delay?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: Motion.slow,
      delay,
      easing: Easing.out(Easing.cubic), // 처음엔 빠르게, 끝에서 부드럽게 멈춰요
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [progress, delay]);
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0 : 12, 0],
  });
  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  button: {
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    minWidth: 44, // 손가락으로 누르기 좋은 최소 크기
  },
  buttonText: { fontWeight: 700 },
  off: { opacity: 0.45 },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.four,
    paddingHorizontal: Spacing.three,
  },
  emptyBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  emptyEmoji: { fontSize: 28, lineHeight: 34 },
});
