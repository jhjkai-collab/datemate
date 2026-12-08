// ⭐ 새 만남 만들기 화면 (임시 껍데기)
// 파일 위치가 src/app/session/new.tsx 라서 이 화면의 주소는 "/session/new"예요.
// 폴더 이름 → 주소의 한 칸, 파일 이름 → 마지막 칸. (Expo Router의 규칙)
// 날짜·시간, 지역, 예산, 취향 입력칸은 3번 기능에서 여기에 만들어요.
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function NewSessionScreen() {
  // 위쪽 제목줄과 "‹ 뒤로" 버튼은 _layout.tsx 설정 덕분에 자동으로 생겨요.
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="subtitle">곧 만들어요 🛠️</ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.text}>
        여기서 날짜·시간, 지역, 예산, 취향을 고를 수 있게 될 거예요.
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.two },
  text: { textAlign: 'center' },
});
