// ⭐ 홈 화면 (2번 기능)
// 하단 탭의 첫 번째 칸이에요. 닉네임으로 인사하고, "새 만남 만들기" 버튼을 보여 줘요.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { changeNickname } from '@/lib/kakao-login';
import { askText, showAlert } from '@/utils/dialog';
import { validateNickname } from '@/utils/nickname';
import { loadNickname } from '@/utils/storage';

export default function HomeScreen() {
  // useState<string | null>: "글자(string) 또는 값 없음(null)"만 담을 수 있다고
  // TypeScript에게 알려 주는 거예요. 다른 종류의 값을 넣으면 실행 전에 미리 빨간 줄로 알려 줘요.
  const [nickname, setNickname] = useState<string | null>(null);

  // 화면이 보일 때마다 저장된 닉네임을 불러와요. (카카오 로그인으로 닉네임이 바뀔 수 있어서요)
  useFocusEffect(
    useCallback(() => {
      loadNickname().then(setNickname);
    }, []),
  );

  // "새 만남 만들기"를 누르면 새 화면으로 이동해요.
  // router.push  = 지금 화면 "위에" 새 화면을 쌓아요. 그래서 뒤로 가기로 홈에 돌아올 수 있어요.
  // router.replace = 지금 화면을 "바꿔치기"해요. 뒤로 가기로 돌아올 수 없어요. (입장 화면에서 썼던 방식)
  function handleNewMeeting() {
    router.push('/session/new');
  }

  // "닉네임 바꾸기": 새 닉네임을 묻고, 규칙에 맞으면 내 닉네임을 바꿔요.
  // 내가 참여한 만남들의 닉네임도 같이 바뀌어요. (lib/kakao-login.ts 의 changeNickname)
  async function handleChangeNickname() {
    const input = await askText('새 닉네임 (2~10자, 한글·영문·숫자)', nickname ?? '');
    if (input === null) return; // 취소
    const name = input.trim();
    const check = validateNickname(name);
    if (!check.ok) {
      showAlert('닉네임을 바꾸지 못했어요', check.message);
      return;
    }
    await changeNickname(name);
    setNickname(name);
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* 위쪽: 인사말 */}
        <View style={styles.header}>
          <ThemedText type="subtitle">안녕하세요, {nickname ?? ''}님 👋</ThemedText>
          <ThemedText themeColor="textSecondary">오늘은 어디서 만날까요?</ThemedText>
        </View>

        {/* 가운데: 이 화면의 주인공 버튼 */}
        <View style={styles.center}>
          <Pressable
            onPress={handleNewMeeting}
            // pressed: 손가락으로 누르고 있는 동안 true → 살짝 흐리게 해서 눌린 느낌을 줘요
            style={({ pressed }) => [styles.mainButton, pressed && styles.pressed]}>
            <ThemedText style={styles.mainButtonText}>＋ 새 만남 만들기</ThemedText>
          </Pressable>
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            날짜·지역·취향을 정하면 장소를 추천해 드려요.
          </ThemedText>
        </View>

        {/* 아래쪽: 글자처럼 보이는 작은 버튼 */}
        <Pressable
          onPress={handleChangeNickname}
          style={({ pressed }) => [styles.linkButton, pressed && { opacity: 0.5 }]}>
          <ThemedText type="linkPrimary">닉네임 바꾸기</ThemedText>
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

// 화면 꾸미기. flex: 1 은 "남은 공간을 다 차지해"라는 뜻이에요.
const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, padding: Spacing.four },
  header: { gap: Spacing.two },
  center: { flex: 1, justifyContent: 'center', gap: Spacing.three },
  centerText: { textAlign: 'center' },
  mainButton: {
    height: 60,
    borderRadius: 16,
    backgroundColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainButtonText: { color: '#ffffff', fontSize: 18, fontWeight: 700 },
  pressed: { opacity: 0.7 },
  linkButton: { alignSelf: 'center', padding: Spacing.two },
});
