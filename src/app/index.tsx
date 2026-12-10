// ⭐ 닉네임 입장 화면
// 앱을 켜면 가장 먼저 보이는 화면이에요. (파일 이름이 index라서 주소가 "/"예요.)
// 1) 저장된 닉네임이 있으면 → 바로 홈으로 이동
// 2) 없으면 → 앱 소개 한 줄 + 닉네임 입력칸을 보여 주고, 규칙에 맞으면 저장한 뒤 홈으로 이동
// 3) "카카오로 로그인"은 전에 가입했던 사람을 위한 선택 버튼이에요.
//    주인공 버튼("시작하기")과 다투지 않게 아래쪽에 작고 조용하게 둬요.
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, FadeIn, PressableScale } from '@/components/ui-kit';
import { Motion, NATIVE_DRIVER, Radius, Spacing, KEYBOARD_DISMISS_MODE } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { finishPendingLogin, loginWithKakao } from '@/lib/kakao-login';
import { showAlert } from '@/utils/dialog';
import { NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH, validateNickname } from '@/utils/nickname';
import { loadNickname, saveNickname } from '@/utils/storage';

// 카카오 공식 버튼 색이에요. 카카오 브랜드 규칙이라 테마와 상관없이 이 색을 그대로 써요.
const KAKAO_YELLOW = '#FEE500';
const KAKAO_BLACK = '#191919';

// 한글은 'ㅈ → 주 → 준'처럼 조합하면서 써져요.
// 쓰는 중에 끝에 잠깐 붙는 'ㅈ', 'ㅏ' 같은 낱자를 찾는 규칙이에요.
const TRAILING_JAMO = /[ㄱ-ㅎㅏ-ㅣ]$/;

export default function NicknameScreen() {
  const theme = useTheme();
  const reduced = useReducedMotion(); // "동작 줄이기"를 켠 사람에게는 흔들기 효과를 빼요

  // useState: 화면이 기억하는 값. 값이 바뀌면 화면이 자동으로 다시 그려져요.
  const [isLoading, setIsLoading] = useState(true); // 저장된 닉네임을 읽는 중인지
  const [savedNickname, setSavedNickname] = useState<string | null>(null); // 이미 저장된 닉네임
  const [input, setInput] = useState(''); // 사용자가 입력칸에 쓰고 있는 글자
  const [isSaving, setIsSaving] = useState(false); // 저장 버튼을 눌러 저장하는 중인지
  const [isFocused, setIsFocused] = useState(false); // 입력칸을 눌러서 쓰는 중인지
  const [failedInput, setFailedInput] = useState<string | null>(null); // "시작하기"가 안 됐던 글자
  const [isKakaoBusy, setIsKakaoBusy] = useState(false); // 카카오 로그인 창을 여는 중인지
  const [shake] = useState(() => new Animated.Value(0)); // 입력칸 흔들기 값 (한 번만 만들어서 계속 써요)

  // useEffect: 화면이 처음 나타날 때 한 번 실행할 일을 적는 곳이에요.
  // 여기서는 "폰에 저장된 닉네임이 있는지" 확인해요.
  useEffect(() => {
    loadNickname().then((nickname) => {
      setSavedNickname(nickname);
      setIsLoading(false);
    });
  }, []);

  // ── 입력칸 아래 안내 문구 정하기 ──
  const value = input.trim(); // 앞뒤 공백은 빼고 봐요
  const justFailed = failedInput === input; // 방금 "시작하기"가 안 된 글자 그대로인지
  // 쓰는 중에 끝에 붙은 낱자('ㅈ')는 실수로 보지 않아요. (글자마다 빨간 글씨가 깜빡이지 않게)
  const composing = isFocused && !justFailed && TRAILING_JAMO.test(value);
  const typed = composing ? value.slice(0, -1) : value; // 실제로 검사할 글자
  const check = validateNickname(typed);
  const tooShort = typed.length < NICKNAME_MIN_LENGTH; // 아직 짧기만 한 상태 (틀린 건 아니에요)
  // 빨간 안내는 이럴 때만 보여 줘요. (처음부터 혼나면 기분 나쁘니까요)
  // ① "시작하기"가 안 됐을 때 ② 쓸 수 없는 글자를 넣었을 때 ③ 짧은 채로 입력칸을 벗어났을 때
  const isError = !check.ok && (justFailed || (value.length > 0 && (!tooShort || !isFocused)));

  // 안내 문구 4가지: 처음엔 규칙 → 쓰는 중엔 남은 글자 수 → 다 맞으면 초록 ✓ → 틀리면 빨간 이유
  let hint = `한글, 영문, 숫자로 ${NICKNAME_MIN_LENGTH}~${NICKNAME_MAX_LENGTH}자 써 주세요.`;
  let hintColor: 'textSecondary' | 'success' | 'danger' = 'textSecondary';
  if (check.ok) {
    hint = '✓ 이 닉네임으로 시작할 수 있어요.';
    hintColor = 'success';
  } else if (isError) {
    hint = check.message;
    hintColor = 'danger';
  } else if (typed.length > 0) {
    hint = `${NICKNAME_MIN_LENGTH - typed.length}자 더 써 주세요.`;
  }

  // 입력칸 테두리 색: 틀리면 빨강, 쓰는 중이면 주인공 색, 아니면 연한 선
  const borderColor = isError ? theme.danger : isFocused ? theme.accent : theme.border;

  // 틀린 채로 "시작하기"를 누르면 입력칸을 좌우로 살짝 흔들어서 "여기를 고쳐 주세요"라고 알려 줘요.
  function shakeInput() {
    if (reduced) return;
    shake.setValue(0);
    Animated.sequence(
      [8, -8, 5, -5, 0].map((toValue) =>
        Animated.timing(shake, {
          toValue,
          duration: Motion.base / 5, // 다섯 번 움직여서 모두 240ms
          useNativeDriver: NATIVE_DRIVER,
        }),
      ),
    ).start();
  }

  // "시작하기"(또는 키보드의 "완료")를 눌렀을 때 실행되는 함수
  async function handleSubmit() {
    if (isSaving) return; // 이미 저장 중이면 아무것도 안 해요
    // 누른 순간에는 쓰던 낱자까지 포함해서 진짜로 검사해요
    if (!validateNickname(input).ok) {
      setFailedInput(input); // 빨간 안내를 바로 보여 줘요
      shakeInput();
      return;
    }
    setIsSaving(true);
    try {
      await saveNickname(input.trim());
      // router.replace: 지금 화면을 홈 화면으로 "바꿔치기". 뒤로 가기로 입장 화면에 돌아오지 않아요.
      router.replace('/home');
    } catch (error) {
      console.warn('닉네임 저장 실패:', error);
      setIsSaving(false);
      showAlert('닉네임을 저장하지 못했어요', '잠시 후 다시 눌러 주세요.');
    }
  }

  // "카카오로 로그인": 다른 폰에서 가입했던 사람이 기록을 되찾거나, 처음부터 카카오로 시작해요.
  // 웹은 카카오에 다녀온 뒤 마이 탭에서 결과를 보여 줘요. 아이폰은 여기서 바로 처리해요.
  async function handleKakao() {
    if (isKakaoBusy) return; // 두 번 눌러도 한 번만 열려요
    setIsKakaoBusy(true);
    try {
      const ok = await loginWithKakao();
      if (!ok || Platform.OS === 'web') return;
      const result = await finishPendingLogin(); // 닉네임도 카카오 계정 것으로 정해 줘요
      if (result === 'switched') router.replace('/my');
      else showAlert('카카오로 로그인하지 못했어요', '잠시 후 다시 눌러 주세요.');
    } catch (error) {
      console.warn('카카오 로그인 실패:', error);
      showAlert('카카오로 로그인하지 못했어요', '잠시 후 다시 눌러 주세요.');
    } finally {
      setIsKakaoBusy(false); // 다시 누를 수 있게 돌려놔요
    }
  }

  // 1) 아직 읽는 중이면 빙글빙글 로딩 표시
  if (isLoading) {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator color={theme.accent} />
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
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/* 작은 폰에서 키보드가 올라와도 끝까지 볼 수 있게 스크롤을 넣었어요.
              keyboardShouldPersistTaps: 키보드가 떠 있어도 버튼이 한 번에 눌려요 */}
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={KEYBOARD_DISMISS_MODE}
            showsVerticalScrollIndicator={false}>
            {/* 화면 등장 애니메이션은 이 한 번만 써요 */}
            <FadeIn style={styles.flex}>
              <View style={styles.main}>
                {/* ① 이 앱이 무엇을 하는지 한 줄 약속 */}
                <View style={styles.hero}>
                  <View style={styles.brandRow}>
                    <View style={[styles.brandBadge, { backgroundColor: theme.accentSoft }]}>
                      <ThemedText style={styles.brandEmoji}>💗</ThemedText>
                    </View>
                    <ThemedText type="smallBold" themeColor="accentText" style={styles.brandName}>
                      datemate
                    </ThemedText>
                  </View>
                  <ThemedText type="title">우리 만남,{'\n'}같이 정해요</ThemedText>
                  <ThemedText themeColor="textSecondary">
                    밥·카페·놀거리를 링크 하나로 함께 골라요.
                  </ThemedText>
                </View>

                {/* ② 닉네임 입력칸: 이름표 + 글자 수 + 입력칸 + 그때그때 바뀌는 안내 */}
                <View style={styles.field}>
                  <View style={styles.labelRow}>
                    <ThemedText type="smallBold">만날 때 부를 닉네임</ThemedText>
                    {/* 지금 글자 수 / 최대 글자 수 (예: 3/10) */}
                    <ThemedText type="caption" themeColor="textSecondary">
                      {value.length}/{NICKNAME_MAX_LENGTH}
                    </ThemedText>
                  </View>
                  {/* 틀렸을 때 좌우로 흔들리는 상자 */}
                  <Animated.View style={{ transform: [{ translateX: shake }] }}>
                    <TextInput
                      value={input}
                      onChangeText={setInput} // 글자를 칠 때마다 input 값을 바꿔요
                      onFocus={() => setIsFocused(true)}
                      onBlur={() => setIsFocused(false)}
                      placeholder="예) 준이, minji"
                      placeholderTextColor={theme.textSecondary}
                      maxLength={NICKNAME_MAX_LENGTH} // 10자를 넘게는 아예 못 치게 막아요
                      autoCapitalize="none" // 영문 첫 글자를 자동으로 대문자로 바꾸지 않게
                      autoCorrect={false} // 자동 고침 끄기 (닉네임이 멋대로 바뀌면 안 되니까요)
                      clearButtonMode="while-editing" // 아이폰: 한 번에 지우는 ⓧ 버튼
                      returnKeyType="done"
                      onSubmitEditing={handleSubmit} // 키보드의 "완료"를 눌러도 시작해요
                      accessibilityLabel="만날 때 부를 닉네임"
                      style={[
                        styles.input,
                        {
                          color: theme.text,
                          backgroundColor: theme.backgroundElement,
                          borderColor,
                        },
                      ]}
                    />
                  </Animated.View>
                  {/* accessibilityLiveRegion: 안내가 바뀌면 화면 읽기 프로그램이 읽어 줘요 */}
                  <ThemedText type="small" themeColor={hintColor} accessibilityLiveRegion="polite">
                    {hint}
                  </ThemedText>
                </View>

                {/* ③ 이 화면의 주인공 버튼 (닉네임이 규칙에 맞으면 눌려요) */}
                <View style={styles.actions}>
                  <Button
                    label="시작하기"
                    onPress={handleSubmit}
                    disabled={!check.ok}
                    loading={isSaving}
                  />
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                    가입하지 않아도 바로 쓸 수 있어요.
                  </ThemedText>
                </View>
              </View>

              {/* ④ 카카오 로그인 (선택): 처음 쓰는 사람도, 전에 가입했던 사람도 누를 수 있어요 */}
              <View style={styles.kakaoArea}>
                <ThemedText type="small" themeColor="textSecondary">
                  카카오로 시작하면 폰을 바꿔도 기록이 남아요
                </ThemedText>
                <PressableScale
                  onPress={handleKakao}
                  disabled={isKakaoBusy}
                  accessibilityRole="button"
                  accessibilityLabel="카카오로 로그인"
                  accessibilityState={{ busy: isKakaoBusy }}
                  style={[styles.kakaoButton, isKakaoBusy && styles.kakaoBusy]}>
                  {isKakaoBusy ? (
                    <ActivityIndicator color={KAKAO_BLACK} />
                  ) : (
                    <>
                      <KakaoSymbol />
                      <ThemedText type="smallBold" style={styles.kakaoText}>
                        카카오로 로그인
                      </ThemedText>
                    </>
                  )}
                </PressableScale>
              </View>
            </FadeIn>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

// 카카오 말풍선 그림: 동그란 말풍선 + 왼쪽 아래 작은 꼬리(세모)
// 그림 파일 없이 상자 두 개로 그려요. (카카오 버튼 규칙: 노란 바탕 + 검은 말풍선)
function KakaoSymbol() {
  return (
    <View style={styles.kakaoSymbol}>
      <View style={styles.kakaoBubble} />
      <View style={styles.kakaoTail} />
    </View>
  );
}

// 화면 꾸미기(스타일). 웹의 CSS와 비슷하지만, 이름을 camelCase로 써요. (font-size → fontSize)
const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1 },
  safeArea: { flex: 1, paddingHorizontal: Spacing.four },
  scroll: { flexGrow: 1, paddingVertical: Spacing.four },
  // 가운데 묶음: 소개 → 입력칸 → 버튼
  main: { flex: 1, justifyContent: 'center', gap: Spacing.four },
  hero: { gap: Spacing.two, marginBottom: Spacing.two },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  brandBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandEmoji: { fontSize: 20, lineHeight: 26 },
  brandName: { letterSpacing: 0.5 },
  field: { gap: Spacing.two },
  labelRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  input: {
    height: 56,
    borderRadius: Radius.md,
    borderWidth: 2, // 쓰는 중(주인공 색)·틀림(빨강)이 잘 보이게 조금 두껍게
    paddingHorizontal: Spacing.three,
    fontSize: 18,
    fontWeight: 600,
    outlineWidth: 0, // 웹: 브라우저 기본 테두리 대신 위의 테두리 색으로 "쓰는 중"을 보여 줘요
  },
  actions: { gap: Spacing.two },
  centerText: { textAlign: 'center' },
  // 아래쪽 카카오 묶음: 작고 조용하게
  kakaoArea: { alignItems: 'center', gap: Spacing.two, paddingTop: Spacing.four },
  kakaoButton: {
    minWidth: 168,
    height: 44, // 손가락으로 누르기 좋은 최소 크기
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.pill,
    backgroundColor: KAKAO_YELLOW,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  kakaoBusy: { opacity: 0.7 },
  kakaoText: { color: KAKAO_BLACK },
  kakaoSymbol: { width: 18, height: 18 },
  kakaoBubble: {
    position: 'absolute',
    top: 1,
    left: 0,
    width: 18,
    height: 14,
    borderRadius: 9,
    backgroundColor: KAKAO_BLACK,
  },
  // 테두리 세 개로 만드는 작은 세모 (아래를 가리키다가 살짝 왼쪽으로 기울여요)
  kakaoTail: {
    position: 'absolute',
    top: 12,
    left: 3,
    width: 0,
    height: 0,
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: KAKAO_BLACK,
    transform: [{ rotate: '25deg' }],
  },
});
