// ⏱️ 시간 길이 고르기: 스터디 플래너처럼 30분짜리 칸을 칠해서 정해요.
// - 칸을 누르면 거기까지 칠해져요. (첫 칸부터 누른 칸까지 = 일정 길이)
// - ➖ ➕ 버튼으로 30분씩 줄이고 늘릴 수도 있어요.
// - 다음 일정과 겹치는 칸은 아예 보여 주지 않아요.
// - 움직임: 칸이 칠해질 때 안쪽 색이 살짝 차오르고, 위의 길이 숫자가 "톡" 커졌다 돌아와요.
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui-kit';
import { Motion, NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import {
  formatClock,
  formatDuration,
  MAX_SLOT_STEPS,
  pointTime,
  STEPS_PER_HOUR,
} from '@/utils/timeline';

type Props = {
  startAt: Date; // 일정이 시작하는 시각
  steps: number; // 지금 고른 칸 수 (1칸 = 30분)
  maxSteps: number; // 고를 수 있는 최대 칸 수 (다음 일정 전까지)
  onChange: (steps: number) => void;
};

export function DurationPlanner({ startAt, steps, maxSteps, onChange }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const endAt = pointTime(startAt, steps); // 시작 시각에서 steps칸 뒤 = 끝나는 시각

  // 길이 숫자가 바뀔 때 "톡" 커졌다 돌아오는 효과 (1 = 원래 크기)
  const [bump] = useState(() => new Animated.Value(1));

  // 길이 바꾸기: 1칸 ~ 최대 칸 사이로만. 바뀔 때만 톡 효과를 주고 알려 줘요.
  function change(next: number) {
    const clamped = Math.max(1, Math.min(maxSteps, next));
    if (clamped === steps) return;
    if (!reduced) {
      bump.setValue(1.12);
      Animated.spring(bump, {
        toValue: 1,
        speed: 24,
        bounciness: 10,
        useNativeDriver: NATIVE_DRIVER,
      }).start();
    }
    onChange(clamped);
  }

  // 칸들을 1시간(2칸)씩 한 줄로 묶어요. 예) [[0,1],[2,3],[4,5]...]
  const rows: number[][] = [];
  for (let i = 0; i < maxSteps; i += STEPS_PER_HOUR) {
    rows.push(Array.from({ length: Math.min(STEPS_PER_HOUR, maxSteps - i) }, (_, k) => i + k));
  }

  return (
    <View style={styles.wrap}>
      {/* 위: 길이를 크게, 시각은 작게 + ➖ ➕ */}
      <View style={styles.header}>
        <StepButton
          sign="－"
          label="30분 줄이기"
          disabled={steps <= 1}
          onPress={() => change(steps - 1)}
        />
        <View style={styles.readout}>
          <Animated.View style={{ transform: [{ scale: bump }] }}>
            <ThemedText style={[styles.duration, { color: theme.accentText }]}>
              {formatDuration(steps)}
            </ThemedText>
          </Animated.View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.tabular}>
            {formatClock(startAt)}부터 {formatClock(endAt)}까지
          </ThemedText>
        </View>
        <StepButton
          sign="＋"
          label="30분 늘리기"
          disabled={steps >= maxSteps}
          onPress={() => change(steps + 1)}
        />
      </View>

      {/* 아래: 플래너 칸. 한 줄 = 1시간, 한 칸 = 30분. 마지막으로 칠한 칸에 끝나는 시각이 보여요 */}
      <ScrollView style={styles.grid} nestedScrollEnabled>
        {rows.map((row) => (
          <View key={row[0]} style={styles.row}>
            <ThemedText type="caption" themeColor="textSecondary" style={styles.hour}>
              {formatClock(pointTime(startAt, row[0]))}
            </ThemedText>
            {row.map((i) => (
              <Cell
                key={i}
                filled={i < steps}
                endLabel={i === steps - 1 ? formatClock(endAt) : null}
                reduced={reduced}
                accessibilityLabel={`${formatClock(pointTime(startAt, i + 1))}까지, ${formatDuration(i + 1)}`}
                onPress={() => change(i + 1)}
              />
            ))}
            {/* 마지막 줄이 반만 차면 빈자리를 채워서 칸 너비를 맞춰요 */}
            {row.length < STEPS_PER_HOUR && <View style={styles.ghostCell} />}
          </View>
        ))}
        {maxSteps < MAX_SLOT_STEPS && (
          <ThemedText type="caption" themeColor="textSecondary" style={styles.blocked}>
            {formatClock(pointTime(startAt, maxSteps))}부터는 다음 일정이 있어요
          </ThemedText>
        )}
      </ScrollView>
    </View>
  );
}

// 30분 칸 하나. 칠해질 때 안쪽 색이 살짝 커지며 차올라요.
// 마지막으로 칠한 칸(끝나는 칸)은 더 진한 색 + "~21:00"처럼 끝나는 시각을 보여 줘요.
function Cell({
  filled,
  endLabel,
  reduced,
  accessibilityLabel,
  onPress,
}: {
  filled: boolean;
  endLabel: string | null; // 끝나는 칸이면 끝나는 시각, 아니면 null
  reduced: boolean; // "동작 줄이기"를 켰는지
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const isEnd = endLabel !== null;
  // 0 = 빈 칸, 1 = 칠한 칸. 이 숫자를 부드럽게 바꿔서 색이 차오르게 해요.
  const [fill] = useState(() => new Animated.Value(filled ? 1 : 0));
  useEffect(() => {
    Animated.timing(fill, {
      toValue: filled ? 1 : 0,
      duration: reduced ? 0 : Motion.fast,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [fill, filled, reduced]);

  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }} // 칸 위아래로 조금 빗나가도 눌리게
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: filled }}
      style={({ pressed }) => [
        styles.cell,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: filled ? theme.accent : theme.backgroundSelected,
        },
        pressed && styles.pressed,
      ]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            // 끝나는 칸은 진한 주인공 색(accentText): 위에 얹은 시각 글자가 잘 읽혀요
            backgroundColor: isEnd ? theme.accentText : theme.accent,
            opacity: fill,
            transform: [{ scale: fill.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
          },
        ]}
      />
      {isEnd && (
        <ThemedText type="caption" style={[styles.tabular, { color: theme.onAccent }]}>
          ~{endLabel}
        </ThemedText>
      )}
    </Pressable>
  );
}

// 동그란 ➖ / ➕ 버튼 (누르면 살짝 작아졌다 돌아와요)
function StepButton({
  sign,
  label,
  disabled,
  onPress,
}: {
  sign: string; // 버튼에 보이는 글자 (－ 또는 ＋)
  label: string; // 화면 읽기 기능(VoiceOver)이 읽어 줄 설명
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.stepButton, { backgroundColor: theme.accentSoft }, disabled && styles.off]}>
      <ThemedText style={[styles.stepLabel, { color: theme.accentText }]}>{sign}</ThemedText>
    </PressableScale>
  );
}

const CELL_HEIGHT = 32; // 칸 하나의 높이

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  readout: { flex: 1, alignItems: 'center' },
  duration: { fontSize: 28, lineHeight: 36, fontWeight: 800 },
  tabular: { fontVariant: ['tabular-nums'] }, // 숫자 폭을 같게 해서 시각이 바뀔 때 글자가 흔들리지 않게
  stepButton: {
    width: 48,
    height: 48,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontSize: 24, lineHeight: 28, fontWeight: 700 },
  off: { opacity: 0.35 },
  grid: { maxHeight: 220 }, // 5줄 반(약 5시간)이 보여요. 반쯤 잘린 줄이 "더 내려 볼 수 있어요"를 알려 줘요
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.two,
  },
  hour: { width: 44, marginRight: Spacing.one, fontVariant: ['tabular-nums'] },
  cell: {
    flex: 1,
    height: CELL_HEIGHT,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    overflow: 'hidden', // 안쪽 색이 둥근 모서리 밖으로 나가지 않게
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostCell: { flex: 1, height: CELL_HEIGHT },
  pressed: { opacity: 0.7 },
  blocked: { marginTop: Spacing.one, marginLeft: 48 },
});
