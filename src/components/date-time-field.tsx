// 날짜·시간 고르기 (아이폰용). 아이폰 기본 달력(SwiftUI DatePicker)을 써요.
// 웹에서는 같은 이름의 date-time-field.web.tsx 가 대신 쓰여요.
// 다른 입력칸과 같은 모양(연한 바탕 + 얇은 테두리 + 둥근 모서리) 상자 안에 넣어서 한 줄로 맞췄어요.
import { DatePicker, Host } from '@expo/ui/swift-ui';
import { datePickerStyle, environment, tint } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-theme';

type Props = { value: Date; onChange: (date: Date) => void };

export function DateTimeField({ value, onChange }: Props) {
  const appTheme = useAppTheme(); // 지금 테마 (어두운 테마인지도 알려 줘요)
  const theme = appTheme.colors;
  return (
    <View
      style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      {/* Host: 아이폰 기본 부품(SwiftUI)을 React Native 화면 안에 넣어 주는 상자.
          colorScheme: 밤 테마에서는 달력 글자도 밝게 보여서 잘 읽혀요. */}
      <Host
        matchContents={{ vertical: true }}
        colorScheme={appTheme.dark ? 'dark' : 'light'}
        style={styles.host}>
        <DatePicker
          title="날짜·시간"
          selection={value}
          displayedComponents={['date', 'hourAndMinute']}
          range={{ start: new Date() }} // 지금보다 이전 날짜는 못 고르게 막아요
          onDateChange={onChange}
          // tint: 달력에서 고른 날짜를 앱의 주인공 색으로 칠해요
          modifiers={[
            datePickerStyle('compact'),
            tint(theme.accent),
            environment('locale', 'ko_KR'),
          ]}
        />
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 52,
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  host: { width: '100%' },
});
