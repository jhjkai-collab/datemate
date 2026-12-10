// 칩(Chip): 눌러서 켜고 끄는 선택 버튼 "부품"이에요.
// 이렇게 부품(컴포넌트)으로 한 번 만들어 두면 취향, 일정 종류, 저장한 장소 거르기 등 여러 곳에서 똑같이 다시 쓸 수 있어요.
// 고르면: 주인공 색 바탕 + 글자 앞 ✓ 표시. 색을 잘 구별하지 못하는 사람도 ✓ 모양으로 "골랐다"는 걸 알 수 있어요.
import { useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui-kit';
import { NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

// 이 부품을 쓸 때 넘겨줘야 하는 값들(props)의 설계도
type ChipProps = {
  label: string; // 버튼에 보일 글자
  selected: boolean; // 지금 선택된 상태인지 (true/false)
  onPress: () => void; // 눌렀을 때 실행할 함수. "() => void"는 "아무것도 받지도 돌려주지도 않는 함수"라는 뜻
  accessibilityHint?: string; // (선택) 화면 읽기 기능(VoiceOver)이 덧붙여 읽어 줄 설명
};

// { label, selected, onPress } : 넘겨받은 props에서 필요한 값을 꺼내는 문법이에요.
export function Chip({ label, selected, onPress, accessibilityHint }: ChipProps) {
  const theme = useTheme();
  const reduced = useReducedMotion(); // "동작 줄이기"를 켠 사람에게는 톡 튀는 움직임을 빼요
  // ✓ 표시의 크기(1 = 원래 크기). 한 번만 만들어서 계속 써요.
  const [checkScale] = useState(() => new Animated.Value(1));

  function handlePress() {
    // 안 고른 칩을 누르면 곧 "고름" 상태가 돼요. 그때 ✓가 작게 시작해서 톡 튀어나오게 해요.
    if (!selected && !reduced) {
      checkScale.setValue(0.3);
      Animated.spring(checkScale, {
        toValue: 1,
        speed: 20,
        bounciness: 14, // 살짝 통통
        useNativeDriver: NATIVE_DRIVER,
      }).start();
    }
    onPress();
  }

  return (
    // PressableScale: 누르는 동안 살짝 작아졌다가 돌아오는 버튼 (components/ui-kit)
    <PressableScale
      onPress={handlePress}
      // 화면 읽기 기능이 "✓"는 빼고 글자만 읽고, "선택됨"을 따로 알려 줘요.
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        // 고르면 주인공 색 바탕, 아니면 연한 바탕 + 얇은 테두리
        selected
          ? { backgroundColor: theme.accent, borderColor: theme.accent }
          : { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}>
      {selected && (
        <Animated.Text
          style={[styles.check, { color: theme.onAccent, transform: [{ scale: checkScale }] }]}>
          ✓
        </Animated.Text>
      )}
      {/* 주인공 색 바탕 위 글자는 onAccent 색이어야 잘 읽혀요 */}
      <ThemedText
        type={selected ? 'smallBold' : 'small'}
        themeColor={selected ? 'onAccent' : 'text'}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44, // 손가락으로 누르기 좋은 최소 높이
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
  },
  check: { fontSize: 14, lineHeight: 20, fontWeight: 800 },
});
