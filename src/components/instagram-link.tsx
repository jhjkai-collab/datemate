// 📷 화면 구석에 작게 놓는 인스타그램 링크. 누르면 인스타 계정으로 가요.
// 주소는 constants/links.ts 한 곳에서 바꿔요.
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from '@/constants/links';
import { openSafeUrl } from '@/utils/safe-url';

export function InstagramLink() {
  return (
    <Pressable
      onPress={() => openSafeUrl(INSTAGRAM_URL)}
      accessibilityRole="link"
      accessibilityLabel={`데이트메이트 코리아 인스타그램 @${INSTAGRAM_HANDLE} 열기`}
      hitSlop={Spacing.two} // 글자가 작아도 손가락으로 누르기 쉽게
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <ThemedText type="caption" themeColor="textSecondary">
        📷 데이트메이트 코리아 @{INSTAGRAM_HANDLE}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'center', paddingVertical: Spacing.one },
  pressed: { opacity: 0.5 },
});
