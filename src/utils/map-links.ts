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
