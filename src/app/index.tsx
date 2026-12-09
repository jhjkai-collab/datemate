// ⭐ 닉네임 입장 화면
// 앱을 켜면 가장 먼저 보이는 화면이에요. (파일 이름이 index라서 주소가 "/"예요.)
// 1) 저장된 닉네임이 있으면 → 바로 홈으로 이동
// 2) 없으면 → 닉네임 입력칸을 보여 주고, 규칙에 맞으면 저장한 뒤 홈으로 이동
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { finishPendingLogin, loginWithKakao } from '@/lib/kakao-login';
import { showAlert } from '@/utils/dialog';
import { NICKNAME_MAX_LENGTH, validateNickname } from '@/utils/nickname';
import { loadNickname, saveNickname } from '@/utils/storage';

export default function NicknameScreen() {
  const theme = useTheme();

  // useState: 화면이 기억하는 값. 값이 바뀌면 화면이 자동으로 다시 그려져요.
  const [isLoading, setIsLoading] = useState(true); // 저장된 닉네임을 읽는 중인지
  const [savedNickname, setSavedNickname] = useState<string | null>(null); // 이미 저장된 닉네임
  const [input, setInput] = useState(''); // 사용자가 입력칸에 쓰고 있는 글자
  const [isSaving, setIsSaving] = useState(false); // 저장 버튼을 눌러 저장하는 중인지

  // useEffect: 화면이 처음 나타날 때 한 번 실행할 일을 적는 곳이에요.
  // 여기서는 "폰에 저장된 닉네임이 있는지" 확인해요.
  useEffect(() => {
    loadNickname().then((nickname) => {
      setSavedNickname(nickname);
      setIsLoading(false);
    });
  }, []);

  // 입력할 때마다 규칙 검사 결과를 새로 계산해요.
  const check = validateNickname(input);
  // 아직 아무것도 안 썼을 때는 빨간 안내문을 보여 주지 않아요. (처음부터 혼나면 기분 나쁘니까요)
  const showError = input.length > 0 && !check.ok;

  // "시작하기" 버튼을 눌렀을 때 실행되는 함수
  async function handleSubmit() {
    if (!check.ok || isSaving) return; // 규칙에 안 맞거나 이미 저장 중이면 아무것도 안 해요.
    setIsSaving(true);
    try {
      await saveNickname(input.trim());
      // router.replace: 지금 화면을 홈 화면으로 "바꿔치기". 뒤로 가기로 입장 화면에 돌아오지 않아요.
      router.replace('/home');
    } catch (error) {
      console.warn('닉네임 저장 실패:', error);
      setIsSaving(false);
    }
  }

  // "카카오로 로그인": 다른 폰에서 가입했던 사람이 기록을 되찾거나, 처음부터 카카오로 시작해요.
  // 웹은 카카오에 다녀온 뒤 기록 탭에서 결과를 보여 줘요. 아이폰은 여기서 바로 처리해요.
  async function handleKakao() {
    try {
      const ok = await loginWithKakao();
      if (!ok || Platform.OS === 'web') return;
      const result = await finishPendingLogin(); // 닉네임도 카카오 닉네임으로 정해 줘요
      if (result === 'switched') router.replace('/my');
      else showAlert('카카오 로그인에 실패했어요', '잠시 후 다시 해 주세요.');
    } catch (error) {
      console.warn('카카오 로그인 실패:', error);
      showAlert('카카오 로그인에 실패했어요', '잠시 후 다시 해 주세요.');
    }
  }

  // 1) 아직 읽는 중이면 빙글빙글 로딩 표시
  if (isLoading) {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  // 2) 이미 닉네임이 있으면 홈으로 바로 이동
  if (savedNickname) {
    return <Redirect href="/home" />;
  }

  // 3) 닉네임 입력 화면
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* 키보드가 올라올 때 입력칸이 가려지지 않게 화면을 위로 밀어 줘요 (아이폰은 padding 방식) */}
        <KeyboardAvoidingView
          style={styles.content}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ThemedText type="subtitle">datemate</ThemedText>
          <ThemedText themeColor="textSecondary">
            만날 때 부를 닉네임을 정해 주세요.{'\n'}가입은 필요 없어요.
          </ThemedText>

          <TextInput
            value={input}
            onChangeText={setInput} // 글자를 칠 때마다 input 값을 바꿔요
            placeholder="닉네임 (2~10자)"
            placeholderTextColor={theme.textSecondary}
            maxLength={NICKNAME_MAX_LENGTH} // 10자를 넘게는 아예 못 치게 막아요
            autoCapitalize="none" // 영문 첫 글자를 자동으로 대문자로 바꾸지 않게
            autoCorrect={false} // 자동 고침 끄기 (닉네임이 멋대로 바뀌면 안 되니까요)
            returnKeyType="done"
            onSubmitEditing={handleSubmit} // 키보드의 "완료"를 눌러도 제출
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.backgroundElement,
                borderColor: showError ? '#E5484D' : 'transparent',
              },
            ]}
          />

          {/* 안내 문구: 규칙에 안 맞으면 빨간 글씨로 이유를, 아니면 글자 수를 보여 줘요 */}
          {showError && !check.ok ? (
            <ThemedText type="small" style={styles.error}>
              {check.message}
            </ThemedText>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {input.trim().length}/{NICKNAME_MAX_LENGTH}자 · 한글, 영문, 숫자만 가능
            </ThemedText>
          )}

          <Pressable
            onPress={handleSubmit}
            disabled={!check.ok || isSaving}
            // pressed: 손가락으로 누르고 있는 동안 true → 살짝 흐리게 해서 눌린 느낌을 줘요
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: theme.accent },
              (!check.ok || isSaving) && styles.buttonDisabled,
              pressed && styles.buttonPressed,
            ]}>
            <ThemedText style={styles.buttonText}>{isSaving ? '저장 중…' : '시작하기'}</ThemedText>
          </Pressable>

          {/* 카카오 로그인: 이미 가입했거나, 카카오로 시작하고 싶은 사람 (선택) */}
          <Pressable
            onPress={handleKakao}
            style={({ pressed }) => [styles.kakaoButton, pressed && styles.buttonPressed]}>
            <ThemedText style={styles.kakaoText}>카카오로 로그인</ThemedText>
          </Pressable>
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            가입했다면 카카오로 로그인해서 기록을 이어 볼 수 있어요
          </ThemedText>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

// 화면 꾸미기(스타일). 웹의 CSS와 비슷하지만, 이름을 camelCase로 써요. (font-size → fontSize)
const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1 },
  safeArea: { flex: 1, paddingHorizontal: Spacing.four },
  content: { flex: 1, justifyContent: 'center', gap: Spacing.three },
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
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonPressed: { opacity: 0.7 },
  buttonText: { color: '#ffffff', fontWeight: 700 },
  // 카카오 공식 색: 노란 배경 + 검은 글자
  kakaoButton: {
    height: 52,
    borderRadius: 12,
    backgroundColor: '#FEE500',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kakaoText: { color: '#191919', fontWeight: 600 },
  centerText: { textAlign: 'center' },
});
