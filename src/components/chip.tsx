// 칩(Chip): 눌러서 켜고 끄는 동그란 선택 버튼 "부품"이에요.
// 이렇게 부품(컴포넌트)으로 한 번 만들어 두면 예산, 취향 등 여러 곳에서 똑같이 다시 쓸 수 있어요.
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// 이 부품을 쓸 때 넘겨줘야 하는 값들(props)의 설계도
type ChipProps = {
  label: string; // 버튼에 보일 글자
  selected: boolean; // 지금 선택된 상태인지 (true/false)
  onPress: () => void; // 눌렀을 때 실행할 함수. "() => void"는 "아무것도 받지도 돌려주지도 않는 함수"라는 뜻
};

// { label, selected, onPress } : 넘겨받은 props에서 필요한 값을 꺼내는 문법이에요.
export function Chip({ label, selected, onPress }: ChipProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      // 화면 읽기 기능(VoiceOver)이 "선택됨"을 읽어 줄 수 있게 알려 줘요.
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        // 선택되면 테마 색 배경, 아니면 연한 배경
        { backgroundColor: selected ? theme.accent : theme.backgroundElement },
        pressed && { opacity: 0.7 },
      ]}>
      <ThemedText type="small" style={selected ? styles.selectedText : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999, // 아주 크게 주면 양 끝이 완전히 둥근 알약 모양이 돼요
  },
  selectedText: { color: '#ffffff', fontWeight: 700 },
});
