// ⭐ 만남 참여 화면 (6번 기능)
// 친구가 공유 링크를 누르면 이 화면이 열려요. 주소: /join/만남id
// 순서: 누가 초대했는지 → 어떤 만남인지(날짜·지역·할 것) → 닉네임 → "참여하기"
// 가입 없이 닉네임만 정하면 바로 참여돼요. 그래서 그 말을 입력칸 바로 위에 적어 뒀어요.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Card, EmptyState, FadeIn, SectionHeader, softShadow } from '@/components/ui-kit';
import { Motion, NATIVE_DRIVER, Radius, Spacing, KEYBOARD_DISMISS_MODE } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { formatMeetAt, formatTasteLines } from '@/utils/format';
import { formatTripLength, formatTripRange } from '@/utils/trip-days';
import { NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH, validateNickname } from '@/utils/nickname';
import { isJoined, joinSession, NicknameTakenError } from '@/utils/participants';
import { getInvite, type Invite } from '@/utils/sessions';
import { loadNickname, saveNickname } from '@/utils/storage';

export default function JoinScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets(); // 아이폰 아래쪽 홈 막대만큼 비워 두려고요
  const reduced = useReducedMotion();
  const { id } = useLocalSearchParams<{ id: string }>();

  // 화면 상태: 불러오는 중 / 이미 참여함 / 만남이 없음 / 불러오기 실패 / 만남 정보
  const [state, setState] = useState<'loading' | 'joined' | 'notFound' | 'error' | Invite>(
    'loading',
  );
  const [attempt, setAttempt] = useState(0); // "다시 불러오기"를 누를 때마다 1씩 늘어요 → 아래 useEffect가 다시 돌아요
  const [input, setInput] = useState(''); // 닉네임 입력칸
  const [savedNickname, setSavedNickname] = useState<string | null>(null); // 폰에 저장돼 있던 닉네임
  const [isSaving, setIsSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null); // 참여 실패 안내 문구
  const [focused, setFocused] = useState(false); // 입력칸을 누르고 있는지 (테두리 색)
  const [touched, setTouched] = useState(false); // 입력칸을 한 번이라도 떠났는지 (그 전엔 빨간 안내를 참아요)
  const [shake] = useState(() => new Animated.Value(0)); // 입력칸 흔들기 (-1 ~ 1)

  const hasSavedNickname = savedNickname !== null; // 폰에 닉네임이 이미 있는지

  // 화면이 열리면: 이미 참여했는지 → 만남 정보 → 저장된 닉네임 순서로 확인해요.
  useEffect(() => {
    // async 함수를 바로 만들어서 바로 실행해요. (useEffect 안에서 await를 쓰는 흔한 방법)
    (async () => {
      try {
        if (await isJoined(id)) {
          setState('joined');
          return;
        }
        // 참여 전이라 만남 표를 직접 못 읽어요. 초대 미리보기(get_invite)로 필요한 정보만 받아요.
        const session = await getInvite(id);
        const saved = await loadNickname();
        if (saved) {
          setInput(saved); // 쓰던 닉네임을 미리 채워 줘요 (바꿔도 돼요)
          setSavedNickname(saved);
        }
        setState(session ?? 'notFound');
      } catch (error) {
        console.warn('참여 화면 불러오기 실패:', error, `(시도 ${attempt + 1}번째)`);
        setState('error');
      }
    })();
  }, [id, attempt]);

  // 불러오기에 실패했을 때 "다시 불러오기"
  function retry() {
    setState('loading');
    setAttempt((n) => n + 1);
  }

  const check = validateNickname(input);
  // 빨간 안내는 칸을 한 번 떠난 뒤에만 보여 줘요. (한글은 쓰는 도중에 "ㅎ"처럼 잠깐 틀린 글자가 되니까요)
  const showError = touched && input.length > 0 && !check.ok;

  // 잘못됐을 때 입력칸을 좌우로 살짝 흔들어서 "여기를 봐 주세요"라고 알려 줘요.
  function nudge() {
    if (reduced) return;
    const step = Motion.base / 4; // 네 번 움직여서 모두 0.24초
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: step, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(shake, { toValue: -1, duration: step, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(shake, { toValue: 1, duration: step, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(shake, { toValue: 0, duration: step, useNativeDriver: NATIVE_DRIVER }),
    ]).start();
  }
  const shakeX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] });

  async function handleJoin() {
    if (isSaving) return;
    if (!check.ok) {
      // 키보드의 참여 키로 눌렀는데 닉네임이 규칙에 안 맞으면: 이유를 바로 보여 주고 흔들어요
      setTouched(true);
      nudge();
      return;
    }
    setIsSaving(true);
    setServerError(null);
    const nickname = input.trim();
    try {
      await joinSession(id, nickname);
      // 폰에 닉네임이 없던 사람이면, 다음에 앱을 켤 때 다시 묻지 않게 저장해 둬요.
      if (!hasSavedNickname) await saveNickname(nickname);
      router.replace(`/session/${id}`);
    } catch (error) {
      console.warn('참여 실패:', error);
      // 하루 참여 횟수 제한에 걸리면 데이터베이스가 보낸 안내 글을 그대로 보여 줘요
      const message = error instanceof Object && 'message' in error ? String(error.message) : '';
      setServerError(
        error instanceof NicknameTakenError
          ? '이 만남에 같은 닉네임이 있어요. 다른 닉네임을 써 주세요.'
          : message.includes('너무 많이')
            ? message
            : '참여하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.',
      );
      nudge();
      setIsSaving(false);
    }
  }

  if (state === 'loading') {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator color={theme.accent} />
        <ThemedText type="small" themeColor="textSecondary">
          초대장을 여는 중이에요
        </ThemedText>
      </ThemedView>
    );
  }
  // 이미 참여한 만남이면 바로 만남 화면으로 보내요.
  if (state === 'joined') return <Redirect href={`/session/${id}`} />;
  // 링크의 만남이 없을 때 (지워졌거나 주소가 잘못됨)
  if (state === 'notFound') {
    return (
      <ThemedView style={styles.center}>
        <EmptyState
          emoji="🔍"
          title="만남을 찾을 수 없어요"
          body="지워졌거나 링크가 잘못됐어요. 초대한 친구에게 링크를 다시 받아 주세요."
          // "/"(첫 화면)은 닉네임이 있으면 홈으로, 없으면 닉네임 입력으로 알아서 보내 줘요
          action={<Button label="홈으로 가기" size="md" onPress={() => router.replace('/')} />}
        />
      </ThemedView>
    );
  }
  // 인터넷이 끊겼거나 서버가 대답하지 않을 때
  if (state === 'error') {
    return (
      <ThemedView style={styles.center}>
        <EmptyState
          emoji="📡"
          title="만남 정보를 불러오지 못했어요"
          body="인터넷 연결을 확인하고 다시 불러와 주세요."
          action={<Button label="다시 불러오기" size="md" onPress={retry} />}
        />
      </ThemedView>
    );
  }

  const session = state;
  const host = session.hostNickname || '친구'; // 만든 사람 닉네임이 비어 있을 때를 대비해요
  const tasteLines = formatTasteLines(session.tastes); // 예: ["🍽️ 밥: 한식, 일식"]

  // 입력칸 아래 한 줄: 규칙 위반 > 서버 오류 > 저장된 닉네임 안내 > 규칙 안내 순서로 하나만 보여 줘요
  const helper = showError
    ? { text: check.ok ? '' : check.message, error: true }
    : serverError
      ? { text: serverError, error: true }
      : hasSavedNickname && input === savedNickname
        ? { text: '쓰던 닉네임을 넣어 뒀어요. 바꿔도 돼요.', error: false }
        : {
            text: `한글·영문·숫자로 ${NICKNAME_MIN_LENGTH}~${NICKNAME_MAX_LENGTH}자`,
            error: false,
          };

  // 입력칸 테두리: 오류면 빨강, 누르고 있으면 주인공 색, 아니면 얇은 기본 테두리
  const borderColor = helper.error ? theme.danger : focused ? theme.accent : theme.border;

  return (
    <ThemedView style={styles.container}>
      {/* automaticallyAdjustKeyboardInsets: (아이폰) 키보드가 올라오면 입력칸이 가려지지 않게 올려 줘요 */}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, Spacing.four) },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={KEYBOARD_DISMISS_MODE}
        automaticallyAdjustKeyboardInsets>
        {/* 화면 전체가 한 번만 살짝 떠오르며 나타나요 (초대장을 여는 느낌) */}
        <FadeIn style={styles.stack}>
          {/* 1. 누가 초대했는지 */}
          <View style={styles.hero}>
            <View style={[styles.heroBadge, { backgroundColor: theme.accentSoft }]}>
              <ThemedText style={styles.heroEmoji}>💌</ThemedText>
            </View>
            <ThemedText type="title" style={styles.centerText}>
              {host}님이{'\n'}만남에 초대했어요
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
              참여하면 같이 일정을 짜고 장소를 골라요.
            </ThemedText>
          </View>

          {/* 2. 어떤 만남인지 먼저 보여 줘요 (닉네임을 묻기 전에) */}
          <Card tone="outline" style={[styles.card, softShadow(theme.shadow, 1)]}>
            <ThemedText type="heading">{session.title}</ThemedText>
            <View style={styles.infoList}>
              <InfoRow
                icon="📅"
                text={
                  session.endDate
                    ? `${formatTripRange(session.meetAt, session.endDate)} · ${formatTripLength(session.meetAt, session.endDate)}`
                    : formatMeetAt(session.meetAt)
                }
              />
              <InfoRow icon="📍" text={session.area} />
            </View>
            {tasteLines.length > 0 && (
              <View style={styles.tasteList}>
                {tasteLines.map((line) => (
                  <ThemedText key={line} type="small" themeColor="textSecondary">
                    {line}
                  </ThemedText>
                ))}
              </View>
            )}
            {/* 함께하는 사람: 참여 전에는 만든 사람만 알 수 있어요 */}
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <View style={styles.hostRow}>
              <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
                <ThemedText type="smallBold" themeColor="onAccent">
                  {host.slice(0, 1)}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" numberOfLines={1} style={styles.shrink}>
                {host}
              </ThemedText>
              {/* accentSoft 바탕은 작은 글자 대비가 모자라서, 더 연한 backgroundElement 바탕을 써요 */}
              <View style={[styles.tag, { backgroundColor: theme.backgroundElement }]}>
                <ThemedText type="caption" themeColor="accentText">
                  만든 사람
                </ThemedText>
              </View>
            </View>
          </Card>

          {/* 3. 닉네임 → 참여하기 */}
          <View style={styles.form}>
            <SectionHeader title="내 닉네임" hint="가입 없이 닉네임만 있으면 바로 참여해요." />
            <Animated.View style={{ transform: [{ translateX: shakeX }] }}>
              <TextInput
                value={input}
                onChangeText={(text) => {
                  setInput(text);
                  if (serverError) setServerError(null); // 고치기 시작하면 지난 오류 안내는 지워요
                }}
                placeholder="예: 준현"
                placeholderTextColor={theme.textSecondary}
                maxLength={NICKNAME_MAX_LENGTH}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="join"
                onSubmitEditing={handleJoin}
                onFocus={() => setFocused(true)}
                onBlur={() => {
                  setFocused(false);
                  setTouched(true);
                }}
                accessibilityLabel="이 만남에서 쓸 닉네임"
                style={[
                  styles.input,
                  { color: theme.text, backgroundColor: theme.backgroundElement, borderColor },
                ]}
              />
            </Animated.View>
            <View style={styles.helperRow}>
              <ThemedText
                type="small"
                themeColor={helper.error ? 'danger' : 'textSecondary'}
                // 오류가 생기면 화면 읽기 기능이 바로 읽어 줘요
                accessibilityLiveRegion={helper.error ? 'polite' : 'none'}
                style={styles.flex}>
                {helper.text}
              </ThemedText>
              {/* 몇 글자 썼는지 / 최대 몇 글자인지 */}
              <ThemedText type="caption" themeColor="textSecondary">
                {input.length}/{NICKNAME_MAX_LENGTH}
              </ThemedText>
            </View>
          </View>

          <Button
            label="참여하기"
            onPress={handleJoin}
            disabled={!check.ok}
            loading={isSaving}
            accessibilityHint={`${host}님의 만남에 들어가요`}
          />
        </FadeIn>
      </ScrollView>
    </ThemedView>
  );
}

// 아이콘 + 글자 한 줄 (예: 📅 12월 12일 (금) 19:00)
function InfoRow({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={styles.infoRow}>
      <ThemedText style={styles.infoIcon}>{icon}</ThemedText>
      <ThemedText style={styles.flex}>{text}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
  },
  container: { flex: 1 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  centerText: { textAlign: 'center' },
  content: { paddingHorizontal: Spacing.four, paddingTop: Spacing.four },
  stack: { gap: Spacing.four },
  hero: { alignItems: 'center', gap: Spacing.two },
  heroBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  heroEmoji: { fontSize: 30, lineHeight: 36 },
  card: { gap: Spacing.three },
  infoList: { gap: Spacing.one },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  infoIcon: { width: 24, textAlign: 'center' },
  tasteList: { gap: Spacing.half },
  divider: { height: 1 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.sm,
  },
  form: { gap: Spacing.two },
  input: {
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  helperRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
});
