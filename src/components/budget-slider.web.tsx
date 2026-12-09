// 예산 드래그 막대 (웹용). 브라우저 기본 막대 <input type="range">를 써요.
type Props = {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
};

export function BudgetSlider({ value, min, max, step, onChange }: Props) {
  return (
    <input
      type="range"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => onChange(Number(event.target.value))}
      style={{ width: '100%', accentColor: '#208AEF' }} // accentColor: 막대 색
    />
  );
}
