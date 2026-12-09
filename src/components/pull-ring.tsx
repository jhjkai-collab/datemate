// 맨 아래에서 더 당길 때 보이는 동그라미 로딩 표시예요.
// 점 12개를 동그랗게 놓고, 당긴 만큼(progress 0~1) 점이 하나씩 파랗게 켜져요.
// 다 차서 손을 떼면(loading) 빙글빙글 도는 표시로 바뀌어요.
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const BLUE = '#208AEF';
const DOTS = 12; // 동그라미를 이루는 점 개수
const RADIUS = 14; // 동그라미 반지름

type Props = {
  progress: number; // 0 = 안 당김, 1 = 다 당김
  loading: boolean; // 다 당기고 손을 떼서 늘리는 중
  hours: number; // 한 번에 늘어나는 시간
  onPress?: () => void; // 동그라미를 눌러도 늘어나게 (웹은 더 당기기가 안 돼서)
};

export function PullRing({ progress, loading, hours, onPress }: Props) {
  const theme = useTheme();
  const lit = Math.round(progress * DOTS); // 켜진 점 개수

  return (
    <Pressable onPress={onPress} disabled={loading} style={styles.wrap}>
      <View style={styles.ring}>
        {loading ? (
          <ActivityIndicator color={BLUE} />
        ) : (
          Array.from({ length: DOTS }, (_, k) => {
            // 점 k의 각도. 12시 방향(-90도)부터 시계 방향으로 돌아요.
            const angle = (k / DOTS) * 2 * Math.PI - Math.PI / 2;
            return (
              <View
                key={k}
                style={[
                  styles.dot,
                  {
                    // 동그라미 중심(RADIUS, RADIUS)에서 각도만큼 떨어진 위치 (삼각함수 cos, sin)
                    left: RADIUS + RADIUS * Math.cos(angle) - 3,
                    top: RADIUS + RADIUS * Math.sin(angle) - 3,
                    backgroundColor: k < lit ? BLUE : theme.backgroundSelected,
                  },
                ]}
              />
            );
          })
        )}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {loading
          ? '시간을 늘리는 중…'
          : progress >= 1
            ? `놓으면 ${hours}시간 늘어나요`
            : Platform.OS === 'web'
              ? `밑으로 끌거나 눌러서 ${hours}시간 늘리기`
              : `더 당기면 ${hours}시간 늘어나요`}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  ring: {
    width: RADIUS * 2,
    height: RADIUS * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { position: 'absolute', width: 6, height: 6, borderRadius: 3 },
});
