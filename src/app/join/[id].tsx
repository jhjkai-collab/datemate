// ⭐ 만남 참여 화면 (6번 기능)
// 친구가 공유 링크를 누르면 이 화면이 열려요. 주소: /join/만남id
// 만남 정보를 보여 주고, 닉네임을 넣고 "참여하기"를 누르면 참여자가 돼요.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatBudgetLimit, formatMeetAt, formatTasteLines } from '@/utils/format';
import { NICKNAME_MAX_LENGTH, validateNickname } from '@/utils/nickname';
import { isJoined, joinSession, NicknameTakenError } from '@/utils/participants';
import { getInvite, type Invite } from '@/utils/sessions';
import { loadNickname, saveNickname } from '@/utils/storage';

export default function JoinScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();

  // 화면 상태: 불러오는 중 / 이미 참여함 / 못 찾음·오류 / 만남 정보
  const [state, setState] = useState<'loading' | 'joined' | 'error' | Invite>('loading');
  const [input, setInput] = useState(''); // 닉네임 입력칸
  const [hasSavedNickname, setHasSavedNickname] = useState(false); // 폰에 닉네임이 이미 있는지
  const [isSaving, setIsSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null); // 참여 실패 안내 문구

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
          setHasSavedNickname(true);
        }
        setState(session ?? 'error');
      } catch (error) {
        console.warn('참여 화면 불러오기 실패:', error);
        setState('error');
      }
    })();
  }, [id]);

  const check = validateNickname(input);
  const showError = input.length > 0 && !check.ok;

  async function handleJoin() {
    if (!check.ok || isSaving) return;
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
      setServerError(
        error instanceof NicknameTakenError
          ? '이 만남에 같은 닉네임이 있어요. 다른 닉네임을 써 주세요.'
          : '참여하지 못했어요. 잠시 후 다시 눌러 주세요.',
      );
      setIsSaving(false);
    }
  }

  if (state === 'loading') {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator />
      </ThemedView>
    );
  }
  // 이미 참여한 만남이면 바로 만남 화면으로 보내요.
  if (state === 'joined') return <Redirect href={`/session/${id}`} />;
  if (state === 'error') {
    return (
      <ThemedView style={styles.center}>
        <ThemedText themeColor="textSecondary">
          만남을 찾을 수 없어요. 링크를 다시 확인해 주세요.
        </ThemedText>
      </ThemedView>
    );
  }

  const session = state;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={styles.content}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ThemedText type="subtitle">{session.hostNickname}님의 초대 💌</ThemedText>
          <ThemedText type="smallBold">✨ {session.title}</ThemedText>

          {/* 어떤 만남인지 먼저 보여 줘요 */}
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText>📅 {formatMeetAt(session.meetAt)}</ThemedText>
            <ThemedText>📍 {session.area}</ThemedText>
            <ThemedText>💰 1인 {formatBudgetLimit(session.budgetPerPerson)}</ThemedText>
            {formatTasteLines(session.tastes).map((line) => (
              <ThemedText key={line}>{line}</ThemedText>
            ))}
          </View>

          <ThemedText themeColor="textSecondary">이 만남에서 쓸 닉네임을 정해 주세요.</ThemedText>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="닉네임 (2~10자)"
            placeholderTextColor={theme.textSecondary}
            maxLength={NICKNAME_MAX_LENGTH}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={handleJoin}
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.backgroundElement,
                borderColor: showError ? '#E5484D' : 'transparent',
              },
            ]}
          />
          {/* 규칙 위반 안내 > 서버 오류 안내 순서로 하나만 보여 줘요 */}
          {showError && !check.ok ? (
            <ThemedText type="small" style={styles.error}>
              {check.message}
            </ThemedText>
          ) : serverError ? (
            <ThemedText type="small" style={styles.error}>
              {serverError}
            </ThemedText>
          ) : null}

          <Pressable
            onPress={handleJoin}
            disabled={!check.ok || isSaving}
            style={({ pressed }) => [
              styles.button,
              (!check.ok || isSaving) && styles.buttonDisabled,
              pressed && styles.buttonPressed,
            ]}>
            <ThemedText style={styles.buttonText}>
              {isSaving ? '참여하는 중…' : '참여하기'}
            </ThemedText>
          </Pressable>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  container: { flex: 1 },
  safeArea: { flex: 1, paddingHorizontal: Spacing.four },
  content: { flex: 1, justifyContent: 'center', gap: Spacing.three },
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  input: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.three,
    fontSize: 18,
  },
  error: { color: '#E5484D' },
  button: {
    height: 52,
    borderRadius: 12,
    backgroundColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { opacity: 0.4 },
  buttonPressed: { opacity: 0.7 },
  buttonText: { color: '#ffffff', fontWeight: 700 },
});
