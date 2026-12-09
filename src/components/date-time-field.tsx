// 날짜·시간 고르기 (아이폰용). 아이폰 기본 달력(SwiftUI DatePicker)을 써요.
// 웹에서는 같은 이름의 date-time-field.web.tsx 가 대신 쓰여요.
import { DatePicker, Host } from '@expo/ui/swift-ui';
import { datePickerStyle, environment } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet } from 'react-native';

type Props = { value: Date; onChange: (date: Date) => void };

export function DateTimeField({ value, onChange }: Props) {
  return (
    // Host: 아이폰 기본 부품(SwiftUI)을 React Native 화면 안에 넣어 주는 상자.
    <Host matchContents={{ vertical: true }} style={styles.host}>
      <DatePicker
        title="날짜·시간"
        selection={value}
        displayedComponents={['date', 'hourAndMinute']}
        range={{ start: new Date() }} // 지금보다 이전 날짜는 못 고르게 막아요
        onDateChange={onChange}
        modifiers={[datePickerStyle('compact'), environment('locale', 'ko_KR')]}
      />
    </Host>
  );
}

const styles = StyleSheet.create({ host: { width: '100%' } });
