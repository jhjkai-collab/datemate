// 장소를 카카오맵·네이버지도·구글지도에서 여는 주소를 만들어요.
// 이 주소를 열면 폰에 지도 앱이 있으면 앱이, 없으면 웹 페이지가 열려요. 거기서 진짜 리뷰를 볼 수 있어요.
import type { Place } from '@/types/place';

// 주소 앞부분만 잘라요. "서울 강남구 테헤란로 123" → "서울 강남구" (검색이 너무 좁아지지 않게)
function shortAddress(address: string): string {
  return address.split(' ').slice(0, 2).join(' ');
}

// encodeURIComponent: 한글·띄어쓰기를 주소에 넣을 수 있는 글자(%EA%B0...)로 바꿔 줘요.
export function kakaoMapUrl(place: Place): string {
  return place.kakaoUrl; // 카카오가 준 상세 페이지 주소를 그대로 써요
}

export function naverMapUrl(place: Place): string {
  const query = `${shortAddress(place.address)} ${place.name}`;
  return `https://map.naver.com/p/search/${encodeURIComponent(query)}`;
}

export function googleMapUrl(place: Place): string {
  // 구글이 공식으로 안내하는 지도 검색 주소 형식이에요.
  const query = `${place.name} ${place.address}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

// ── 카카오맵 길찾기 (확정한 장소들을 순서대로 잇기) ──
// 길찾기에 쓰는 지점 하나: 이름 + 좌표 (x = 경도, y = 위도)
export type RoutePoint = { name: string; x: number; y: number };
// foot = 도보, publictransit = 대중교통, car = 자동차
export type RouteMode = 'foot' | 'publictransit' | 'car';

// 카카오맵 앱을 여는 주소(URL 스킴). 카카오맵은 "위도,경도" 순서로 받아요.
// 출발(sp) → 경유1(vp) → 경유2(vp2) → 도착(ep). 경유지는 최대 2개까지라서 한 번에 4곳까지만 이을 수 있어요.
export function kakaoRouteAppUrl(points: RoutePoint[], mode: RouteMode): string {
  const at = (p: RoutePoint) => `${p.y},${p.x}`;
  const params = [`sp=${at(points[0])}`];
  const middle = points.slice(1, -1).slice(0, 2); // 가운데 지점들 (최대 2개)
  if (middle[0]) params.push(`vp=${at(middle[0])}`);
  if (middle[1]) params.push(`vp2=${at(middle[1])}`);
  params.push(`ep=${at(points[points.length - 1])}`, `by=${mode.toUpperCase()}`);
  return `kakaomap://route?${params.join('&')}`;
}

// 카카오맵 앱이 없을 때 여는 웹 주소. 형식: /link/by/{walk|traffic|car}/이름,위도,경도/이름,위도,경도
export function kakaoRouteWebUrl(points: RoutePoint[], mode: RouteMode): string {
  const by = mode === 'foot' ? 'walk' : mode === 'publictransit' ? 'traffic' : 'car';
  const parts = points.map((p) => `${encodeURIComponent(p.name)},${p.y},${p.x}`);
  return `https://map.kakao.com/link/by/${by}/${parts.join('/')}`;
}
