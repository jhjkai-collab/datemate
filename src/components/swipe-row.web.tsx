// 왼쪽으로 밀면 빨간 "지우기" 버튼이 나오는 줄 — 웹용 (안드로이드·아이폰 브라우저, 컴퓨터)
// 아이폰 앱(swipe-row.tsx)과 똑같이 "왼쪽으로 밀기 → 빨간 지우기 버튼"으로 동작해요.
// 왜 따로 만들었나요?
//   아이폰용 부품(ReanimatedSwipeable)을 웹에 그대로 쓰면, 카드 위에서 위아래로 밀어도
//   화면이 스크롤되지 않았어요. (카드가 손가락 움직임을 전부 가져가 버려요)
//   그래서 웹에서는 "옆으로 밀 때만" 카드가 움직이고, 위아래는 화면이 스크롤되게 직접 만들었어요.
//   손가락(휴대폰)과 마우스로 끌기(컴퓨터) 둘 다 돼요.
import { useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

// 아이폰용(swipe-row.tsx)과 똑같은 모양의 props예요.
type Props = { children: React.ReactNode; onDelete: () => void | Promise<unknown> };

const ACTION_WIDTH = 88 + Spacing.two; // 지우기 버튼 너비 + 카드와의 틈 (아이폰용과 같아요)
const OPEN_THRESHOLD = 40; // 40px 넘게 밀면 열린 채로 멈춰요 (아이폰용과 같아요)

export function SwipeRow({ children, onDelete }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  // x: 카드가 옆으로 밀린 거리 (0 = 제자리, -ACTION_WIDTH = 다 열림)
  const [x] = useState(() => new Animated.Value(0));
  // 끌기 읽는 도구는 화면이 처음 그려질 때 한 번만 만들어요 (아래 makeSwipe)
  const [open, setOpen] = useState(false); // 지우기 버튼이 열려 있는지 (화면에 반영하려고 state로도 둬요)
  const [swipe] = useState(() => makeSwipe(x, setOpen));

  // progress: 0(닫힘) → 1(다 열림). 미는 만큼 버튼이 커지고 진해져요.
  const progress = x.interpolate({
    inputRange: [-ACTION_WIDTH, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  return (
    // touchAction "pan-y" (styles.wrap): 위아래 스크롤은 브라우저에 맡기고, 옆으로 미는 것만 우리가 읽어요
    <View style={styles.wrap}>
      <Animated.View
        style={[
          styles.action,
          {
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
            transform: [
              {
                scale: reduced
                  ? 1
                  : progress.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }),
              },
            ],
          },
        ]}>
        <Pressable
          onPress={async () => {
            const removed = await onDelete();
            if (removed !== true) swipe.settle(false); // 안 지웠으면 제자리로
          }}
          accessibilityRole="button"
          accessibilityLabel="목록에서 지우기"
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.danger },
            pressed && styles.pressed,
          ]}>
          <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
            지우기
          </ThemedText>
        </Pressable>
      </Animated.View>
      {/* 카드 자체: 미는 만큼 왼쪽으로 움직여요 */}
      <Animated.View
        style={[styles.wrap, { transform: [{ translateX: x }] }]}
        {...swipe.responder.panHandlers}>
        {children}
        {/* 열려 있을 때 카드를 누르면: 만남으로 가지 않고 닫히기만 해요 (아이폰용과 같아요) */}
        {open && (
          <Pressable
            onPress={() => swipe.settle(false)}
            accessibilityLabel="지우기 버튼 닫기"
            style={StyleSheet.absoluteFill}
          />
        )}
      </Animated.View>
    </View>
  );
}

// 끌기 읽는 도구 + 열기/닫기 함수를 만들어요.
// opened(지금 열려 있는지)는 이 함수 안에만 있는 변수라, 화면을 다시 그려도 그대로 남아요.
function makeSwipe(x: Animated.Value, onOpenChange: (open: boolean) => void) {
  let opened = false;

  // 열기 / 닫기 (스프링으로 부드럽게)
  function settle(open: boolean) {
    opened = open;
    onOpenChange(open);
    Animated.spring(x, {
      toValue: open ? -ACTION_WIDTH : 0,
      speed: 20,
      bounciness: 0,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }

  // 손가락·마우스로 끈 거리 → 카드 위치 (friction 2: 손가락보다 절반 속도, 아이폰용과 같은 느낌)
  const positionFor = (dx: number) => (opened ? -ACTION_WIDTH : 0) + dx / 2;

  // PanResponder: 손가락·마우스 끌기를 읽는 React Native 기본 도구
  const responder = PanResponder.create({
    // "옆으로" 10px 넘게, 위아래보다 확실히 더 옆으로 움직였을 때만 카드가 끌기를 가져가요.
    // (위아래로 움직이면 그대로 화면 스크롤)
    // Capture: 카드 안의 버튼보다 먼저 가져가서, 밀다가 손을 떼도 카드가 열리지 않게 해요.
    onMoveShouldSetPanResponderCapture: (_e, g) =>
      Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderGrant: () => x.stopAnimation(),
    onPanResponderMove: (_e, g) =>
      x.setValue(Math.max(-ACTION_WIDTH, Math.min(0, positionFor(g.dx)))),
    onPanResponderRelease: (_e, g) =>
      // 열린 상태에서 살짝 누르기만 했으면 닫아요
      settle(Math.abs(g.dx) < 5 && opened ? false : positionFor(g.dx) < -OPEN_THRESHOLD),
    onPanResponderTerminate: () => settle(opened),
  });

  return { responder, settle };
}

const styles = StyleSheet.create({
  wrap: { touchAction: 'pan-y' },
  // 지우기 버튼은 카드 뒤 오른쪽에 숨어 있다가, 카드가 밀리면 드러나요
  action: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 88,
  },
  button: {
    flex: 1,
    borderRadius: Radius.lg, // 만남 카드와 같은 둥글기
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
});
