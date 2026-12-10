// 🎨 테마 고르기 (마이 탭)
// 테마마다 동그란 색 견본을 보여 주고, 누르면 앱 전체 색이 바로 바뀌어요.
// 고른 테마는 바깥 고리와 ✓ 표시가 톡 튀어나오듯 나타나서, 무엇을 골랐는지 한눈에 보여요.
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui-kit';
import { NATIVE_DRIVER, Spacing } from '@/constants/theme';
import { THEMES, type AppTheme } from '@/constants/themes';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { setThemeId, useAppTheme } from '@/hooks/use-theme';

export function ThemePicker() {
  const current = useAppTheme();
  return (
    // radiogroup: 화면 읽기 기능에 "여러 개 중 하나만 고르는 묶음"이라고 알려 줘요
    <View style={styles.row} accessibilityRole="radiogroup">
      {THEMES.map((item) => (
        <Swatch key={item.id} item={item} selected={item.id === current.id} />
      ))}
    </View>
  );
}

// 테마 견본 하나: 그 테마의 바탕색 동그라미 + 주인공 색 점 + 이름
function Swatch({ item, selected }: { item: AppTheme; selected: boolean }) {
  const colors = useAppTheme().colors; // 지금 앱에 쓰이는 색 (고리·✓·글자 색)
  const reduced = useReducedMotion();
  // pop: 0 = 안 고름, 1 = 고름. 고리와 ✓ 의 크기·진하기를 이 값 하나로 움직여요
  const [pop] = useState(() => new Animated.Value(selected ? 1 : 0));

  // 고른 상태가 바뀔 때마다 고리와 ✓ 를 스프링처럼 통통 튀게 보여 주거나 숨겨요
  useEffect(() => {
    const toValue = selected ? 1 : 0;
    if (reduced) {
      pop.setValue(toValue); // 동작 줄이기: 움직임 없이 바로
      return;
    }
    const animation = Animated.spring(pop, {
      toValue,
      speed: 16,
      bounciness: 10,
      useNativeDriver: NATIVE_DRIVER,
    });
    animation.start();
    return () => animation.stop(); // 빨리 또 누르면 하던 움직임은 멈추고 새로 시작해요
  }, [selected, reduced, pop]);

  const ringScale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] });

  return (
    <PressableScale
      onPress={() => setThemeId(item.id)}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${item.name} 테마`}
      style={styles.item}>
      <View style={styles.swatchBox}>
        {/* 고른 테마의 바깥 고리 */}
        <Animated.View
          style={[
            styles.ring,
            { borderColor: colors.accent, opacity: pop, transform: [{ scale: ringScale }] },
          ]}
        />
        {/* 색 견본: 그 테마의 바탕색 동그라미 안에 주인공 색 점 */}
        <View
          style={[
            styles.swatch,
            { backgroundColor: item.colors.background, borderColor: item.colors.border },
          ]}>
          <View style={[styles.dot, { backgroundColor: item.colors.accent }]}>
            <ThemedText style={styles.emoji}>{item.emoji}</ThemedText>
          </View>
        </View>
        {/* ✓ 표시 (오른쪽 아래) */}
        <Animated.View
          style={[
            styles.check,
            {
              backgroundColor: colors.accent,
              borderColor: colors.background,
              opacity: pop,
              transform: [{ scale: pop }],
            },
          ]}>
          <ThemedText style={[styles.checkText, { color: colors.onAccent }]}>✓</ThemedText>
        </Animated.View>
      </View>
      <ThemedText
        type={selected ? 'smallBold' : 'small'}
        numberOfLines={1}
        style={{ color: selected ? colors.accentText : colors.textSecondary }}>
        {item.name}
      </ThemedText>
    </PressableScale>
  );
}

const SWATCH_BOX = 64; // 고리까지 포함한 크기

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  item: { flex: 1, alignItems: 'center', gap: Spacing.one, paddingVertical: Spacing.one },
  swatchBox: {
    width: SWATCH_BOX,
    height: SWATCH_BOX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: SWATCH_BOX / 2,
    borderWidth: 2.5,
    pointerEvents: 'none', // 고리는 누르기를 막지 않아요
  },
  swatch: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 15, lineHeight: 19 },
  check: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2, // 바탕색 테두리로 견본과 살짝 떨어져 보이게
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  checkText: { fontSize: 11, lineHeight: 14, fontWeight: 800 },
});
