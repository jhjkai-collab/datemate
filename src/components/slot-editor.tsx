// 일정 창: 시간 점을 누르면 "무엇을 + 얼마나"를 정하고,
// 이미 있는 일정의 시간을 눌렀을 땐 "얼마나"만 다시 정해요. (길이 바꾸기)
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { DurationPlanner } from '@/components/duration-planner';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { SLOT_KIND_ORDER, SLOT_KINDS } from '@/constants/slot-kinds';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SlotKind } from '@/types/plan';
import { formatClock, STEPS_PER_HOUR } from '@/utils/timeline';

type Props = {
  startAt: Date | null; // null이면 창이 닫혀 있어요
  maxSteps: number; // 다음 일정 전까지 넣을 수 있는 최대 칸 수 (1칸 = 30분)
  // 길이 바꾸기일 때: 이미 정해진 종류와 지금 길이. 새 일정이면 비워 둬요.
  fixedKind?: SlotKind;
  initialSteps?: number;
  onSubmit: (kind: SlotKind, steps: number) => void;
  onClose: () => void;
};

export function SlotEditor(props: Props) {
  // 창이 열릴 때마다 안쪽을 새로 만들어서(key), 고른 값이 처음 값으로 돌아가게 해요.
  if (!props.startAt) return <Modal visible={false} transparent />;
  return <EditorSheet key={`${props.startAt.getTime()}-${props.fixedKind ?? ''}`} {...props} />;
}

function EditorSheet({ startAt, maxSteps, fixedKind, initialSteps, onSubmit, onClose }: Props) {
  const theme = useTheme();
  const [kind, setKind] = useState<SlotKind | null>(fixedKind ?? null);
  // 처음 길이: 길이 바꾸기면 지금 길이, 새 일정이면 1시간 (넣을 수 있는 만큼까지만)
  const [steps, setSteps] = useState(Math.min(initialSteps ?? STEPS_PER_HOUR, maxSteps));
  const resizing = fixedKind !== undefined;

  function submit() {
    if (!kind) return;
    onSubmit(kind, Math.min(steps, maxSteps));
    onClose();
  }

  if (!startAt) return null;
  return (
    // Modal: 화면 위에 덮어서 뜨는 창. transparent + 반투명 배경으로 뒤 화면이 살짝 보여요.
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {/* 안쪽 상자를 눌렀을 때는 닫히지 않게, 빈 onPress로 막아요 */}
        <Pressable onPress={() => {}}>
          <ThemedView style={styles.sheet}>
            <ThemedText type="subtitle">
              {resizing
                ? `${SLOT_KINDS[fixedKind].label} 시간 바꾸기`
                : `${formatClock(startAt)}부터 뭐 할까요?`}
            </ThemedText>

            {!resizing && (
              <View style={styles.chips}>
                {SLOT_KIND_ORDER.map((k) => (
                  <Chip
                    key={k}
                    label={SLOT_KINDS[k].label}
                    selected={kind === k}
                    onPress={() => setKind(k)}
                  />
                ))}
              </View>
            )}

            <DurationPlanner
              startAt={startAt}
              steps={steps}
              maxSteps={maxSteps}
              onChange={setSteps}
            />

            <Pressable
              onPress={submit}
              disabled={!kind}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: theme.accent },
                !kind && { opacity: 0.4 },
                pressed && { opacity: 0.7 },
              ]}>
              <ThemedText style={[styles.buttonText, { color: theme.onAccent }]}>
                {resizing ? '시간 바꾸기' : kind ? '일정 넣기' : '무엇을 할지 먼저 골라 주세요'}
              </ThemedText>
            </Pressable>
          </ThemedView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#00000066', // 66 = 반투명
    justifyContent: 'flex-end', // 아래쪽에 붙여서 띄워요
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  button: {
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontWeight: 700 },
});
