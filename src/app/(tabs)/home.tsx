// 홈 화면 (임시 껍데기)
// 지금은 저장된 닉네임으로 인사만 해요. "새 만남 만들기" 버튼은 2번 기능에서 만들어요.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { clearNickname, loadNickname } from '@/utils/storage';

export default function HomeScreen() {
  const [nickname, setNickname] = useState<string | null>(null);

  // 화면이 처음 나타날 때 저장된 닉네임을 불러와요.
  useEffect(() => {
    loadNickname().then(setNickname);
  }, []);

  // "닉네임 바꾸기"를 누르면: 폰에 저장된 닉네임을 지우고 → 입장 화면("/")으로 돌아가요.
  // 입장 화면은 저장된 닉네임이 없으니 다시 입력칸을 보여 줘요.
  async function handleChangeNickname() {
    await clearNickname();
    router.replace('/');
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="subtitle">안녕하세요, {nickname ?? ''}님 👋</ThemedText>
        <ThemedText themeColor="textSecondary">곧 여기서 새 만남을 만들 수 있어요.</ThemedText>

        {/* 글자처럼 보이는 작은 버튼. 눌리는 동안 살짝 흐려져요 */}
        <Pressable
          onPress={handleChangeNickname}
          style={({ pressed }) => [styles.linkButton, pressed && { opacity: 0.5 }]}>
          <ThemedText type="linkPrimary">닉네임 바꾸기</ThemedText>
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, padding: Spacing.four, gap: Spacing.two },
  linkButton: { alignSelf: 'flex-start', marginTop: Spacing.three },
});
