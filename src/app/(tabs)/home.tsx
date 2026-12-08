// 홈 화면 (임시 껍데기)
// 지금은 저장된 닉네임으로 인사만 해요. "새 만남 만들기" 버튼은 2번 기능에서 만들어요.
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { loadNickname } from '@/utils/storage';

export default function HomeScreen() {
  const [nickname, setNickname] = useState<string | null>(null);

  // 화면이 처음 나타날 때 저장된 닉네임을 불러와요.
  useEffect(() => {
    loadNickname().then(setNickname);
  }, []);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="subtitle">안녕하세요, {nickname ?? ''}님 👋</ThemedText>
        <ThemedText themeColor="textSecondary">곧 여기서 새 만남을 만들 수 있어요.</ThemedText>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, padding: Spacing.four, gap: Spacing.two },
});
