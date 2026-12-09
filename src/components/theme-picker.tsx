// 🎨 테마 고르기 (마이 탭)
// 테마마다 동그란 색 견본을 보여 주고, 누르면 앱 전체 색이 바로 바뀌어요.
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { THEMES } from '@/constants/themes';
import { setThemeId, useAppTheme } from '@/hooks/use-theme';

export function ThemePicker() {
  const current = useAppTheme();
  return (
    <View style={styles.row}>
      {THEMES.map((theme) => {
        const selected = theme.id === current.id;
        return (
          <Pressable
            key={theme.id}
            onPress={() => setThemeId(theme.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
            {/* 색 견본: 바탕색 동그라미 안에 주인공 색 하트. 고른 테마는 테두리가 생겨요 */}
            <View
              style={[
                styles.swatch,
                { backgroundColor: theme.colors.background },
                { borderColor: selected ? current.colors.accent : theme.colors.backgroundSelected },
              ]}>
              <View style={[styles.dot, { backgroundColor: theme.colors.accent }]}>
                <ThemedText style={styles.emoji}>{theme.emoji}</ThemedText>
              </View>
            </View>
            <ThemedText
              type="small"
              style={selected ? { color: current.colors.accent, fontWeight: 700 } : undefined}
              themeColor={selected ? undefined : 'textSecondary'}>
              {theme.name}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  item: { alignItems: 'center', gap: Spacing.one, flex: 1 },
  swatch: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 16, lineHeight: 20 },
});
