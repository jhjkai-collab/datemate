// 앱 전체를 감싸는 "가장 바깥 틀"이에요.
// Expo Router에서는 src/app 폴더의 파일 하나하나가 화면이 되고,
// _layout.tsx는 그 화면들을 어떻게 보여 줄지(쌓을지, 탭으로 할지) 정해요.
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { DialogHost } from '@/components/dialog-host';
import { useAppTheme, useTheme } from '@/hooks/use-theme';

// 앱이 켜질 때 나오는 로고 화면(스플래시)을 바로 닫지 않고 잠깐 유지해요.
// AnimatedSplashOverlay가 애니메이션이 끝나면 닫아 줘요.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // 마이 탭에서 고른 테마 (hooks/use-theme.ts)
  const appTheme = useAppTheme();
  const colors = appTheme.colors;
  // 화면 위쪽 제목줄·뒤로 버튼 같은 기본 부품에도 테마 색을 알려 줘요
  const base = appTheme.dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accentText, // 뒤로 버튼 등 (잘 읽히는 진한 주인공 색)
      background: colors.background,
      card: colors.background, // 제목줄 바탕
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    // GestureHandlerRootView: 기록 탭의 "밀어서 삭제" 같은 손가락 동작을 쓰려면 앱 전체를 감싸야 해요
    <GestureHandlerRootView style={[styles.root, { backgroundColor: colors.outside }]}>
      <ThemeProvider value={navTheme}>
        {/* 위쪽 시계·배터리 글자 색: 어두운 테마면 흰색, 아니면 검은색 */}
        <StatusBar style={appTheme.dark ? 'light' : 'dark'} />
        {/* 컴퓨터(웹)에서는 화면이 너무 넓어지지 않게, 폰 너비(480px)로 가운데에 모아요 */}
        <View style={[styles.frame, { backgroundColor: colors.background }]}>
          {/* Stack: 화면을 카드처럼 위로 쌓는 방식. headerShown: false는 위쪽 제목줄을 숨긴다는 뜻 */}
          <Stack
            screenOptions={{
              headerShown: false,
              headerShadowVisible: false, // 제목줄 아래 그림자 선을 없애서 화면과 한 덩어리로 보여요
              headerTintColor: colors.accentText, // 뒤로 버튼 색
              headerTitleStyle: { fontSize: 17, fontWeight: '700', color: colors.text },
            }}>
            {/* index = 닉네임 입장 화면 */}
            <Stack.Screen name="index" />
            {/* (tabs) = 홈·마이 하단 탭이 있는 화면 묶음. 입장 후에는 뒤로 가기 제스처로 돌아오지 않게 막아요 */}
            <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
            {/* session/new = 새 만남 만들기 화면. 이 화면만 위쪽 제목줄을 보여 줘서 "‹ 뒤로" 버튼이 생겨요.
            headerBackTitle: 뒤로 버튼 옆 글자 */}
            <Stack.Screen
              name="session/new"
              options={{
                headerShown: true,
                title: '만남 만들기',
                headerBackTitle: '홈',
                headerRight: HomeButton,
              }}
            />
            {/* session/[id] = 저장된 만남 화면. [id] 자리에 만남의 고유 번호가 들어가요 */}
            <Stack.Screen
              name="session/[id]"
              options={{
                headerShown: true,
                title: '우리 만남',
                headerBackTitle: '홈',
                headerRight: HomeButton,
              }}
            />
            {/* join/[id] = 링크로 들어온 친구가 보는 참여 화면 */}
            <Stack.Screen
              name="join/[id]"
              options={{
                headerShown: true,
                title: '초대받은 만남',
                headerBackTitle: '홈',
                headerRight: HomeButton,
              }}
            />
          </Stack>
        </View>
        <AnimatedSplashOverlay />
        {/* 웹용 알림창·확인창 (아이폰은 기본 알림창을 써서 아무것도 안 그려요) */}
        <DialogHost />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

// 위쪽 오른편 "🏠 홈" 버튼. 링크로 바로 들어와서 뒤로 가기가 없을 때도 홈으로 갈 수 있어요.
// dismissTo: 쌓인 화면을 홈까지 닫아요. 홈이 쌓여 있지 않으면(링크로 바로 온 경우) 홈으로 바꿔요.
function HomeButton() {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.dismissTo('/home')}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="홈으로 가기"
      style={({ pressed }) => [styles.home, pressed && { opacity: 0.5 }]}>
      <Text style={[styles.homeText, { color: theme.accentText }]}>홈</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  home: { paddingHorizontal: 8 },
  homeText: { fontSize: 16, fontWeight: '700' },
  frame: Platform.select({
    // 웹: 최대 너비 480px, 좌우 가운데 정렬(alignSelf: 'center')
    // 그림자로 살짝 띄워서 폰 화면처럼 보이게 해요
    web: {
      flex: 1,
      width: '100%',
      maxWidth: 480,
      alignSelf: 'center',
      boxShadow: '0 0 40px rgba(0,0,0,0.08)',
    },
    // 아이폰: 원래대로 화면 전체
    default: { flex: 1 },
  }),
});
