// 날짜·시간 고르기 (웹용). 브라우저 기본 날짜 입력칸 <input type="datetime-local">을 써요.
// 다른 입력칸과 같은 모양(높이 52, 둥근 모서리, 얇은 테두리)으로 맞추고, 누르면 테두리가 주인공 색이 돼요.
import { useState } from 'react';

import { Radius } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-theme';

type Props = { value: Date; onChange: (date: Date) => void };

// Date → "2026-12-10T19:00" (브라우저 입력칸이 쓰는 모양, 내 시간대 기준)
function toInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function DateTimeField({ value, onChange }: Props) {
  const appTheme = useAppTheme(); // 지금 테마 (어두운 테마인지도 알려 줘요)
  const theme = appTheme.colors;
  const [focused, setFocused] = useState(false); // 지금 이 칸을 누르고 있는지
  return (
    <input
      type="datetime-local"
      aria-label="만나는 날짜와 시간"
      value={toInputValue(value)}
      min={toInputValue(new Date())} // 지금보다 이전은 못 고르게
      onChange={(event) => {
        // new Date("2026-12-10T19:00") 는 내 시간대 기준으로 읽혀요
        const next = new Date(event.target.value);
        if (!Number.isNaN(next.getTime())) onChange(next); // 빈 값·잘못된 값은 무시
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        boxSizing: 'border-box',
        width: '100%',
        height: 52,
        borderRadius: Radius.md,
        // 누르고 있을 때는 테두리를 주인공 색으로 → 지금 어디를 고치는지 잘 보여요
        border: `1.5px solid ${focused ? theme.accent : theme.border}`,
        outline: 'none',
        padding: '0 16px',
        fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        fontSize: 16,
        fontWeight: 600,
        color: theme.text,
        backgroundColor: theme.backgroundElement,
        // 밤 테마에서는 달력 아이콘과 펼쳐지는 달력도 어둡게 보여 줘요
        colorScheme: appTheme.dark ? 'dark' : 'light',
        accentColor: theme.accent,
        cursor: 'pointer',
      }}
    />
  );
}
