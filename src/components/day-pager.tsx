// 🗂️ 몇 박 며칠 일정을 "1일차, 2일차 …" 큰 카드로 나눠 옆으로 넘겨 보는 부품이에요. (카드뉴스처럼)
// - 위: 일차 탭 (누르면 그날 카드로 미끄러져 가요)
// - 아래: 하루 = 카드 한 장. 손가락으로 옆으로 밀면 다음 날로 넘어가요.
// 카드마다 길이가 달라서, 지금 보는 카드의 높이에 맞춰 전체 높이를 바꿔요. (짧은 날 아래가 휑하지 않게)
import { useRef, useState, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui-kit';
import { Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import type { TripDay } from '@/utils/trip-days';

type Props = {
  days: TripDay[];
  current: number; // 지금 보는 날 (0부터)
  onChange: (index: number) => void;
  counts: number[]; // 날마다 일정 개수 (탭에 작게 보여 줘요)
  renderDay: (day: TripDay) => ReactNode; // 그날의 타임라인
};

export function DayPager({ days, current, onChange, counts, renderDay }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const pager = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0); // 카드 한 장의 너비 (= 화면 안쪽 너비)
  const [heights, setHeights] = useState<number[]>([]); // 카드마다 실제 높이

  // 일차 탭이나 ‹ › 를 눌렀을 때: 그 카드로 미끄러져 가요
  function goTo(index: number) {
    const next = Math.min(Math.max(index, 0), days.length - 1);
    onChange(next);
    pager.current?.scrollTo({ x: next * width, animated: !reduced });
  }

  // 손가락으로 넘겼을 때: 가장 가까운 카드 번호를 계산해요 (웹은 멈춤 알림이 없어서 스크롤마다 계산)
  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (width === 0) return;
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (index !== current && index >= 0 && index < days.length) onChange(index);
  }

  function handleHeight(index: number, event: LayoutChangeEvent) {
    const h = event.nativeEvent.layout.height;
    setHeights((prev) => {
      if (prev[index] === h) return prev;
      const next = [...prev];
      next[index] = h;
      return next;
    });
  }

  const day = days[current];
  const height = heights[current];

  return (
    <View style={styles.wrap}>
      {/* 일차 탭: 날이 많으면 옆으로 밀어서 봐요 */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        accessibilityRole="tablist">
        {days.map((d) => {
          const on = d.index === current;
          return (
            <PressableScale
              key={d.index}
              onPress={() => goTo(d.index)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${d.label} ${d.dateLabel}, 일정 ${counts[d.index] ?? 0}개`}
              style={[
                styles.tab,
                on
                  ? { backgroundColor: theme.accent, borderColor: theme.accent }
                  : { backgroundColor: theme.backgroundElement, borderColor: theme.border },
              ]}>
              <ThemedText type="smallBold" style={{ color: on ? theme.onAccent : theme.text }}>
                {d.label}
              </ThemedText>
              <ThemedText
                type="caption"
                style={{ color: on ? theme.onAccent : theme.textSecondary }}>
                {d.dateLabel}
                {counts[d.index] ? ` · ${counts[d.index]}개` : ''}
              </ThemedText>
            </PressableScale>
          );
        })}
      </ScrollView>

      {/* 카드 머리: 큰 "2일차" + 날짜 + ‹ › */}
      <View style={styles.head}>
        <PressableScale
          onPress={() => goTo(current - 1)}
          disabled={current === 0}
          accessibilityLabel="전날 보기"
          style={[
            styles.arrow,
            { backgroundColor: theme.backgroundElement },
            current === 0 && styles.dim,
          ]}>
          <ThemedText type="heading" style={{ color: theme.accentText }}>
            ‹
          </ThemedText>
        </PressableScale>
        <View style={styles.headText}>
          <ThemedText type="subtitle">{day.label}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {day.dateLabel} · {current + 1} / {days.length}
          </ThemedText>
        </View>
        <PressableScale
          onPress={() => goTo(current + 1)}
          disabled={current === days.length - 1}
          accessibilityLabel="다음 날 보기"
          style={[
            styles.arrow,
            { backgroundColor: theme.backgroundElement },
            current === days.length - 1 && styles.dim,
          ]}>
          <ThemedText type="heading" style={{ color: theme.accentText }}>
            ›
          </ThemedText>
        </PressableScale>
      </View>

      {/* 카드들: 옆으로 한 장씩 넘겨요 (pagingEnabled = 카드 단위로 딱딱 멈춤) */}
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={handleScroll}
            scrollEventThrottle={32}
            contentOffset={{ x: current * width, y: 0 }}
            style={height ? { height } : undefined}>
            {days.map((d) => (
              <View key={d.index} style={[styles.page, { width }]}>
                {/* 카드 높이를 재요. 지금 카드 높이에 맞춰 전체 높이를 정해요 */}
                <View onLayout={(e) => handleHeight(d.index, e)}>{renderDay(d)}</View>
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      {/* 점 표시: 지금 몇 번째 카드인지 */}
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no">
        {days.map((d) => (
          <View
            key={d.index}
            style={[
              styles.dot,
              { backgroundColor: d.index === current ? theme.accent : theme.border },
              d.index === current && styles.dotOn,
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  tabs: { gap: Spacing.two, paddingVertical: 2 },
  tab: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  headText: { flex: 1, alignItems: 'center' },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.3 },
  page: { alignSelf: 'flex-start' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: Spacing.one },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 18 },
});
