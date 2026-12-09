// ⭐ 홈 화면 (2번 기능)
// 하단 탭의 첫 번째 칸이에요. 닉네임으로 인사하고, "새 만남 만들기" 버튼을 보여 줘요.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { loadNickname } from '@/utils/storage';

export default function HomeScreen() {
  // useState<string | null>: "글자(string) 또는 값 없음(null)"만 담을 수 있다고
  // TypeScript에게 알려 주는 거예요. 다른 종류의 값을 넣으면 실행 전에 미리 빨간 줄로 알려 줘요.
  const [nickname, setNickname] = useState<string | null>(null);
  const theme = useTheme();

  // 💗 하트가 두근두근 뛰는 애니메이션 (커졌다 작아졌다를 계속 반복해요)
  const [beat] = useState(() => new Animated.Value(1)); // 한 번만 만들어서 계속 써요
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, {
          toValue: 1.18,
          duration: 260,
          easing: Easing.out(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(beat, {
          toValue: 1,
          duration: 260,
          easing: Easing.in(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.delay(900), // 잠깐 쉬었다가 다시
      ]),
    );
    loop.start();
    return () => loop.stop(); // 화면을 떠나면 멈춰요
  }, [beat]);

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

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* 위쪽: 인사말 */}
        <View style={styles.header}>
          <ThemedText type="small" style={[styles.brand, { color: theme.accent }]}>
            datemate
          </ThemedText>
          <ThemedText type="subtitle">안녕하세요, {nickname ?? ''}님</ThemedText>
          <ThemedText themeColor="textSecondary">오늘은 어디서 만날까요?</ThemedText>
        </View>

        {/* 가운데: 이 화면의 주인공 버튼 */}
        <View style={styles.center}>
          {/* 연한 테마색 동그라미 안에서 뛰는 하트 */}
          <View style={[styles.heartCircle, { backgroundColor: theme.accentSoft }]}>
            <Animated.Text style={[styles.heart, { transform: [{ scale: beat }] }]}>
              💗
            </Animated.Text>
          </View>
          <Pressable
            onPress={handleNewMeeting}
            // pressed: 손가락으로 누르고 있는 동안 true → 살짝 흐리게 해서 눌린 느낌을 줘요
            style={({ pressed }) => [
              styles.mainButton,
              { backgroundColor: theme.accent, shadowColor: theme.accent },
              pressed && styles.pressed,
            ]}>
            <ThemedText style={styles.mainButtonText}>＋ 새 만남 만들기</ThemedText>
          </Pressable>
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            날짜·지역·취향을 정하면 장소를 추천해 드려요.
          </ThemedText>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

// 화면 꾸미기. flex: 1 은 "남은 공간을 다 차지해"라는 뜻이에요.
const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, padding: Spacing.four },
  header: { gap: Spacing.one },
  brand: { fontWeight: 800, letterSpacing: 1 },
  heartCircle: {
    alignSelf: 'center',
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  heart: { fontSize: 64 },
  center: { flex: 1, justifyContent: 'center', gap: Spacing.three },
  centerText: { textAlign: 'center' },
  mainButton: {
    height: 60,
    borderRadius: 999, // 알약 모양
    // 버튼 아래 은은한 그림자 (색은 테마 색)
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainButtonText: { color: '#ffffff', fontSize: 18, fontWeight: 700 },
  pressed: { opacity: 0.7 },
});
