// "동작 줄이기" 설정을 켰는지 알려 주는 훅이에요.
// 아이폰: 설정 → 손쉬운 사용 → 동작 → 동작 줄이기 / 컴퓨터: 운영체제의 애니메이션 줄이기
// 켜 둔 사람에게는 화려한 움직임을 빼고 바로 보여 줘요. (어지럼증이 있는 사람을 위한 배려)
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true; // 화면이 사라진 뒤에 답이 오면 무시하려고요
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => alive && setReduced(value))
      .catch(() => {}); // 못 알아내면 그냥 "안 줄임"으로 둬요
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}
