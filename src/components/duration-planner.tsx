// ⏱️ 시간 길이 고르기: 스터디 플래너처럼 30분짜리 칸을 칠해서 정해요.
// - 칸을 누르면 거기까지 칠해져요. (첫 칸부터 누른 칸까지 = 일정 길이)
// - ➖ ➕ 버튼으로 30분씩 줄이고 늘릴 수도 있어요.
// - 다음 일정과 겹치는 칸은 아예 보여 주지 않아요.
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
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
  const endAt = pointTime(startAt, steps); // 시작 시각에서 steps칸 뒤 = 끝나는 시각

  // 칸들을 1시간(2칸)씩 한 줄로 묶어요. 예) [[0,1],[2,3],[4,5]...]
  const rows: number[][] = [];
  for (let i = 0; i < maxSteps; i += STEPS_PER_HOUR) {
    rows.push(Array.from({ length: Math.min(STEPS_PER_HOUR, maxSteps - i) }, (_, k) => i + k));
  }

  return (
    <View style={styles.wrap}>
      {/* 위: 길이를 크게, 시각은 작게 + ➖ ➕ */}
      <View style={styles.header}>
        <StepButton label="－" disabled={steps <= 1} onPress={() => onChange(steps - 1)} />
        <View style={styles.readout}>
          <ThemedText style={[styles.duration, { color: theme.accent }]}>
            {formatDuration(steps)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {formatClock(startAt)}부터 {formatClock(endAt)}까지
          </ThemedText>
        </View>
        <StepButton label="＋" disabled={steps >= maxSteps} onPress={() => onChange(steps + 1)} />
      </View>

      {/* 아래: 플래너 칸. 한 줄 = 1시간, 한 칸 = 30분 */}
      <ScrollView style={styles.grid} nestedScrollEnabled>
        {rows.map((row) => (
          <View key={row[0]} style={styles.row}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.hour}>
              {formatClock(pointTime(startAt, row[0]))}
            </ThemedText>
            {row.map((i) => {
              const filled = i < steps;
              const last = i === steps - 1; // 칠해진 마지막 칸 = 끝나는 곳
              return (
                <Pressable
                  key={i}
                  onPress={() => onChange(i + 1)}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDuration(i + 1)}로 정하기`}
                  style={[
                    styles.cell,
                    { borderColor: theme.backgroundSelected },
                    filled && { backgroundColor: theme.accent, borderColor: theme.accent },
                    filled && !last && { opacity: 0.75 },
                  ]}
                />
              );
            })}
            {/* 마지막 줄이 반만 차면 빈자리를 채워서 칸 너비를 맞춰요 */}
            {row.length < STEPS_PER_HOUR && <View style={[styles.cell, styles.ghost]} />}
          </View>
        ))}
        {maxSteps < MAX_SLOT_STEPS && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.blocked}>
            {formatClock(pointTime(startAt, maxSteps))}부터는 다음 일정이 있어요
          </ThemedText>
        )}
      </ScrollView>
    </View>
  );
}

// 동그란 ➖ / ➕ 버튼
function StepButton({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label === '＋' ? '30분 늘리기' : '30분 줄이기'}
      style={({ pressed }) => [
        styles.stepButton,
        { backgroundColor: theme.accentSoft },
        disabled && { opacity: 0.35 },
        pressed && { opacity: 0.6 },
      ]}>
      <ThemedText style={[styles.stepLabel, { color: theme.accent }]}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  readout: { flex: 1, alignItems: 'center' },
  duration: { fontSize: 28, lineHeight: 36, fontWeight: 800 },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontSize: 22, lineHeight: 26, fontWeight: 700 },
  grid: { maxHeight: 216 }, // 8줄(4시간) 정도 보이고, 나머지는 스크롤
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  hour: { width: 44, fontVariant: ['tabular-nums'] },
  cell: { flex: 1, height: 22, borderRadius: 6, borderWidth: 1.5 },
  ghost: { borderWidth: 0 },
  blocked: { marginTop: Spacing.one, marginLeft: 48 },
});
