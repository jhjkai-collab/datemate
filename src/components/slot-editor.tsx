// 시간 점을 눌렀을 때 뜨는 창: "이 시간엔 밥 / 카페·술 / 놀거리" + "몇 시간 동안"을 골라요.
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { SLOT_HOURS, SLOT_KIND_ORDER, SLOT_KINDS } from '@/constants/slot-kinds';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SlotKind } from '@/types/plan';
import { formatClock, HOUR_MS } from '@/utils/timeline';

type Props = {
  startAt: Date | null; // null이면 창이 닫혀 있어요
  maxHours: number; // 다음 일정 전까지 넣을 수 있는 최대 시간
  onSubmit: (kind: SlotKind, hours: number) => void;
  onClose: () => void;
};

export function SlotEditor({ startAt, maxHours, onSubmit, onClose }: Props) {
  const theme = useTheme();
  const [kind, setKind] = useState<SlotKind | null>(null);
  const [hours, setHours] = useState(1);

  // 창을 닫을 때 고른 값도 처음으로 되돌려요.
  function close() {
    setKind(null);
    setHours(1);
    onClose();
  }

  function submit() {
    if (!kind) return;
    onSubmit(kind, Math.min(hours, maxHours));
    close();
  }

  return (
    // Modal: 화면 위에 덮어서 뜨는 창. transparent + 반투명 배경으로 뒤 화면이 살짝 보여요.
    <Modal visible={startAt !== null} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        {/* 안쪽 상자를 눌렀을 때는 닫히지 않게, 빈 onPress로 막아요 */}
        <Pressable onPress={() => {}}>
          <ThemedView style={styles.sheet}>
            {startAt && (
              <ThemedText type="subtitle">{formatClock(startAt)}부터 뭐 할까요?</ThemedText>
            )}

            <ThemedText type="smallBold">종류</ThemedText>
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

            <ThemedText type="smallBold">얼마나</ThemedText>
            <View style={styles.chips}>
              {SLOT_HOURS.filter((h) => h <= maxHours).map((h) => (
                <Chip
                  key={h}
                  label={
                    startAt
                      ? `${h}시간 (~${formatClock(new Date(startAt.getTime() + h * HOUR_MS))})`
                      : `${h}시간`
                  }
                  selected={hours === h}
                  onPress={() => setHours(h)}
                />
              ))}
            </View>

            <Pressable
              onPress={submit}
              disabled={!kind}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: theme.accent },
                !kind && { opacity: 0.4 },
                pressed && { opacity: 0.7 },
              ]}>
              <ThemedText style={styles.buttonText}>일정 넣기</ThemedText>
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
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  button: {
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#ffffff', fontWeight: 700 },
});
