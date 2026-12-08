// 숫자나 날짜를 사람이 읽기 쉬운 글자로 바꿔 주는 함수 모음이에요.
// 여러 화면에서 똑같이 쓰려고 따로 빼 두었어요. (기록 화면 등에서도 다시 쓸 거예요)
import { BUDGET_MAX } from '@/constants/session-options';

// 예산 숫자 → 글자. (35000 → "35,000원", 0 → "0원", 100000 → "10만원 이상")
export function formatBudget(won: number): string {
  if (won >= BUDGET_MAX) return '10만원 이상';
  // 정규식(/.../): 글자 패턴 찾기. 여기서는 뒤에서부터 세 자리마다 쉼표를 넣어요.
  return `${String(won).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}원`;
}

// Date → "12월 8일 (월) 19:00" 같은 글자.
export function formatMeetAt(date: Date): string {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  // padStart(2, '0'): 한 자리 숫자 앞에 0을 붙여요. (5 → "05")
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${days[date.getDay()]}) ${hh}:${mm}`;
}
