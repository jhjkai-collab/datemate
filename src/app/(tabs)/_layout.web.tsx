// 하단 탭(홈·마이) 틀 — 웹용이에요.
// 아이폰용 _layout.tsx는 아이폰 기본 탭 바(NativeTabs)를 쓰는데, 웹에서는 그게 화면 위쪽에 떠서 글자를 가려요.
// 그래서 웹에서는 Expo Router의 "직접 꾸미는 탭"(expo-router/ui)으로 아래쪽에 탭 바를 만들어요.
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function TabsLayout() {
  const theme = useTheme();
  return (
    <Tabs>
      {/* TabSlot: 지금 고른 탭의 화면이 들어가는 자리 */}
      <TabSlot />
      {/* TabList: 아래쪽 탭 버튼 줄 */}
      <TabList
        style={[
          styles.bar,
          { backgroundColor: theme.background, borderTopColor: theme.backgroundSelected },
        ]}>
        {/* asChild: TabTrigger가 안쪽 부품(TabButton)에 "눌렸는지(isFocused)" 정보를 넘겨줘요 */}
        <TabTrigger name="home" href="/home" asChild>
          <TabButton label="🏠 홈" />
        </TabTrigger>
        <TabTrigger name="my" href="/my" asChild>
          <TabButton label="🙂 마이" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

// 탭 버튼 하나. 지금 보고 있는 탭이면 진하게 보여요.
// onPress: 탭을 눌렀을 때 화면을 바꾸는 함수 (TabTrigger가 넘겨줘요)
function TabButton({ label, isFocused, onPress }: TabTriggerSlotProps & { label: string }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} style={styles.button}>
      {/* 선택된 탭은 테마 색 알약 배경 */}
      <ThemedText
        type={isFocused ? 'smallBold' : 'small'}
        style={[
          styles.label,
          isFocused && { color: theme.accent, backgroundColor: theme.accentSoft },
          !isFocused && { color: theme.textSecondary },
        ]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingBottom: Spacing.two, borderTopWidth: 1 },
  button: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two },
  label: { paddingVertical: Spacing.one, paddingHorizontal: Spacing.three, borderRadius: 999 },
});
