// 카카오맵에서 길찾기를 열어요. 앱이 있으면 앱으로, 없으면(열기 실패) 웹으로 열어요.
import { Linking, Platform } from 'react-native';

import {
  kakaoRouteAppUrl,
  kakaoRouteWebUrl,
  type RouteMode,
  type RoutePoint,
} from '@/utils/map-links';

export async function openKakaoRoute(points: RoutePoint[], mode: RouteMode): Promise<void> {
  if (points.length < 2) return; // 출발과 도착이 있어야 해요
  // 웹에서는 앱 주소(kakaomap://)를 열 수 없어서 바로 웹 지도로 열어요.
  if (Platform.OS === 'web') {
    await Linking.openURL(kakaoRouteWebUrl(points, mode));
    return;
  }
  try {
    await Linking.openURL(kakaoRouteAppUrl(points, mode));
  } catch {
    // 카카오맵 앱이 없으면 openURL이 실패해요 → 웹 지도로
    await Linking.openURL(kakaoRouteWebUrl(points, mode));
  }
}
