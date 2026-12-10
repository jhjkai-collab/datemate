// 웹용 "지울 수 있는 줄". 마우스로 밀기는 불편해서, 카드 오른쪽 위에 작은 ✕ 버튼을 둬요.
// 마우스를 올리거나 누르면 빨갛게 바뀌어서 "지우는 버튼"이라는 걸 알려 줘요.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { alpha } from '@/components/ui-kit';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// 아이폰용(swipe-row.tsx)과 똑같은 모양의 props예요.
type Props = { children: React.ReactNode; onDelete: () => void | Promise<unknown> };

export function SwipeRow({ children, onDelete }: Props) {
  const theme = useTheme();
  const [hovered, setHovered] = useState(false); // 마우스가 ✕ 위에 있는지
  return (
    <View>
      {children}
      {/* position: 'absolute' = 카드 위에 겹쳐서 오른쪽 위 구석에 놓아요 */}
      <Pressable
        onPress={() => {
          onDelete();
        }}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        accessibilityRole="button"
        accessibilityLabel="목록에서 지우기"
        hitSlop={4} // 보이는 동그라미는 36px, 누르는 범위는 44px
        style={({ pressed }) => [
          styles.close,
          (hovered || pressed) && { backgroundColor: alpha(theme.danger, 0.12) },
        ]}>
        {({ pressed }) => (
          <ThemedText
            type="smallBold"
            style={{ color: hovered || pressed ? theme.danger : theme.textSecondary }}>
            ✕
          </ThemedText>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  close: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
