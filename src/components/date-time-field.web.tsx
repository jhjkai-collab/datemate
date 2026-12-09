// 날짜·시간 고르기 (웹용). 브라우저 기본 날짜 입력칸 <input type="datetime-local">을 써요.
import { useTheme } from '@/hooks/use-theme';

type Props = { value: Date; onChange: (date: Date) => void };

// Date → "2026-12-10T19:00" (브라우저 입력칸이 쓰는 모양, 내 시간대 기준)
function toInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function DateTimeField({ value, onChange }: Props) {
  const theme = useTheme();
  return (
    <input
      type="datetime-local"
      value={toInputValue(value)}
      min={toInputValue(new Date())} // 지금보다 이전은 못 고르게
      onChange={(event) => {
        // new Date("2026-12-10T19:00") 는 내 시간대 기준으로 읽혀요
        const next = new Date(event.target.value);
        if (!Number.isNaN(next.getTime())) onChange(next); // 빈 값·잘못된 값은 무시
      }}
      style={{
        height: 48,
        borderRadius: 12,
        border: 'none',
        padding: '0 16px',
        fontSize: 17,
        color: theme.text,
        backgroundColor: theme.backgroundElement,
      }}
    />
  );
}
