// 일정 창(아래에서 올라오는 창): 시간 점을 누르면 "무엇을 + 얼마나"를 정하고,
// 이미 있는 일정의 시간을 눌렀을 땐 "얼마나"만 다시 정해요. (길이 바꾸기)
// 움직임: 열 때 뒤가 반투명하게 덮이며(scrim) 창이 아래에서 미끄러져 올라오고, 닫을 때는 반대로 내려가요.
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DurationPlanner } from '@/components/duration-planner';
import { ThemedText } from '@/components/themed-text';
import { alpha, Button, PressableScale } from '@/components/ui-kit';
import { SLOT_KIND_ORDER, SLOT_KINDS } from '@/constants/slot-kinds';
import { Motion, NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import type { SlotKind } from '@/types/plan';
import { formatClock, formatDuration, STEPS_PER_HOUR } from '@/utils/timeline';

const SLIDE = 360; // 창이 올라오기 시작하는 곳 (화면 아래로 몇 픽셀)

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
  // "동작 줄이기" 설정은 여기(계속 살아 있는 부품)에서 읽어서 창에 넘겨줘요.
  // 창은 열 때마다 새로 만들어져서, 창 안에서 읽으면 처음 순간엔 아직 모를 수 있거든요.
  const reduced = useReducedMotion();
  // 창이 열릴 때마다 안쪽을 새로 만들어서(key), 고른 값이 처음 값으로 돌아가게 해요.
  if (!props.startAt) return <Modal visible={false} transparent />;
  return (
    <EditorSheet
      key={`${props.startAt.getTime()}-${props.fixedKind ?? ''}`}
      {...props}
      reduced={reduced}
    />
  );
}

function EditorSheet({
  startAt,
  maxSteps,
  fixedKind,
  initialSteps,
  onSubmit,
  onClose,
  reduced,
}: Props & { reduced: boolean }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets(); // 아이폰 아래쪽 막대(홈 표시줄)에 버튼이 가리지 않게
  const [kind, setKind] = useState<SlotKind | null>(fixedKind ?? null);
  // 처음 길이: 길이 바꾸기면 지금 길이, 새 일정이면 1시간 (넣을 수 있는 만큼까지만)
  const [steps, setSteps] = useState(Math.min(initialSteps ?? STEPS_PER_HOUR, maxSteps));
  // 닫히는 중이면 그 순간의 최대 길이를 기억해 둬요. (null = 열려 있음)
  // 저장하자마자 새 일정이 생겨 maxSteps가 줄어도, 내려가는 동안 창 안이 흔들리지 않게요.
  const [frozenMax, setFrozenMax] = useState<number | null>(null);
  const closing = frozenMax !== null;
  const resizing = fixedKind !== undefined;
  const max = frozenMax ?? maxSteps;
  const chosen = Math.min(steps, max); // 실제로 넣을 길이

  // 0 = 닫힘, 1 = 열림. 이 숫자 하나로 뒤 막(scrim)과 창의 위치·투명도를 같이 움직여요.
  const [open] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // 스프링: 처음엔 빠르게 올라오다가 끝에서 부드럽게 멈춰요 (bounciness 0 = 튀지 않게)
    Animated.spring(open, {
      toValue: 1,
      speed: 16,
      bounciness: 0,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [open]);

  // 닫기: 창이 내려가는 움직임이 끝나면 부모에게 "닫혔어요"를 알려요.
  function close() {
    if (closing) return; // 이미 닫는 중이면 무시
    setFrozenMax(maxSteps);
    Animated.timing(open, {
      toValue: 0,
      duration: Motion.base,
      easing: Easing.in(Easing.cubic), // 천천히 시작해서 빠르게 사라져요
      useNativeDriver: NATIVE_DRIVER,
    }).start(() => onClose());
  }

  // 저장은 바로 시작하고(빠르게 느껴지게), 창은 내려가는 움직임과 함께 닫아요.
  function submit() {
    if (!kind || closing) return;
    onSubmit(kind, chosen);
    close();
  }

  if (!startAt) return null;

  const duration = formatDuration(chosen); // 예) "2시간 30분"
  const title = resizing
    ? `${SLOT_KINDS[fixedKind].emoji} ${SLOT_KINDS[fixedKind].name}, 얼마나 할까요?`
    : `${formatClock(startAt)}부터 뭐 할까요?`;
  // 버튼 글자는 "누르면 무슨 일이 일어나는지" 그대로 말해요. 예) "19:00부터 2시간 일정 넣기"
  // ("시간"·"분"은 받침이 있어서 "으로"가 맞아요)
  const buttonLabel = resizing
    ? `${duration}으로 바꾸기`
    : kind
      ? `${formatClock(startAt)}부터 ${duration} 일정 넣기`
      : '무엇을 할지 먼저 골라 주세요';

  // 움직임 계산 (clamp: 0~1 밖으로 넘치지 않게 잘라요)
  const fade = open.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const translateY = open.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0 : SLIDE, 0], // 동작 줄이기면 미끄러지지 않고 나타나기만 해요
    extrapolate: 'clamp',
  });

  return (
    // Modal: 화면 위에 덮어서 뜨는 창. 움직임은 직접 만들어서 animationType은 "none"이에요.
    <Modal visible transparent animationType="none" onRequestClose={close}>
      <View style={styles.root}>
        {/* 뒤를 덮는 반투명 막(scrim). 누르면 닫혀요 */}
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim, opacity: fade }]}>
          <Pressable
            style={styles.flex}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="창 닫기"
          />
        </Animated.View>

        {/* 아래에서 올라오는 창 */}
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              paddingBottom: insets.bottom + Spacing.four,
              boxShadow: `0px -8px 28px ${alpha(theme.shadow, 0.18)}`, // 위쪽으로 은은한 그림자
              opacity: fade,
              transform: [{ translateY }],
            },
          ]}>
          {/* 손잡이 모양: "아래에서 올라온 창"이라는 걸 알려 줘요 */}
          <View style={[styles.grabber, { backgroundColor: theme.backgroundSelected }]} />

          <View style={styles.titleRow}>
            <ThemedText type="subtitle" style={styles.flex}>
              {title}
            </ThemedText>
            <Pressable
              onPress={close}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="닫기"
              style={({ pressed }) => [
                styles.close,
                { backgroundColor: theme.backgroundElement },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                ✕
              </ThemedText>
            </Pressable>
          </View>

          {/* 무엇을: 큰 타일 3개 중 하나 (새 일정일 때만) */}
          {!resizing && (
            <View style={styles.kinds}>
              {SLOT_KIND_ORDER.map((k) => (
                <KindTile
                  key={k}
                  kind={k}
                  selected={kind === k}
                  reduced={reduced}
                  onPress={() => setKind(k)}
                />
              ))}
            </View>
          )}

          {/* 얼마나: 30분 칸 플래너 */}
          <View style={styles.section}>
            {!resizing && (
              <ThemedText type="smallBold" themeColor="textSecondary">
                얼마나 할까요?
              </ThemedText>
            )}
            <DurationPlanner startAt={startAt} steps={chosen} maxSteps={max} onChange={setSteps} />
          </View>

          <Button label={buttonLabel} onPress={submit} disabled={!kind} />
        </Animated.View>
      </View>
    </Modal>
  );
}

// 일정 종류를 고르는 큰 타일 하나 (그림 + 이름 + 짧은 예시)
function KindTile({
  kind,
  selected,
  reduced,
  onPress,
}: {
  kind: SlotKind;
  selected: boolean;
  reduced: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const info = SLOT_KINDS[kind];
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${info.name}, ${info.hint}`}
      style={[
        styles.tile,
        selected
          ? { backgroundColor: theme.accentSoft, borderColor: theme.accent }
          : { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundElement },
      ]}>
      <ThemedText style={styles.tileEmoji}>{info.emoji}</ThemedText>
      <ThemedText type="smallBold" style={selected ? { color: theme.accentText } : undefined}>
        {info.name}
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
        {info.hint}
      </ThemedText>
      {selected && <CheckBadge reduced={reduced} />}
    </PressableScale>
  );
}

// 고른 타일 오른쪽 위의 ✓ 표시. 나타날 때 "톡" 튀어나와요.
// 색만으로 구분하지 않고 모양(✓)으로도 "골랐다"를 알려 줘요. (색을 잘 구분하기 어려운 사람을 위해)
function CheckBadge({ reduced }: { reduced: boolean }) {
  const theme = useTheme();
  const [scale] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      speed: 20,
      bounciness: 14,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [scale]);
  return (
    <Animated.View
      style={[styles.check, { backgroundColor: theme.accent, transform: [{ scale }] }]}>
      <ThemedText style={[styles.checkMark, { color: theme.onAccent }]}>✓</ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    justifyContent: 'flex-end', // 창을 아래쪽에 붙여요
  },
  sheet: {
    width: '100%',
    maxWidth: 480, // 컴퓨터(웹)에서 창이 너무 넓어지지 않게 폰 너비로
    alignSelf: 'center',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    gap: Spacing.three,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: Radius.pill,
    marginBottom: Spacing.one,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  close: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  kinds: { flexDirection: 'row', gap: Spacing.two },
  tile: {
    flex: 1,
    minHeight: 104,
    borderRadius: Radius.lg,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.one, // 종류가 4개라 한 줄에 4칸이 들어가게 좁혔어요
  },
  tileEmoji: { fontSize: 30, lineHeight: 38 },
  check: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 20,
    height: 20,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { fontSize: 12, lineHeight: 14, fontWeight: 800 },
  section: { gap: Spacing.two },
});
