// 맨 아래에서 더 당길 때 보이는 동그라미예요.
// 점 12개를 동그랗게 놓고, 당긴 만큼(progress 0~1) 점이 시계 방향으로 부드럽게 차올라요.
// 다 차면 동그라미가 "톡" 커져서 "이제 놓아도 돼요"를 알려 주고,
// 손을 떼면(loading) 빙글빙글 도는 표시로 바뀌어요.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Platform, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui-kit';
import { NATIVE_DRIVER, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

const DOTS = 12; // 동그라미를 이루는 점 개수
const RADIUS = 18; // 동그라미 반지름 (가운데에서 점까지)
const DOT = 7; // 점 하나의 크기

type Props = {
  progress: number; // 0 = 안 당김, 1 = 다 당김
  loading: boolean; // 다 당기고 손을 떼서 늘리는 중
  hours: number; // 한 번에 늘어나는 시간
  onPress?: () => void; // 동그라미를 눌러도 늘어나게 (웹은 더 당기기가 안 돼서)
};

export function PullRing({ progress, loading, hours, onPress }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const full = progress >= 1; // 다 찼는지
  // 점 몇 개만큼 찼는지 (소수점까지). 예) 3.5 = 점 3개는 다 켜지고 4번째 점은 반쯤 켜져요
  const amount = Math.max(0, Math.min(1, progress)) * DOTS;

  // 다 차면 동그라미가 살짝 커졌다가 돌아와요. (손을 떼도 된다는 신호)
  const [pop] = useState(() => new Animated.Value(1)); // 한 번만 만들어서 계속 써요
  useEffect(() => {
    if (reduced) return; // "동작 줄이기"를 켠 사람에게는 튀는 움직임을 빼요
    Animated.spring(pop, {
      toValue: full ? 1.15 : 1,
      speed: 28,
      bounciness: 12, // 살짝 통통
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [full, pop, reduced]);

  // 지금 상태에 맞는 안내 글자
  const label = loading
    ? `${hours}시간 더 펼치는 중…`
    : full
      ? `놓으면 ${hours}시간 더 보여요`
      : Platform.OS === 'web'
        ? `눌러서 ${hours}시간 더 보기`
        : `더 당기거나 눌러서 ${hours}시간 더 보기`;
  const labelColor = full || loading ? theme.accentText : theme.textSecondary;

  return (
    <PressableScale
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={`타임라인 ${hours}시간 더 보기`}
      accessibilityState={{ busy: loading }}
      style={styles.wrap}>
      <Animated.View style={[styles.ring, { transform: [{ scale: pop }] }]}>
        {loading ? (
          <ActivityIndicator color={theme.accent} />
        ) : (
          <>
            {Array.from({ length: DOTS }, (_, k) => {
              // 점 k의 각도. 12시 방향(-90도)부터 시계 방향으로 돌아요.
              const angle = (k / DOTS) * 2 * Math.PI - Math.PI / 2;
              const on = Math.max(0, Math.min(1, amount - k)); // 이 점이 켜진 정도 (0~1)
              return (
                <View
                  key={k}
                  style={[
                    styles.dot,
                    {
                      // 동그라미 중심(RADIUS, RADIUS)에서 각도만큼 떨어진 위치 (삼각함수 cos, sin)
                      left: RADIUS + RADIUS * Math.cos(angle) - DOT / 2,
                      top: RADIUS + RADIUS * Math.sin(angle) - DOT / 2,
                      backgroundColor: theme.backgroundSelected,
                    },
                  ]}>
                  {/* 위에 겹친 주인공 색 점: 켜진 만큼 진해지고 커져요 → 뚝뚝 끊기지 않고 부드럽게 차올라요 */}
                  <View
                    style={[
                      styles.dotFill,
                      {
                        backgroundColor: theme.accent,
                        opacity: on,
                        transform: [{ scale: 0.4 + 0.6 * on }],
                      },
                    ]}
                  />
                </View>
              );
            })}
            {/* 가운데: 몇 시간 늘어나는지 */}
            <ThemedText type="caption" style={{ color: labelColor }}>
              +{hours}
            </ThemedText>
          </>
        )}
      </Animated.View>
      <ThemedText type={full ? 'smallBold' : 'small'} style={{ color: labelColor }}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.four,
    minHeight: 44, // 손가락으로 누르기 좋은 최소 크기
  },
  ring: {
    width: RADIUS * 2,
    height: RADIUS * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    overflow: 'hidden',
  },
  dotFill: { flex: 1, borderRadius: DOT / 2 },
});
