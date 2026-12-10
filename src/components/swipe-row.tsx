// 왼쪽으로 밀면 빨간 "지우기" 버튼이 나오는 줄.
// react-native-gesture-handler의 ReanimatedSwipeable(아이폰 메일 앱처럼 밀기) 부품을 써요.
// 웹(안드로이드·컴퓨터 브라우저)에서는 swipe-row.web.tsx 가 같은 동작을 해요. (위아래 스크롤이 막히지 않게)
import { Pressable, StyleSheet } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

// onDelete: "지우기"를 눌렀을 때 할 일.
// 약속(Promise)을 돌려주면 답이 올 때까지 버튼을 열어 둬요. (확인 창이 떠 있는 동안 어떤 줄인지 보이게)
// 답이 true(지웠어요)가 아니면 줄을 다시 닫아요.
type Props = { children: React.ReactNode; onDelete: () => void | Promise<unknown> };

export function SwipeRow({ children, onDelete }: Props) {
  return (
    <ReanimatedSwipeable
      friction={2} // 손가락보다 조금 느리게 따라와요 (자연스럽게)
      rightThreshold={40} // 40px 넘게 밀면 버튼이 열린 채로 멈춰요
      overshootRight={false}
      // 밀었을 때 오른쪽에 나오는 버튼. progress: 0(닫힘) → 1(다 열림), methods.close(): 다시 닫기
      renderRightActions={(progress, _translation, methods) => (
        <DeleteAction
          progress={progress}
          onPress={async () => {
            const removed = await onDelete();
            if (removed !== true) methods.close(); // 안 지웠으면 제자리로
          }}
        />
      )}>
      {children}
    </ReanimatedSwipeable>
  );
}

// 빨간 "지우기" 버튼. 미는 만큼 커지고 진해져서 "지우는 버튼"이라는 게 바로 보여요.
function DeleteAction({
  progress,
  onPress,
}: {
  progress: SharedValue<number>;
  onPress: () => void;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion(); // 동작 줄이기를 켰으면 크기는 그대로, 진하기만 바뀌어요

  // useAnimatedStyle: 손가락을 따라 매 순간 바뀌는 스타일 (화면을 다시 그리지 않고 바로 움직여요)
  // interpolate: progress 0 → 1 을 [시작값 → 끝값] 으로 바꿔요. CLAMP: 범위를 넘지 않게
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0.35, 1], Extrapolation.CLAMP),
    transform: [
      { scale: reduced ? 1 : interpolate(progress.value, [0, 1], [0.7, 1], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <Reanimated.View style={[styles.action, animatedStyle]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="목록에서 지우기"
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.danger },
          pressed && styles.pressed,
        ]}>
        {/* 빨간 바탕 위 글자: onAccent (밝은 테마는 흰색, 밤 테마는 진한 색이라 어느 테마든 잘 보여요) */}
        <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
          지우기
        </ThemedText>
      </Pressable>
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  action: { width: 88, marginLeft: Spacing.two },
  button: {
    flex: 1,
    borderRadius: Radius.lg, // 만남 카드와 같은 둥글기
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
});
