// 웹용 "삭제할 수 있는 줄". 마우스로 밀기는 불편해서, 오른쪽 위에 작은 ✕ 버튼을 둬요.
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

type Props = { children: React.ReactNode; onDelete: () => void };

export function SwipeRow({ children, onDelete }: Props) {
  return (
    <View>
      {children}
      {/* position: 'absolute' = 카드 위에 겹쳐서 오른쪽 위 구석에 놓아요 */}
      <Pressable onPress={onDelete} hitSlop={8} style={styles.close}>
        <ThemedText type="small" themeColor="textSecondary">
          ✕
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  close: { position: 'absolute', top: 10, right: 14, padding: 4 },
});
