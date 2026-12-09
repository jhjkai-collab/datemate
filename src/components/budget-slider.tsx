// 예산 드래그 막대 (아이폰용). 아이폰 기본 슬라이더(SwiftUI Slider)를 써요.
// 웹에서는 budget-slider.web.tsx 가 대신 쓰여요.
import { Host, Slider } from '@expo/ui/swift-ui';
import { StyleSheet } from 'react-native';

type Props = {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
};

export function BudgetSlider({ value, min, max, step, onChange }: Props) {
  return (
    <Host matchContents={{ vertical: true }} style={styles.host}>
      <Slider value={value} min={min} max={max} step={step} onValueChange={onChange} />
    </Host>
  );
}

const styles = StyleSheet.create({ host: { width: '100%' } });
