// 🎨 지금 고른 테마의 색을 돌려주는 훅이에요. 화면에서 `const theme = useTheme()` 로 써요.
// 예: theme.accent (주인공 색), theme.background (바탕색)
//
// 고른 테마는 폰에 저장돼서 앱을 껐다 켜도 그대로예요. (마이 탭에서 setThemeId 로 바꿔요)
// 여러 화면이 같은 테마를 봐야 해서, 컴포넌트 바깥의 "공용 상자"에 담고 바뀌면 모두에게 알려요.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { DEFAULT_THEME_ID, THEMES, type AppTheme, type ThemeId } from '@/constants/themes';

const THEME_KEY = 'datemate:theme';
let current: AppTheme = THEMES.find((t) => t.id === DEFAULT_THEME_ID)!;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// 앱이 켜질 때 저장된 테마를 한 번 불러와요.
AsyncStorage.getItem(THEME_KEY)
  .then((id) => {
    const saved = THEMES.find((t) => t.id === id);
    if (saved) {
      current = saved;
      listeners.forEach((listener) => listener());
    }
  })
  .catch(() => {});

// 테마 바꾸기 (마이 탭)
export async function setThemeId(id: ThemeId): Promise<void> {
  const next = THEMES.find((t) => t.id === id);
  if (!next) return;
  current = next;
  listeners.forEach((listener) => listener());
  await AsyncStorage.setItem(THEME_KEY, id);
}

// 지금 테마 전체 정보 (이름, 어두운지 등)
export function useAppTheme(): AppTheme {
  return useSyncExternalStore(subscribe, () => current);
}

// 지금 테마의 색들
export function useTheme() {
  return useAppTheme().colors;
}
