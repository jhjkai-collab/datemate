// 좌우로 넘기면서 장소를 고르는 카드 줄이에요. (디자인 v1)
//
// ✨ 이번 디자인에서 달라진 점
// 1) 가운데 카드만 또렷하고, 양옆 카드는 비스듬히 돌아가 있고 반투명한 막이 덮인 것처럼 흐릿해요.
//    넘기면 카드가 원통(룰렛)을 따라 도는 것처럼 기울고 커졌다 작아져요.
// 2) "🎰 룰렛 돌리기" 버튼: 카드가 빠르게 왔다 갔다 돌다가 천천히 멈춰서 한 곳을 골라 줘요.
//
// 원리: 스크롤 위치(scrollX)를 Animated 값으로 받아서, 카드마다 "가운데에서 얼마나 떨어졌는지"에 따라
// 기울기·크기·흐림 정도를 계산(interpolate)해요. 계산은 폰의 화면 담당(네이티브)이 해서 부드러워요.
import { useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Place } from '@/types/place';
import { showAlert } from '@/utils/dialog';
import { toggleFavorite, useFavoriteIds } from '@/utils/favorites';
import { googleMapUrl, kakaoMapUrl, naverMapUrl } from '@/utils/map-links';
import { openSafeUrl } from '@/utils/safe-url';

const GAP = Spacing.two; // 카드 사이 간격
const VEIL = 0.62; // 옆 카드를 덮는 막의 진하기 (0 = 투명, 1 = 안 보임)
const SPIN_MS = 2600; // 룰렛이 도는 시간 (밀리초)
const NATIVE = Platform.OS !== 'web'; // 웹은 네이티브 애니메이션을 못 써요

type Props = {
  places: Place[];
  myPickId: string | null; // 내가 고른 장소 id
  pickers: Record<string, string[]>; // 장소 id → 그 장소를 고른 사람 닉네임들
  confirmedId: string | null; // 확정된 장소 id
  canConfirm: boolean; // 확정 버튼을 보여 줄지 (만든 사람만)
  onPick: (place: Place) => void;
  onConfirm: (place: Place) => void;
};

// 룰렛 경로 계산: 0 → 끝 → 0 → 끝 … 처럼 "왔다 갔다" 하는 위치. p = 지나온 칸 수, n = 카드 수
function pingPong(p: number, n: number): number {
  const period = 2 * (n - 1);
  const m = ((p % period) + period) % period;
  return m <= n - 1 ? m : period - m;
}

export function PlaceCarousel({
  places,
  myPickId,
  pickers,
  confirmedId,
  canConfirm,
  onPick,
  onConfirm,
}: Props) {
  const theme = useTheme();
  const favoriteIds = useFavoriteIds(); // 내가 ❤️ 저장한 장소들

  const [width, setWidth] = useState(0); // 카드 줄의 너비 (화면에 그려진 뒤 알 수 있어요)
  const [spinning, setSpinning] = useState(false);
  const [landedId, setLandedId] = useState<string | null>(null); // 룰렛이 멈춘 카드
  const scrollRef = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const [scrollX] = useState(() => new Animated.Value(0)); // 지금 스크롤 위치 (한 번만 만들어요)
  const indexRef = useRef(0); // 지금 가운데 있는 카드 번호

  // 카드 크기: 줄 너비의 64% (170~260). 양옆 카드가 살짝 보이게 하려고 일부러 작게 했어요.
  // 가운데 정렬을 위해 양옆에 여백(sidePad)을 줘요.
  const card = Math.min(260, Math.max(170, width * 0.64));
  const interval = card + GAP; // 카드 한 칸의 길이
  const sidePad = Math.max(0, (width - card) / 2);

  function onLayout(event: LayoutChangeEvent) {
    setWidth(event.nativeEvent.layout.width);
  }

  // 하트 누르기: 저장 ↔ 취소
  async function handleHeart(place: Place) {
    try {
      await toggleFavorite(place);
    } catch (error) {
      const message = error instanceof Object && 'message' in error ? String(error.message) : '';
      showAlert(
        '저장하지 못했어요',
        message.includes('너무 많아요') ? message : '잠시 후 다시 해 주세요.',
      );
    }
  }

  // 🎰 룰렛 돌리기
  function spin() {
    const n = places.length;
    if (n < 2 || spinning || width === 0) return;
    setSpinning(true);
    setLandedId(null);
    const start = indexRef.current;
    const target = Math.floor(Math.random() * n); // 멈출 카드 (무작위)
    const period = 2 * (n - 1);
    // 두 바퀴 이상 왔다 갔다 한 뒤 target에서 멈추도록 이동할 칸 수를 계산해요
    const forwardTo = (to: number) => (to >= start ? to - start : period - to - start);
    let steps = 2 * period + forwardTo(target);
    if (pingPong(start + steps, n) !== target) steps = 2 * period + (period - target - start);

    const progress = new Animated.Value(0);
    // 진행 정도(0→1)가 바뀔 때마다 스크롤 위치를 직접 옮겨요
    const id = progress.addListener(({ value }) => {
      const p = start + value * steps;
      scrollRef.current?.scrollTo({ x: pingPong(p, n) * interval, animated: false });
    });
    // Easing.out(cubic): 처음엔 빠르게, 끝으로 갈수록 천천히 → 룰렛이 멈추는 느낌
    Animated.timing(progress, {
      toValue: 1,
      duration: SPIN_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      progress.removeListener(id);
      scrollRef.current?.scrollTo({ x: target * interval, animated: true });
      indexRef.current = target;
      setSpinning(false);
      setLandedId(places[target].id);
    });
  }

  return (
    <View onLayout={onLayout} style={styles.wrap}>
      {/* 룰렛 버튼 (카드가 2개 이상일 때) */}
      {places.length > 1 && (
        <Pressable
          onPress={spin}
          disabled={spinning}
          style={({ pressed }) => [
            styles.spin,
            { backgroundColor: theme.accentSoft },
            (pressed || spinning) && { opacity: 0.6 },
          ]}>
          <ThemedText type="small" style={[styles.bold, { color: theme.accent }]}>
            {spinning ? '🎰 두근두근…' : '🎰 룰렛 돌리기'}
          </ThemedText>
        </Pressable>
      )}

      {width > 0 && (
        // horizontal: 가로로 스크롤. snapToInterval: 손을 떼면 카드 한 장 단위로 딱 멈춰요.
        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={interval}
          decelerationRate="fast"
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingHorizontal: sidePad, gap: GAP }}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
            useNativeDriver: NATIVE,
          })}
          onMomentumScrollEnd={(event) => {
            indexRef.current = Math.round(event.nativeEvent.contentOffset.x / interval);
          }}>
          {places.map((place, i) => {
            const mine = place.id === myPickId;
            const confirmed = place.id === confirmedId;
            const landed = place.id === landedId;
            const who = pickers[place.id] ?? [];
            // 이 카드가 가운데일 때의 스크롤 위치를 기준으로, 양옆으로 한 칸씩
            const inputRange = [(i - 1) * interval, i * interval, (i + 1) * interval];
            const rotateY = scrollX.interpolate({
              inputRange,
              outputRange: ['40deg', '0deg', '-40deg'],
              extrapolate: 'clamp',
            });
            const scale = scrollX.interpolate({
              inputRange,
              outputRange: [0.84, 1, 0.84],
              extrapolate: 'clamp',
            });
            const translateY = scrollX.interpolate({
              inputRange,
              outputRange: [16, 0, 16],
              extrapolate: 'clamp',
            });
            // 옆 카드를 가운데 쪽으로 살짝 당겨서 더 잘 보이게 (룰렛 바퀴처럼 모여 보여요)
            const translateX = scrollX.interpolate({
              inputRange,
              outputRange: [-card * 0.1, 0, card * 0.1],
              extrapolate: 'clamp',
            });
            // 흐린 막: 가운데면 0(걷힘), 옆이면 VEIL(덮임)
            const blind = scrollX.interpolate({
              inputRange,
              outputRange: [VEIL, 0, VEIL],
              extrapolate: 'clamp',
            });
            // 가운데 카드 물들이기: 가운데면 1(연한 주인공 색), 옆이면 0
            const glow = scrollX.interpolate({
              inputRange,
              outputRange: [0, 1, 0],
              extrapolate: 'clamp',
            });
            return (
              <Animated.View
                key={place.id}
                style={[
                  styles.card,
                  {
                    width: card,
                    backgroundColor: theme.backgroundElement,
                    transform: [
                      { perspective: 800 },
                      { translateX },
                      { rotateY },
                      { scale },
                      { translateY },
                    ],
                  },
                  (mine || confirmed || landed) && { borderColor: theme.accent, borderWidth: 2 },
                ]}>
                {/* 가운데 카드만 연한 주인공 색으로 살짝 물들여서 "지금 이 가게"인 걸 알려 줘요 (글자 뒤에 깔려요) */}
                <Animated.View
                  pointerEvents="none"
                  style={[styles.blind, { backgroundColor: theme.accentSoft, opacity: glow }]}
                />
                {landed && (
                  <ThemedText type="small" style={[styles.bold, { color: theme.accent }]}>
                    🎯 오늘은 여기 어때요?
                  </ThemedText>
                )}
                {/* 이름 + 하트. 직접 적은 항목(지도 주소 없음)은 저장할 수 없어서 하트를 숨겨요 */}
                <View style={styles.titleRow}>
                  <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
                    {place.name}
                  </ThemedText>
                  {place.kakaoUrl !== '' && (
                    <Pressable
                      onPress={() => handleHeart(place)}
                      hitSlop={10} // 손가락이 조금 빗나가도 눌리게
                      style={({ pressed }) => pressed && { opacity: 0.5 }}>
                      <ThemedText>{favoriteIds.has(place.id) ? '❤️' : '🤍'}</ThemedText>
                    </Pressable>
                  )}
                </View>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                  {/* 직접 적은 항목은 주소가 없어서 분류만 보여 줘요 */}
                  {place.address ? `${place.category} · ${place.address}` : place.category}
                </ThemedText>
                {/* 누가 골랐는지 */}
                <ThemedText type="small" style={{ color: theme.accent }} numberOfLines={1}>
                  {confirmed ? '✅ 확정 ' : ''}
                  {who.length > 0 ? `🙋 ${who.join(', ')}` : ' '}
                </ThemedText>

                {/* 지도 버튼: 리뷰 확인용. 직접 적은 항목(지도 주소 없음)은 숨겨요 */}
                {place.kakaoUrl !== '' && (
                  <View style={styles.links}>
                    {[
                      { label: '카카오', url: kakaoMapUrl(place) },
                      { label: '네이버', url: naverMapUrl(place) },
                      { label: '구글', url: googleMapUrl(place) },
                    ].map((link) => (
                      <Pressable
                        key={link.label}
                        onPress={() => openSafeUrl(link.url)}
                        style={({ pressed }) => [
                          styles.pill,
                          { borderColor: theme.backgroundSelected },
                          pressed && { opacity: 0.5 },
                        ]}>
                        <ThemedText type="small">{link.label}</ThemedText>
                      </Pressable>
                    ))}
                  </View>
                )}

                {/* 고르기 / 확정 버튼 */}
                <View style={styles.links}>
                  <Pressable
                    onPress={() => onPick(place)}
                    style={({ pressed }) => [
                      styles.action,
                      mine
                        ? { backgroundColor: theme.accent, borderColor: theme.accent }
                        : { borderColor: theme.accent },
                      pressed && { opacity: 0.6 },
                    ]}>
                    <ThemedText
                      type="small"
                      style={[styles.bold, { color: mine ? theme.onAccent : theme.accent }]}>
                      {mine ? '✓ 내 선택' : '이걸로 고르기'}
                    </ThemedText>
                  </Pressable>
                  {canConfirm && !confirmed && (
                    <Pressable
                      onPress={() => onConfirm(place)}
                      style={({ pressed }) => [
                        styles.action,
                        { backgroundColor: theme.accent, borderColor: theme.accent },
                        pressed && { opacity: 0.6 },
                      ]}>
                      <ThemedText type="small" style={[styles.bold, { color: theme.onAccent }]}>
                        확정
                      </ThemedText>
                    </Pressable>
                  )}
                </View>

                {/* 흐린 막: 옆 카드 위에 덮이는 매끈한 반투명 막. 손가락 터치는 통과시켜요(pointerEvents) */}
                <Animated.View
                  pointerEvents="none"
                  style={[styles.blind, { backgroundColor: theme.background, opacity: blind }]}
                />
              </Animated.View>
            );
          })}
        </Animated.ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  spin: {
    alignSelf: 'center',
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
  },
  card: {
    borderRadius: 20,
    padding: Spacing.three,
    gap: Spacing.one,
    overflow: 'hidden', // 블라인드가 둥근 모서리 밖으로 안 나가게
    borderWidth: 2,
    borderColor: 'transparent',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  title: { flex: 1 },
  links: { flexDirection: 'row', gap: Spacing.one, marginTop: Spacing.one },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
  },
  action: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    alignItems: 'center',
  },
  bold: { fontWeight: 700 },
  // 흐린 막 (카드를 꽉 덮어요)
  blind: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});
