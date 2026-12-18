// 좌우로 넘기면서 장소를 고르는 카드 줄이에요. (디자인 v2)
//
// ✨ 화면 구성 (위 → 아래)
// 1) 안내 줄: 왼쪽엔 지금 상황 글("좌우로 넘겨 보세요" → "어디에 멈출까요?" → "🎯 오늘은 여기 어때요?"),
//    오른쪽엔 "🎰 룰렛 돌리기" 버튼
// 2) 카드 줄: 가운데 카드만 또렷하고 연한 주인공 색이에요. 양옆 카드는 비스듬히 돌아가 있고 반투명한 막이 덮여요.
//    넘기면 카드가 원통(룰렛)을 따라 도는 것처럼 기울고 커졌다 작아져요.
// 3) 카드 한 장 (중요한 것이 크게): 분류·하트 → 가게 이름(가장 크게) → 짧은 주소 → 고른 사람 뱃지
//    → 리뷰 링크(작고 조용하게) → 고르기 버튼 → 확정 버튼(만든 사람만)
//
// 원리: 스크롤 위치(scrollX)를 Animated 값으로 받아서, 카드마다 "가운데에서 얼마나 떨어졌는지"에 따라
// 기울기·크기·흐림 정도를 계산(interpolate)해요. 계산은 폰의 화면 담당(네이티브)이 해서,
// 넘기는 동안 화면을 다시 그리지(re-render) 않아도 돼요. 그래서 부드러워요.
import { Fragment, useEffect, useRef, useState } from 'react';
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
import { Button, PressableScale, softShadow } from '@/components/ui-kit';
import { Motion, NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import type { GoogleRating, Place } from '@/types/place';
import { showAlert } from '@/utils/dialog';
import { toggleFavorite, useFavoriteIds } from '@/utils/favorites';
import { googleMapUrl, kakaoMapUrl, naverMapUrl } from '@/utils/map-links';
import { openSafeUrl } from '@/utils/safe-url';

const GAP = Spacing.two; // 카드 사이 간격
const VEIL = 0.62; // 옆 카드를 덮는 막의 진하기 (0 = 투명, 1 = 안 보임)
const SPIN_MS = 2600; // 룰렛이 도는 시간 (밀리초)
const LAND_POP = 1.05; // 룰렛이 멈춘 카드가 "딱!" 하고 커지는 크기 (105%)

// 리뷰를 볼 수 있는 지도 3곳. label = 카드에 보이는 짧은 이름, app = 화면 읽기 기능이 읽어 줄 이름
const REVIEW_MAPS = [
  { label: '카카오', app: '카카오맵', url: kakaoMapUrl },
  { label: '네이버', app: '네이버 지도', url: naverMapUrl },
  { label: '구글', app: '구글 지도', url: googleMapUrl },
] as const;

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

// 주소를 짧게 줄여요: "서울 강남구 테헤란로 123" → "강남구 테헤란로 123" (맨 앞 시·도는 빼요)
function shortAddress(address: string): string {
  const parts = address.trim().split(/\s+/);
  return parts.length >= 3 ? parts.slice(1).join(' ') : address;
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
  const reduced = useReducedMotion(); // "동작 줄이기"를 켰는지
  const favoriteIds = useFavoriteIds(); // 내가 ❤️ 저장한 장소들

  const [width, setWidth] = useState(0); // 카드 줄의 너비 (화면에 그려진 뒤 알 수 있어요)
  const [spinning, setSpinning] = useState(false);
  const [landedId, setLandedId] = useState<string | null>(null); // 룰렛이 멈춘 카드
  const scrollRef = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const [scrollX] = useState(() => new Animated.Value(0)); // 지금 스크롤 위치 (한 번만 만들어요)
  const indexRef = useRef(0); // 지금 가운데 있는 카드 번호
  // 룰렛이 멈춘 순간의 "딱!" 효과에 쓰는 값 2개 (한 번만 만들어요)
  const [landPop] = useState(() => new Animated.Value(0)); // 0 → 1 → 0: 카드가 커졌다가 통통 돌아와요
  const [stamp] = useState(() => new Animated.Value(0)); // 0 → 1 → 0: "딱!" 도장이 찍혔다가 사라져요

  // 카드 크기: 줄 너비의 64% (170~260). 양옆 카드가 살짝 보이게 하려고 일부러 작게 했어요.
  // 가운데 정렬을 위해 양옆에 여백(sidePad)을 줘요.
  const card = Math.min(260, Math.max(170, width * 0.64));
  const interval = card + GAP; // 카드 한 칸의 길이
  const sidePad = Math.max(0, (width - card) / 2);

  // 웹에서는 "스크롤이 멈췄어요" 알림(onMomentumScrollEnd)이 오지 않아요.
  // 그래서 웹에서만 스크롤 값을 지켜보며 가운데 카드 번호를 기억해요. (룰렛이 지금 카드에서 출발하게)
  useEffect(() => {
    if (Platform.OS !== 'web' || interval <= 0) return;
    const id = scrollX.addListener(({ value }) => {
      indexRef.current = Math.round(value / interval);
    });
    return () => scrollX.removeListener(id);
  }, [scrollX, interval]);

  // 룰렛이 멈추면 "딱!": 카드가 통통 튀고, 도장이 찍혔다가 사라져요. (동작 줄이기를 켰으면 생략)
  useEffect(() => {
    if (landedId === null || reduced) return;
    Animated.parallel([
      // 카드: 빠르게 커졌다가 → 스프링으로 통통 튀며 제자리로
      Animated.sequence([
        Animated.timing(landPop, {
          toValue: 1,
          duration: Motion.fast,
          easing: Easing.out(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.spring(landPop, {
          toValue: 0,
          speed: 12,
          bounciness: 14,
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]),
      // 도장: 뿅 나타나서 → 잠깐 머물다 → 스르륵 사라져요
      Animated.sequence([
        Animated.spring(stamp, {
          toValue: 1,
          speed: 16,
          bounciness: 12,
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.delay(650),
        Animated.timing(stamp, {
          toValue: 0,
          duration: Motion.base,
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]),
    ]).start();
  }, [landedId, reduced, landPop, stamp]);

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
    const start = Math.min(Math.max(indexRef.current, 0), n - 1); // 출발 카드 (범위 밖이면 맞춰요)
    const target = Math.floor(Math.random() * n); // 멈출 카드 (무작위)
    setLandedId(null);

    // 동작 줄이기를 켰으면: 빙글빙글 돌지 않고 고른 카드로 바로 넘겨요
    if (reduced) {
      scrollRef.current?.scrollTo({ x: target * interval, animated: true });
      indexRef.current = target;
      setLandedId(places[target].id);
      return;
    }

    setSpinning(true);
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

  // 🏆 추천 보기: 구글 평점 1순위 카드로 바로 넘겨요. (확정·고른 카드가 앞에 있으면 1순위가 뒤로 밀려서요)
  // findIndex: 조건에 맞는 첫 번째 칸의 번호. 없으면 -1이라 버튼을 숨겨요.
  const topIndex = places.findIndex((place) => place.google?.top);
  function showTop() {
    if (topIndex < 0 || spinning) return;
    scrollRef.current?.scrollTo({ x: topIndex * interval, animated: !reduced });
    indexRef.current = topIndex;
    // 룰렛이 멈춘 것처럼 "딱!" 효과를 줘서 어느 카드인지 바로 보이게 해요
    setLandedId(null);
    setTimeout(() => setLandedId(places[topIndex].id), reduced ? 0 : 350);
  }

  // 안내 줄 글: 돌리기 전 / 도는 중 / 멈춘 뒤
  const landedHere = landedId !== null && places.some((place) => place.id === landedId);
  const loud = spinning || landedHere; // 룰렛 중이거나 멈춘 뒤에는 주인공 색 굵은 글자로
  const status = spinning
    ? '어디에 멈출까요?'
    : landedHere
      ? '🎯 오늘은 여기 어때요?'
      : '좌우로 넘겨 보세요';

  return (
    <View onLayout={onLayout} style={styles.wrap}>
      {/* 안내 줄 + 룰렛 버튼 (카드가 2장 이상일 때) */}
      {places.length > 1 && (
        <View style={styles.header}>
          <ThemedText
            type={loud ? 'smallBold' : 'caption'}
            numberOfLines={2}
            style={[styles.flex, { color: loud ? theme.accentText : theme.textSecondary }]}>
            {status}
          </ThemedText>
          {/* 🏆 추천 보기: 구글 1순위가 있을 때만 보여요 */}
          {topIndex >= 0 && (
            <PressableScale
              onPress={showTop}
              disabled={spinning}
              accessibilityRole="button"
              accessibilityLabel="추천 장소 보기"
              accessibilityHint="구글 평점 1순위 카드로 넘겨 줘요"
              style={[styles.topBtn, { backgroundColor: theme.background, borderColor: theme.accent }]}>
              <ThemedText type="smallBold" numberOfLines={1} style={{ color: theme.accentText }}>
                🏆 추천
              </ThemedText>
            </PressableScale>
          )}
          {/* 도는 동안에는 버튼이 주인공 색으로 "켜지고", 다시 누를 수 없어요 */}
          <PressableScale
            onPress={spin}
            disabled={spinning}
            accessibilityRole="button"
            accessibilityLabel={spinning ? '룰렛이 도는 중' : '룰렛 돌리기'}
            accessibilityHint="장소 하나를 무작위로 골라 줘요"
            accessibilityState={{ disabled: spinning, busy: spinning }}
            style={[
              styles.spin,
              {
                backgroundColor: spinning ? theme.accent : theme.accentSoft,
                borderColor: theme.accent,
              },
            ]}>
            <ThemedText
              type="smallBold"
              numberOfLines={1}
              style={{ color: spinning ? theme.onAccent : theme.accentText }}>
              {spinning ? '🎰 두근두근…' : '🎰 룰렛 돌리기'}
            </ThemedText>
          </PressableScale>
        </View>
      )}

      {width > 0 && (
        // horizontal: 가로로 스크롤. snapToInterval: 손을 떼면 카드 한 장 단위로 딱 멈춰요.
        // scrollEnabled: 룰렛이 도는 동안에는 손으로 못 넘기게 막아요 (룰렛과 손가락이 싸우지 않게)
        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={interval}
          decelerationRate="fast"
          scrollEventThrottle={16}
          scrollEnabled={!spinning}
          // 위아래 여백: "딱!" 하고 커지는 카드와 기울어진 옆 카드가 잘리지 않게
          contentContainerStyle={{
            paddingHorizontal: sidePad,
            paddingVertical: Spacing.two,
            gap: GAP,
          }}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
            useNativeDriver: NATIVE_DRIVER,
          })}
          onMomentumScrollEnd={(event) => {
            indexRef.current = Math.round(event.nativeEvent.contentOffset.x / interval);
          }}>
          {places.map((place, i) => (
            <PlaceCard
              key={place.id}
              place={place}
              index={i}
              cardWidth={card}
              interval={interval}
              scrollX={scrollX}
              mine={place.id === myPickId}
              confirmed={place.id === confirmedId}
              landed={place.id === landedId}
              who={pickers[place.id] ?? []}
              canConfirm={canConfirm}
              saved={favoriteIds.has(place.id)}
              reduced={reduced}
              landPop={landPop}
              stamp={stamp}
              onPick={() => onPick(place)}
              onConfirm={() => onConfirm(place)}
              onHeart={() => handleHeart(place)}
            />
          ))}
        </Animated.ScrollView>
      )}
    </View>
  );
}

// ── 카드 한 장 ──
type CardProps = {
  place: Place;
  index: number; // 몇 번째 카드인지 (0부터)
  cardWidth: number; // 카드 너비
  interval: number; // 카드 한 칸의 길이 (너비 + 간격)
  scrollX: Animated.Value; // 카드 줄의 스크롤 위치
  mine: boolean; // 내가 고른 곳인지
  confirmed: boolean; // 확정된 곳인지
  landed: boolean; // 룰렛이 멈춘 곳인지
  who: string[]; // 이곳을 고른 사람 닉네임들
  canConfirm: boolean; // 만든 사람인지 (확정 버튼을 보여 줄지)
  saved: boolean; // ❤️ 저장했는지
  reduced: boolean; // 동작 줄이기를 켰는지
  landPop: Animated.Value; // "딱!" 카드 튀기기 값 (줄 전체가 같이 써요)
  stamp: Animated.Value; // "딱!" 도장 값 (줄 전체가 같이 써요)
  onPick: () => void;
  onConfirm: () => void;
  onHeart: () => void;
};

function PlaceCard({
  place,
  index,
  cardWidth,
  interval,
  scrollX,
  mine,
  confirmed,
  landed,
  who,
  canConfirm,
  saved,
  reduced,
  landPop,
  stamp,
  onPick,
  onConfirm,
  onHeart,
}: CardProps) {
  const theme = useTheme();

  // 고르기 버튼이 "✓ 내 선택"으로 바뀌는 순간 살짝 통통 튀어요. (화면을 처음 열 때는 가만히)
  const [pickPop] = useState(() => new Animated.Value(1));
  const wasMine = useRef(mine); // 바로 전에도 내 선택이었는지 (처음 열 때 튀지 않게 기억해 둬요)
  useEffect(() => {
    if (mine && !wasMine.current && !reduced) {
      Animated.sequence([
        Animated.timing(pickPop, {
          toValue: 1.06,
          duration: Motion.fast,
          easing: Easing.out(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.spring(pickPop, {
          toValue: 1,
          speed: 16,
          bounciness: 12,
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]).start();
    }
    wasMine.current = mine;
  }, [mine, reduced, pickPop]);

  // 이 카드가 가운데일 때의 스크롤 위치를 기준으로, 양옆으로 한 칸씩
  const inputRange = [(index - 1) * interval, index * interval, (index + 1) * interval];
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
    outputRange: [-cardWidth * 0.1, 0, cardWidth * 0.1],
    extrapolate: 'clamp',
  });
  // 흐린 막: 가운데면 0(걷힘), 옆이면 VEIL(덮임)
  const veil = scrollX.interpolate({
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
  // "딱!" 효과: 카드 크기(1 → 105%)와 도장 크기·진하기
  const pop = landPop.interpolate({ inputRange: [0, 1], outputRange: [1, LAND_POP] });
  const stampScale = stamp.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const stampOpacity = stamp.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });

  const isNote = place.kakaoUrl === ''; // 직접 적은 항목 (지도 주소가 없어서 하트·리뷰 링크를 숨겨요)
  // 윗줄 상태 뱃지는 하나만: 확정 > 룰렛 당첨
  const badge = confirmed ? '✅ 확정' : landed ? '🎯 당첨' : null;
  // 확정 버튼 (만든 사람만)
  // - 누군가 고른 곳: 카드에서 가장 눈에 띄는 꽉 찬 버튼
  // - 아무도 안 고른 곳: 글자만 있는 작은 버튼 (바로 확정할 수도 있게 남겨 둬요)
  const strongConfirm = canConfirm && !confirmed && who.length > 0;
  const quietConfirm = canConfirm && !confirmed && who.length === 0;
  // 고르기 버튼 모양
  // - 안 골랐으면: 흰 바탕 + 주인공 색 테두리 "이걸로 고르기"
  // - 내 선택이면: 꽉 찬 주인공 색 "✓ 내 선택"
  // - 단, 확정 버튼이 주인공인 카드에서는 "내 선택"을 굵은 테두리로 한 단계 낮춰요 (확정이 가장 눈에 띄게)
  const pickLook = !mine
    ? { bg: theme.background, fg: theme.accentText, border: 1.5 }
    : strongConfirm
      ? { bg: theme.background, fg: theme.accentText, border: 2.5 }
      : { bg: theme.accent, fg: theme.onAccent, border: 1.5 };

  return (
    <Animated.View
      style={[
        styles.card,
        {
          width: cardWidth,
          backgroundColor: theme.backgroundElement,
          // 내 선택·확정·룰렛 당첨 카드는 주인공 색 테두리 (옆으로 가도 테두리는 또렷해서 찾기 쉬워요)
          borderColor: mine || confirmed || landed ? theme.accent : 'transparent',
          transform: [
            { perspective: 800 },
            { translateX },
            { rotateY },
            { scale },
            { translateY },
            { scale: landed ? pop : 1 },
          ],
        },
      ]}>
      {/* 가운데 카드 물들이기: 가운데로 올수록 연한 주인공 색이 차올라서 "지금 보는 곳"이 또렷해요 (글자 뒤에 깔려요) */}
      <Animated.View style={[styles.fill, { backgroundColor: theme.accentSoft, opacity: glow }]} />

      {/* ① 윗줄: 상태 뱃지 · 분류 ……… 하트 */}
      <View style={styles.topRow}>
        {badge && (
          <View style={[styles.status, { backgroundColor: theme.accent }]}>
            <ThemedText type="caption" style={{ color: theme.onAccent }}>
              {badge}
            </ThemedText>
          </View>
        )}
        <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1} style={styles.flex}>
          {place.category}
        </ThemedText>
        {!isNote && <HeartButton saved={saved} reduced={reduced} onPress={onHeart} />}
      </View>

      {/* ② 가게 이름(가장 크게, 최대 2줄) + ③ 짧은 주소 */}
      <View style={styles.info}>
        <ThemedText type="heading" numberOfLines={2}>
          {place.name}
        </ThemedText>
        {place.address !== '' && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {shortAddress(place.address)}
          </ThemedText>
        )}
        {/* ③-2 구글 평점 (구글에서 같은 가게를 찾았을 때만 보여요) */}
        {place.google && <RankBadge google={place.google} />}
      </View>

      {/* ④ 누가 골랐는지: 사람마다 작은 뱃지 */}
      {who.length > 0 && (
        <View style={styles.pickers}>
          {who.map((name, k) => (
            <View
              key={`${name}-${k}`}
              style={[styles.picker, { backgroundColor: theme.background }]}>
              <ThemedText type="caption" numberOfLines={1} style={{ color: theme.accentText }}>
                🙋 {name}
              </ThemedText>
            </View>
          ))}
        </View>
      )}

      {/* 남는 공간: 버튼을 카드 맨 아래에 붙여서, 옆 카드와 버튼 높이가 나란히 맞아요 */}
      <View style={styles.flex} />

      {/* ⑤ 리뷰 보기: 보조 기능이라 작고 조용하게 한 묶음으로 */}
      {!isNote && (
        <View
          style={[
            styles.reviews,
            { backgroundColor: theme.background, borderColor: theme.border },
          ]}>
          {REVIEW_MAPS.map((map, k) => (
            <Fragment key={map.label}>
              {k > 0 && <View style={[styles.divider, { backgroundColor: theme.border }]} />}
              <Pressable
                onPress={() => openSafeUrl(map.url(place))}
                hitSlop={{ top: 7, bottom: 7 }} // 높이 30 + 위아래 7 = 44: 손가락으로 누르기 좋은 크기
                accessibilityRole="link"
                accessibilityLabel={`${map.app}에서 리뷰 보기`}
                style={({ pressed }) => [
                  styles.reviewLink,
                  pressed && { backgroundColor: theme.backgroundSelected },
                ]}>
                <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                  {map.label}
                </ThemedText>
              </Pressable>
            </Fragment>
          ))}
        </View>
      )}

      {/* ⑥ 고르기 버튼 + ⑦ 확정 버튼 */}
      <View style={styles.actions}>
        <Animated.View style={{ transform: [{ scale: pickPop }] }}>
          <PressableScale
            onPress={onPick}
            hitSlop={strongConfirm ? 4 : 0}
            accessibilityRole="button"
            accessibilityLabel={mine ? `${place.name}, 내 선택` : `${place.name} 고르기`}
            accessibilityState={{ selected: mine }}
            style={[
              styles.pick,
              {
                height: strongConfirm ? 36 : 44,
                backgroundColor: pickLook.bg,
                borderColor: theme.accent,
                borderWidth: pickLook.border,
              },
            ]}>
            <ThemedText type="smallBold" numberOfLines={1} style={{ color: pickLook.fg }}>
              {mine ? '✓ 내 선택' : '이걸로 고르기'}
            </ThemedText>
          </PressableScale>
        </Animated.View>
        {strongConfirm && (
          <Button
            label="이곳으로 확정"
            size="md"
            onPress={onConfirm}
            accessibilityLabel={`${place.name}, 이곳으로 확정`}
            style={styles.confirm}
          />
        )}
        {quietConfirm && (
          <Button
            label="이곳으로 확정"
            variant="ghost"
            size="sm"
            onPress={onConfirm}
            accessibilityLabel={`${place.name}, 이곳으로 확정`}
          />
        )}
      </View>

      {/* 흐린 막: 옆 카드 위에 덮이는 매끈한 반투명 막. 손가락 터치는 통과시켜요 (pointerEvents) */}
      <Animated.View style={[styles.fill, { backgroundColor: theme.background, opacity: veil }]} />

      {/* "딱!" 도장: 룰렛이 멈춘 카드 한가운데 찍혔다가 사라져요 */}
      {landed && (
        <View style={styles.stampWrap}>
          <Animated.View
            style={[
              styles.stamp,
              { backgroundColor: theme.accent },
              softShadow(theme.shadow, 2),
              { opacity: stampOpacity, transform: [{ rotate: '-8deg' }, { scale: stampScale }] },
            ]}>
            <ThemedText type="subtitle" style={{ color: theme.onAccent }}>
              딱!
            </ThemedText>
          </Animated.View>
        </View>
      )}
    </Animated.View>
  );
}

// ── 하트 (저장한 장소) ──
// 저장 안 함: 회색 빈 하트 ♡ / 저장함: 빨간 하트 ❤️ + 주인공 색 테두리. 누르면 "뿅" 하고 커졌다 돌아와요.
// 구글 평점 표시: 1순위면 🏆 알약 뱃지 + 별점 줄, 아니면 별점 줄만 작게.
// "Google Maps" 글자는 구글 약관에서 요구하는 출처 표시예요 (평점을 지도 없이 보여 줄 때 꼭 적어야 해요).
function RankBadge({ google }: { google: GoogleRating }) {
  const theme = useTheme();
  // 리뷰 수는 1,234처럼 쉼표를 넣어요
  const count = google.count.toLocaleString('ko-KR');
  return (
    <View
      // 구글 약관: 구글 정보는 우리 정보와 눈에 띄게 구분해야 해요 → 테두리 있는 작은 상자로 감싸요
      style={[styles.rankRow, { backgroundColor: theme.background, borderColor: theme.border }]}
      accessible
      accessibilityLabel={`${google.top ? '구글 평점 1순위. ' : ''}구글 별점 ${google.rating}점, 리뷰 ${count}개`}>
      {google.top && (
        <View style={[styles.rankTop, { backgroundColor: theme.accent }]}>
          <ThemedText type="caption" style={{ color: theme.onAccent }}>
            🏆 1순위
          </ThemedText>
        </View>
      )}
      <ThemedText type="caption" numberOfLines={1} style={styles.flex}>
        <ThemedText type="caption" style={{ color: theme.accentText }}>
          ★ {google.rating.toFixed(1)}
        </ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {` (${count}) · Google Maps`}
        </ThemedText>
      </ThemedText>
    </View>
  );
}

function HeartButton({
  saved,
  reduced,
  onPress,
}: {
  saved: boolean;
  reduced: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const [pop] = useState(() => new Animated.Value(1)); // 하트 크기 (한 번만 만들어요)

  function press() {
    if (!reduced) {
      Animated.sequence([
        Animated.timing(pop, {
          toValue: 1.35,
          duration: Motion.fast,
          easing: Easing.out(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.spring(pop, {
          toValue: 1,
          speed: 20,
          bounciness: 14,
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]).start();
    }
    onPress();
  }

  return (
    <Pressable
      onPress={press}
      hitSlop={6} // 36 + 6 + 6 = 48: 손가락이 조금 빗나가도 눌려요
      accessibilityRole="button"
      accessibilityLabel={saved ? '저장한 장소에서 빼기' : '이 장소 저장하기'}
      accessibilityState={{ selected: saved }}
      style={({ pressed }) => [
        styles.heart,
        {
          backgroundColor: pressed ? theme.backgroundSelected : theme.background,
          borderColor: saved ? theme.accent : theme.border,
        },
      ]}>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <ThemedText
          style={[styles.heartIcon, !saved && [styles.heartEmpty, { color: theme.textSecondary }]]}>
          {saved ? '❤️' : '♡'}
        </ThemedText>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  flex: { flex: 1 },
  // 안내 줄: [상황 글 ……… 🎰 룰렛 돌리기]
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  spin: {
    height: 40,
    minWidth: 132, // 글자가 "두근두근…"으로 바뀌어도 버튼 크기가 그대로예요
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 🏆 추천 버튼: 룰렛 버튼과 같은 높이, 더 짧게
  topBtn: {
    height: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 2,
    padding: Spacing.three,
    gap: Spacing.two,
    overflow: 'hidden', // 물들이기·흐린 막이 둥근 모서리 밖으로 안 나가게
  },
  // 카드를 꽉 덮는 막 (물들이기·흐린 막). 손가락 터치는 통과해요
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 36 },
  status: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  heart: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartIcon: { fontSize: 16, lineHeight: 20, textAlign: 'center' },
  heartEmpty: { fontSize: 22, lineHeight: 24, fontWeight: 700 }, // 빈 하트 ♡는 글자라서 조금 크게
  info: { gap: Spacing.half },
  // 구글 평점 상자: [🏆 1순위] ★ 4.6 (812) · Google Maps
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.half,
    padding: Spacing.one,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  rankTop: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  pickers: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  picker: {
    maxWidth: '100%',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  // 리뷰 링크 묶음: 알약 하나 안에 [카카오 | 네이버 | 구글]
  reviews: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 30,
    borderRadius: Radius.pill,
    borderWidth: 1,
    overflow: 'hidden',
  },
  reviewLink: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  divider: { width: 1, height: 12 },
  actions: { gap: Spacing.two },
  pick: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirm: { paddingHorizontal: Spacing.two }, // 좁은 카드에서도 "이곳으로 확정"이 잘리지 않게
  // "딱!" 도장 자리: 카드 한가운데
  stampWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  stamp: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
});
