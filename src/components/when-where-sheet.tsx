// ✏️ 언제·어디서 고치기 창 (만남 화면, 만든 사람만)
// 만들 때 정한 날짜(당일치기 / 몇 박 며칠)와 지역을 바꿔요.
// 움직임: 일정 넣기 창(slot-editor)과 같아요. 뒤가 반투명하게 덮이며 창이 아래에서 올라와요.
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { TripDateField } from '@/components/trip-date-field';
import { Button, PressableScale } from '@/components/ui-kit';
import { Motion, NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

const AREA_MIN = 2;
const AREA_MAX = 20;
const SLIDE = 600; // 창이 올라오기 전 얼마나 아래에 있는지

export type WhenWhere = { meetAt: Date; endDate: Date | null; area: string };

type Props = {
  value: WhenWhere | null; // null이면 닫혀 있어요
  onSubmit: (next: WhenWhere) => void;
  onClose: () => void;
};

export function WhenWhereSheet({ value, onSubmit, onClose }: Props) {
  const reduced = useReducedMotion();
  if (!value) return <Modal visible={false} transparent />;
  // key: 열 때마다 안쪽을 새로 만들어서 지금 값에서 시작해요
  return (
    <Sheet
      key={value.meetAt.getTime()}
      value={value}
      onSubmit={onSubmit}
      onClose={onClose}
      reduced={reduced}
    />
  );
}

function Sheet({
  value,
  onSubmit,
  onClose,
  reduced,
}: {
  value: WhenWhere;
  onSubmit: (next: WhenWhere) => void;
  onClose: () => void;
  reduced: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [meetAt, setMeetAt] = useState(value.meetAt);
  const [endDate, setEndDate] = useState(value.endDate);
  const [area, setArea] = useState(value.area);
  const [closing, setClosing] = useState(false);
  const trimmed = area.trim();
  const areaOk = trimmed.length >= AREA_MIN;

  // 0 = 닫힘, 1 = 열림
  const [open] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(open, {
      toValue: 1,
      speed: 16,
      bounciness: 0,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [open]);

  function close() {
    if (closing) return;
    setClosing(true);
    Animated.timing(open, {
      toValue: 0,
      duration: Motion.base,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: NATIVE_DRIVER,
    }).start(() => onClose());
  }

  function submit() {
    if (!areaOk || closing) return;
    onSubmit({ meetAt, endDate, area: trimmed });
    close();
  }

  const fade = open.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const translateY = open.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0 : SLIDE, 0],
    extrapolate: 'clamp',
  });

  return (
    <Modal visible transparent animationType="none" onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim, opacity: fade }]}>
          <Pressable
            style={styles.flex}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="창 닫기"
          />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              paddingBottom: Math.max(insets.bottom, Spacing.three),
              opacity: fade,
              transform: [{ translateY }],
            },
          ]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <View style={styles.header}>
            <ThemedText type="subtitle" style={styles.flex}>
              언제, 어디서 만나요?
            </ThemedText>
            <PressableScale
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="닫기"
              style={[styles.closeButton, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="heading" themeColor="textSecondary">
                ✕
              </ThemedText>
            </PressableScale>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled">
            <ThemedText type="smallBold">📅 언제</ThemedText>
            <TripDateField
              meetAt={meetAt}
              endDate={endDate}
              onChange={(nextMeetAt, nextEnd) => {
                setMeetAt(nextMeetAt);
                setEndDate(nextEnd);
              }}
            />

            <ThemedText type="smallBold" style={styles.gapTop}>
              📍 어디서
            </ThemedText>
            <TextInput
              value={area}
              onChangeText={setArea}
              maxLength={AREA_MAX}
              placeholder="예: 강남역, 성수동, 부산 해운대"
              placeholderTextColor={theme.textSecondary}
              returnKeyType="done"
              onSubmitEditing={submit}
              accessibilityLabel="만나는 지역"
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.backgroundElement,
                  borderColor: areaOk ? theme.border : theme.danger,
                },
              ]}
            />
            <ThemedText
              type="caption"
              style={{ color: areaOk ? theme.textSecondary : theme.danger }}>
              {areaOk
                ? '지역을 바꾸면 장소 추천도 새 지역으로 바뀌어요.'
                : `지역은 ${AREA_MIN}글자 이상 써 주세요.`}
            </ThemedText>
          </ScrollView>

          <Button
            label={areaOk ? '이대로 바꾸기' : '지역을 먼저 써 주세요'}
            disabled={!areaOk}
            onPress={submit}
            style={styles.submit}
          />
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.four,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    marginBottom: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0 },
  body: { gap: Spacing.two, paddingBottom: Spacing.three },
  gapTop: { marginTop: Spacing.two },
  input: {
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  submit: { marginTop: Spacing.two },
});
