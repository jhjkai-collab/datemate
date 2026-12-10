// ⏰ 시간 바퀴: 00:00부터 23:30까지 30분 칸이 옆으로 빙글빙글 이어져요.
// - 가게 카드 넘기기(place-carousel.tsx)와 같은 움직임: 가운데 칸은 크고 또렷하게,
//   옆 칸은 작아지고 살짝 기울어지고 흐린 막이 덮여요.
// - 끝이 없어요: 23:30 다음에 다시 00:00이 와요. (목록을 3번 이어 붙여 두고,
//   멈출 때마다 몰래 가운데 묶음으로 옮겨서 "끝"에 닿지 않게 해요)
// - 손을 떼고 멈춘 칸 = 고른 시간이에요. 칸을 눌러도 그 칸으로 굴러가서 골라져요.
import { useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const STEP_MIN = 30; // 칸 간격 (30분)
const SLOTS = (24 * 60) / STEP_MIN; // 하루 칸 수 (48칸)
const COPIES = 3; // 목록을 3번 이어 붙여요 (앞 묶음 · 가운데 묶음 · 뒤 묶음)
const ITEM_W = 76; // 칸 하나 너비
const GAP = Spacing.two; // 칸 사이 틈
const INTERVAL = ITEM_W + GAP; // 한 칸 넘어갈 때 움직이는 거리
const SIDE_OPACITY = 0.4; // 옆 칸의 진하기 (가운데는 1)
const SIDE_SCALE = 0.84; // 옆 칸 크기 (가운데는 1, 가게 카드와 같아요)
const NEAR = 8; // 지금 가운데 칸에서 양옆으로 이만큼만 움직임을 계산해요 (먼 칸은 어차피 화면 밖)

// 웹에서는 snapToInterval이 동작하지 않아서, 브라우저의 "스크롤 자석"(CSS scroll-snap)을 직접 켜요.
// 이게 없으면 손을 떼도 미끄러지듯 흘러가다가 나중에 탁 튀어서 버벅이는 느낌이 났어요.
const WEB_SNAP_ROW = (Platform.OS === 'web' ? { scrollSnapType: 'x mandatory' } : {}) as ViewStyle;
const WEB_SNAP_ITEM = (Platform.OS === 'web' ? { scrollSnapAlign: 'center' } : {}) as ViewStyle;
const SETTLE_MS = 140; // 스크롤이 이만큼 멈춰 있으면 "멈췄다"고 봐요

type Props = {
  meetAt: Date; // 지금 고른 날짜·시각
  onPick: (minuteOfDay: number) => void; // 새 시간을 고르면 "하루 중 몇 분째"를 알려 줘요 (예: 19:00 → 1140)
};

// 하루 중 몇 분째 → "19:00"
function label(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

// 그날 그 시각이 이미 지났는지 (오늘을 고른 경우)
function isPast(day: Date, minute: number): boolean {
  const time = new Date(day);
  time.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return time < new Date();
}

export function TimeWheel({ meetAt, onPick }: Props) {
  const theme = useTheme();
  const [width, setWidth] = useState(0); // 바퀴가 화면에서 차지하는 너비
  const [scrollX] = useState(() => new Animated.Value(0)); // 지금 스크롤 위치
  const scrollRef = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placed = useRef(false); // 처음 한 번 고른 시간으로 옮겨 뒀는지
  const [centerIndex, setCenterIndex] = useState<number | null>(null); // 지금 가운데 있는 칸 (전체 목록 기준)

  // 지금 고른 시각이 몇 번째 칸인지 (30분 칸에 안 맞으면 가까운 칸으로)
  const selectedSlot =
    Math.round((meetAt.getHours() * 60 + meetAt.getMinutes()) / STEP_MIN) % SLOTS;

  // 가운데 묶음 안의 칸 번호 → 스크롤 위치
  const offsetOf = (index: number) => index * INTERVAL;

  function onLayout(event: LayoutChangeEvent) {
    setWidth(event.nativeEvent.layout.width);
  }

  // 처음 그려졌을 때: 고른 시간이 가운데 묶음에서 가운데 오게 옮겨요.
  // 웹은 막 나타나는 중에 옮기면 무시될 때가 있어서 그림이 그려진 뒤 한 번 더 옮겨요.
  function placeOnce() {
    if (placed.current || !width) return;
    placed.current = true;
    const x = offsetOf(SLOTS + selectedSlot);
    setCenterIndex(SLOTS + selectedSlot);
    const go = () => scrollRef.current?.scrollTo({ x, animated: false });
    go();
    requestAnimationFrame(go);
    setTimeout(go, 150);
  }

  // 손을 떼고 멈췄을 때: 가장 가까운 칸에 딱 맞추고, 그 시간을 골라요.
  function settle(x: number) {
    let index = Math.round(x / INTERVAL);
    // 앞·뒤 묶음까지 갔으면 같은 시간의 가운데 묶음 칸으로 몰래 옮겨요 (눈에는 똑같아 보여요)
    if (index < SLOTS || index >= SLOTS * 2) {
      index = SLOTS + (((index % SLOTS) + SLOTS) % SLOTS);
      scrollRef.current?.scrollTo({ x: offsetOf(index), animated: false });
    } else if (Math.abs(x - offsetOf(index)) > 1) {
      scrollRef.current?.scrollTo({ x: offsetOf(index), animated: true }); // 칸 사이에 멈췄으면 딱 맞추기
    }
    setCenterIndex(index);
    const slot = index % SLOTS;
    if (isPast(meetAt, slot * STEP_MIN)) {
      // 오늘의 이미 지난 시간이면: 아직 안 지난 첫 칸으로 굴러가요
      const next = Array.from({ length: SLOTS }, (_, i) => i).find(
        (i) => !isPast(meetAt, i * STEP_MIN),
      );
      if (next !== undefined) {
        scrollRef.current?.scrollTo({ x: offsetOf(SLOTS + next), animated: true });
        if (next !== selectedSlot) onPick(next * STEP_MIN);
      }
      return;
    }
    if (slot !== selectedSlot) onPick(slot * STEP_MIN);
  }

  // 스크롤할 때마다: 위치를 애니메이션 값에 넣고, 잠깐 멈추면 settle
  // (가까운 칸 17개만 이 값을 따라 움직여서 가벼워요)
  function onScroll(event: { nativeEvent: { contentOffset: { x: number } } }) {
    const x = event.nativeEvent.contentOffset.x;
    scrollX.setValue(x);
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => settle(x), SETTLE_MS);
  }

  // 칸을 눌렀을 때: 그 칸으로 굴러가요 (멈추면 settle이 골라 줘요)
  function tap(index: number) {
    scrollRef.current?.scrollTo({ x: offsetOf(index), animated: true });
  }

  const sidePad = Math.max(0, (width - ITEM_W) / 2); // 첫 칸·마지막 칸도 가운데 올 수 있게

  return (
    <View onLayout={onLayout} style={styles.wrap}>
      {width > 0 && (
        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          style={WEB_SNAP_ROW}
          showsHorizontalScrollIndicator={false}
          snapToInterval={INTERVAL}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={onScroll}
          onContentSizeChange={placeOnce}
          accessibilityLabel={`만나는 시간 ${label(selectedSlot * STEP_MIN)}. 옆으로 넘겨서 바꿔요`}
          contentContainerStyle={{
            paddingHorizontal: sidePad,
            paddingVertical: Spacing.two,
            gap: GAP,
          }}>
          {Array.from({ length: SLOTS * COPIES }, (_, index) => {
            const minute = (index % SLOTS) * STEP_MIN;
            const past = isPast(meetAt, minute);
            const on = index % SLOTS === selectedSlot;
            // 가까운 칸만 스크롤을 따라 움직여요. 먼 칸은 "옆 칸 모양"으로 가만히 (계산을 크게 줄여요)
            const near = centerIndex === null || Math.abs(index - centerIndex) <= NEAR;
            const center = offsetOf(index);
            const inputRange = [center - INTERVAL, center, center + INTERVAL];
            const scale = near
              ? scrollX.interpolate({
                  inputRange,
                  outputRange: [SIDE_SCALE, 1, SIDE_SCALE],
                  extrapolate: 'clamp',
                })
              : SIDE_SCALE;
            const opacity = near
              ? scrollX.interpolate({
                  inputRange,
                  outputRange: [SIDE_OPACITY, 1, SIDE_OPACITY],
                  extrapolate: 'clamp',
                })
              : SIDE_OPACITY;
            const glow = near
              ? scrollX.interpolate({ inputRange, outputRange: [0, 1, 0], extrapolate: 'clamp' })
              : 0;
            return (
              <Animated.View
                key={index}
                style={[WEB_SNAP_ITEM, { opacity: past ? 0.2 : opacity, transform: [{ scale }] }]}>
                <Pressable
                  onPress={() => tap(index)}
                  disabled={past}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: past }}
                  accessibilityLabel={`${label(minute)}${on ? ', 고름' : ''}`}
                  style={[
                    styles.item,
                    {
                      backgroundColor: theme.backgroundElement,
                      borderColor: on ? theme.accent : theme.border,
                    },
                  ]}>
                  {/* 가운데 칸 물들이기: 가게 카드처럼 연한 주인공 색 */}
                  <Animated.View
                    style={[styles.fill, { backgroundColor: theme.accentSoft, opacity: glow }]}
                  />
                  <ThemedText
                    type="smallBold"
                    style={[styles.text, { color: on ? theme.accentText : theme.text }]}>
                    {label(minute)}
                  </ThemedText>
                </Pressable>
              </Animated.View>
            );
          })}
        </Animated.ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: 64 },
  item: {
    width: ITEM_W,
    height: 48, // 손가락으로 누르기 좋은 크기
    borderRadius: Radius.pill,
    borderWidth: 1.5, // 고른 칸은 주인공 색 테두리
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden', // 물들이기·흐린 막이 둥근 모서리 밖으로 안 나가게
  },
  fill: StyleSheet.absoluteFill,
  text: { fontVariant: ['tabular-nums'] },
});
