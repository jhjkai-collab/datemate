// 앱 전체를 감싸는 "가장 바깥 틀"이에요.
// Expo Router에서는 src/app 폴더의 파일 하나하나가 화면이 되고,
// _layout.tsx는 그 화면들을 어떻게 보여 줄지(쌓을지, 탭으로 할지) 정해요.
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Platform, StyleSheet, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';

// 앱이 켜질 때 나오는 로고 화면(스플래시)을 바로 닫지 않고 잠깐 유지해요.
// AnimatedSplashOverlay가 애니메이션이 끝나면 닫아 줘요.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // 폰이 다크 모드인지 라이트 모드인지 알아내요.
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* 컴퓨터(웹)에서는 화면이 너무 넓어지지 않게, 폰 너비(480px)로 가운데에 모아요 */}
      <View style={styles.frame}>
        {/* Stack: 화면을 카드처럼 위로 쌓는 방식. headerShown: false는 위쪽 제목줄을 숨긴다는 뜻 */}
        <Stack screenOptions={{ headerShown: false }}>
          {/* index = 닉네임 입장 화면 */}
          <Stack.Screen name="index" />
          {/* (tabs) = 홈·기록 하단 탭이 있는 화면 묶음. 입장 후에는 뒤로 가기 제스처로 돌아오지 않게 막아요 */}
          <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
          {/* session/new = 새 만남 만들기 화면. 이 화면만 위쪽 제목줄을 보여 줘서 "‹ 뒤로" 버튼이 생겨요.
            headerBackTitle: 뒤로 버튼 옆 글자 */}
          <Stack.Screen
            name="session/new"
            options={{ headerShown: true, title: '새 만남', headerBackTitle: '홈' }}
          />
          {/* session/[id] = 저장된 만남 화면. [id] 자리에 만남의 고유 번호가 들어가요 */}
          <Stack.Screen
            name="session/[id]"
            options={{ headerShown: true, title: '우리 만남', headerBackTitle: '홈' }}
          />
          {/* join/[id] = 링크로 들어온 친구가 보는 참여 화면 */}
          <Stack.Screen
            name="join/[id]"
            options={{ headerShown: true, title: '만남 참여', headerBackTitle: '홈' }}
          />
        </Stack>
      </View>
      <AnimatedSplashOverlay />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  frame: Platform.select({
    // 웹: 최대 너비 480px, 좌우 가운데 정렬(alignSelf: 'center')
    web: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
    // 아이폰: 원래대로 화면 전체
    default: { flex: 1 },
  }),
});
