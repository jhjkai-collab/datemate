// 하단 탭(홈·마이) 틀이에요.
// 폴더 이름의 괄호 (tabs) 는 "묶음"이라는 뜻이라 주소에는 나타나지 않아요.
// 그래서 home.tsx의 주소는 "/(tabs)/home"이 아니라 그냥 "/home"이에요.
// NativeTabs는 아이폰의 진짜 기본 탭 바를 그대로 쓰는 Expo Router 기능이에요.
import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

export default function TabsLayout() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}>
      {/* name은 같은 폴더의 파일 이름과 같아야 해요 (home.tsx → "home") */}
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>홈</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="my">
        <NativeTabs.Trigger.Label>마이</NativeTabs.Trigger.Label>
        {/* sf = 아이폰에 기본으로 들어 있는 아이콘(SF Symbols)의 이름이에요. "person"은 사람 모양 */}
        <NativeTabs.Trigger.Icon sf="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
