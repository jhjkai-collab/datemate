// 노란 "카카오로 로그인" 버튼 + 위의 작은 안내 한 줄.
// 첫 화면(app/index.tsx)과 홈 화면(app/(tabs)/home.tsx)에서 똑같은 모양으로 써요.
// 카카오 버튼 규칙: 노란 바탕(#FEE500) + 검은 말풍선 + 검은 글자 (테마 색과 상관없는 예외예요)
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui-kit';
import { Radius, Spacing } from '@/constants/theme';

const KAKAO_YELLOW = '#FEE500';
const KAKAO_BLACK = '#191919';

type Props = {
  onPress: () => void;
  busy?: boolean; // 카카오 창을 여는 중이면 빙글빙글
  hint?: string; // 버튼 위 안내 한 줄
};

export function KakaoLoginButton({
  onPress,
  busy = false,
  hint = '카카오로 시작하면 폰을 바꿔도 기록이 남아요',
}: Props) {
  return (
    <View style={styles.area}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {hint}
      </ThemedText>
      <PressableScale
        onPress={onPress}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="카카오로 로그인"
        accessibilityState={{ busy }}
        style={[styles.button, busy && styles.busy]}>
        {busy ? (
          <ActivityIndicator color={KAKAO_BLACK} />
        ) : (
          <>
            <KakaoSymbol />
            <ThemedText type="smallBold" style={styles.text}>
              카카오로 로그인
            </ThemedText>
          </>
        )}
      </PressableScale>
    </View>
  );
}

// 카카오 말풍선 그림: 동그란 말풍선 + 왼쪽 아래 작은 꼬리(세모)
// 그림 파일 없이 상자 두 개로 그려요.
function KakaoSymbol() {
  return (
    <View style={styles.symbol}>
      <View style={styles.bubble} />
      <View style={styles.tail} />
    </View>
  );
}

const styles = StyleSheet.create({
  // 작고 조용하게, 가운데 정렬
  area: { alignItems: 'center', gap: Spacing.two },
  center: { textAlign: 'center' },
  button: {
    minWidth: 168,
    height: 44, // 손가락으로 누르기 좋은 최소 크기
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.pill,
    backgroundColor: KAKAO_YELLOW,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  busy: { opacity: 0.7 },
  text: { color: KAKAO_BLACK },
  symbol: { width: 18, height: 18 },
  bubble: {
    position: 'absolute',
    top: 1,
    left: 0,
    width: 18,
    height: 14,
    borderRadius: 9,
    backgroundColor: KAKAO_BLACK,
  },
  // 테두리 세 개로 만드는 작은 세모 (아래를 가리키다가 살짝 왼쪽으로 기울여요)
  tail: {
    position: 'absolute',
    top: 12,
    left: 3,
    width: 0,
    height: 0,
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: KAKAO_BLACK,
    transform: [{ rotate: '25deg' }],
  },
});
