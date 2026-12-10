// 하단 탭(홈·마이) 틀이에요.
// 폴더 이름의 괄호 (tabs) 는 "묶음"이라는 뜻이라 주소에는 나타나지 않아요.
// 그래서 home.tsx의 주소는 "/(tabs)/home"이 아니라 그냥 "/home"이에요.
// NativeTabs는 아이폰의 진짜 기본 탭 바를 그대로 쓰는 Expo Router 기능이에요.
// 고른 탭은 ① 꽉 찬 아이콘(house.fill) ② 진한 주인공 색(accentText)으로 한눈에 보여요.
import { NativeTabs } from 'expo-router/native-tabs';
import { useTheme } from '@/hooks/use-theme';

export default function TabsLayout() {
  const colors = useTheme(); // 마이 탭에서 고른 테마 색

  return (
    <NativeTabs
      backgroundColor={colors.background}
      shadowColor={colors.border} // 탭 바 위쪽의 얇은 구분선 색
      disableTransparentOnScrollEdge // 화면 끝까지 내려도 탭 바 바탕이 투명해지지 않게 (글자가 잘 보이게)
      indicatorColor={colors.accentSoft}
      // 아이콘·글자 색: 안 고른 탭은 흐린 글자 색, 고른 탭은 잘 읽히는 진한 주인공 색
      tintColor={colors.accentText}
      iconColor={{ default: colors.textSecondary, selected: colors.accentText }}
      labelStyle={{
        default: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
        selected: { color: colors.accentText, fontSize: 11, fontWeight: '700' },
      }}>
      {/* name은 같은 폴더의 파일 이름과 같아야 해요 (home.tsx → "home") */}
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>홈</NativeTabs.Trigger.Label>
        {/* sf = 아이폰에 기본으로 들어 있는 아이콘(SF Symbols)의 이름이에요.
            default는 안 골랐을 때(빈 집), selected는 골랐을 때(꽉 찬 집) 모양이에요.
            src 그림은 SF Symbols가 없는 기기에서 대신 써요. */}
        <NativeTabs.Trigger.Icon
          sf={{ default: 'house', selected: 'house.fill' }}
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="my">
        <NativeTabs.Trigger.Label>마이</NativeTabs.Trigger.Label>
        {/* person = 사람 모양, person.fill = 꽉 찬 사람 모양 */}
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person', selected: 'person.fill' }}
          renderingMode="template"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
