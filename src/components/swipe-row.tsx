// 왼쪽으로 밀면 빨간 "삭제" 버튼이 나오는 줄 (아이폰용).
// react-native-gesture-handler의 ReanimatedSwipeable(아이폰 메일 앱처럼 밀기) 부품을 써요.
// 웹에서는 swipe-row.web.tsx 가 대신 쓰여요. (마우스로 밀기는 불편해서 ✕ 버튼)
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';

type Props = { children: React.ReactNode; onDelete: () => void };

export function SwipeRow({ children, onDelete }: Props) {
  return (
    <ReanimatedSwipeable
      friction={2} // 손가락보다 조금 느리게 따라와요 (자연스럽게)
      rightThreshold={40} // 40px 넘게 밀면 버튼이 열린 채로 멈춰요
      overshootRight={false}
      // 밀었을 때 오른쪽에 나오는 버튼. methods.close(): 다시 닫기
      renderRightActions={(_progress, _translation, methods) => (
        <Pressable
          onPress={() => {
            methods.close();
            onDelete();
          }}
          style={styles.delete}>
          <ThemedText type="smallBold" style={styles.white}>
            삭제
          </ThemedText>
        </Pressable>
      )}>
      {children}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  delete: {
    width: 88,
    marginLeft: 8,
    borderRadius: 16,
    backgroundColor: '#E5484D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  white: { color: '#ffffff' },
});
