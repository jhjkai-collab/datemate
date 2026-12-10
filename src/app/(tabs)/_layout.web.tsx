// 하단 탭(홈·마이) 틀 — 웹용이에요.
// 아이폰용 _layout.tsx는 아이폰 기본 탭 바(NativeTabs)를 쓰는데, 웹에서는 그게 화면 위쪽에 떠서 글자를 가려요.
// 그래서 웹에서는 Expo Router의 "직접 꾸미는 탭"(expo-router/ui)으로 아래쪽에 탭 바를 만들어요.
// 고른 탭은 ① 아이콘 뒤 연한 알약 ② 진한 주인공 색 굵은 글자로 한눈에 보여요.
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui-kit';
import { Motion, NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets(); // 아이폰 사파리 아래쪽 막대에 글자가 가리지 않게 띄울 높이
  return (
    <Tabs>
      {/* TabSlot: 지금 고른 탭의 화면이 들어가는 자리 */}
      {/* style: 탭 화면이 남은 높이만큼만 차지하게 해요. 기본값(flexShrink: 0)은 내용만큼 길어져서
          마이 탭처럼 내용이 길면 화면 밖으로 넘치고, 스크롤이 안 되고 아래 탭 줄도 밀려났어요. */}
      <TabSlot style={styles.slot} />
      {/* TabList: 아래쪽 탭 버튼 줄 (role="tablist": 화면 읽기 프로그램에 "탭 목록"이라고 알려 줘요) */}
      <TabList
        role="tablist"
        style={[
          styles.bar,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, Spacing.two),
          },
        ]}>
        {/* asChild: TabTrigger가 안쪽 부품(TabButton)에 "고른 탭인지(isFocused)" 정보를 넘겨줘요 */}
        <TabTrigger name="home" href="/home" asChild>
          <TabButton icon="🏠" label="홈" />
        </TabTrigger>
        <TabTrigger name="my" href="/my" asChild>
          <TabButton icon="👤" label="마이" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

// 탭 버튼 하나.
// - 고른 탭: 아이콘 뒤에 연한 알약이 옆으로 퍼지며 나타나고, 글자가 진한 주인공 색으로 굵어져요.
// - 안 고른 탭: 아이콘은 살짝 흐리게, 글자는 흐린 글자 색.
// onPress: 탭을 눌렀을 때 화면을 바꾸는 함수 (TabTrigger가 넘겨줘요)
function TabButton({
  icon,
  label,
  isFocused = false,
  onPress,
}: TabTriggerSlotProps & { icon: string; label: string }) {
  const theme = useTheme();
  const reduced = useReducedMotion(); // "동작 줄이기"를 켰으면 알약이 바로 나타나요
  const [shown] = useState(() => new Animated.Value(isFocused ? 1 : 0)); // 알약이 보이는 정도 (0~1)

  // 탭을 고르면(사람이 눌렀을 때) 알약이 240ms 동안 부드럽게 나타나요
  useEffect(() => {
    Animated.timing(shown, {
      toValue: isFocused ? 1 : 0,
      duration: reduced ? 0 : Motion.base,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [shown, isFocused, reduced]);

  // 0 → 1 로 바뀔 때 알약 너비가 40% → 100% 로 퍼져요
  const pillScale = shown.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });

  return (
    <PressableScale
      onPress={onPress}
      role="tab"
      aria-selected={isFocused} // 화면 읽기 프로그램에 "선택됨"을 알려 줘요
      accessibilityLabel={label}
      style={styles.button}>
      <View style={styles.iconBox}>
        <Animated.View
          style={[
            styles.pill,
            {
              backgroundColor: theme.accentSoft,
              opacity: shown,
              transform: [{ scaleX: pillScale }],
            },
          ]}
        />
        <ThemedText style={[styles.icon, !isFocused && styles.iconIdle]}>{icon}</ThemedText>
      </View>
      <ThemedText
        type="caption"
        themeColor={isFocused ? 'accentText' : 'textSecondary'}
        style={isFocused && styles.labelOn}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // 남은 높이만 쓰고(flex: 1), 내용이 길어도 늘어나지 않게(minHeight: 0) → 안쪽 스크롤이 동작해요
  slot: { flex: 1, flexShrink: 1, minHeight: 0 },
  bar: { flexDirection: 'row', paddingTop: Spacing.one, borderTopWidth: 1 },
  // 탭 버튼: 손가락으로 누르기 좋게 높이 56 이상
  button: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.half,
    cursor: 'pointer',
  },
  iconBox: { width: 64, height: 32, alignItems: 'center', justifyContent: 'center' },
  // 아이콘 뒤 알약 (상자를 꽉 채워요)
  pill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: Radius.pill,
  },
  icon: { fontSize: 18, lineHeight: 24 },
  iconIdle: { opacity: 0.55 },
  labelOn: { fontWeight: 800 },
});
