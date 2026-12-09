// 열어도 안전한 주소인지 확인해요. (보안)
// 다른 사람이 저장한 주소에 "javascript:" 같은 위험한 주소가 들어 있으면 웹에서 해킹 코드가 실행될 수 있어요.
// 그래서 https:// 또는 http:// 로 시작하는 주소만 열어요.
import { Linking } from 'react-native';

export function isSafeWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export function openSafeUrl(url: string): void {
  if (isSafeWebUrl(url)) Linking.openURL(url);
}
