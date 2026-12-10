// 두 장소 사이의 이동 시간을 "대충" 계산해요. (정확한 길찾기는 유료 API라 나중에)
// 방법: 지도 위 직선거리 → 실제 길은 보통 1.3배 정도 돌아가니까 곱해 줘요 → 걷기/대중교통 속도로 나눠요.
import type { Coords } from '@/types/plan';

// 두 좌표 사이의 직선거리(km). 지구가 둥글어서 "하버사인 공식"이라는 걸 써요.
export function distanceKm(a: Coords, b: Coords): number {
  const R = 6371; // 지구 반지름 (km)
  const toRad = (deg: number) => (deg * Math.PI) / 180; // 각도 → 라디안
  const dLat = toRad(b.y - a.y);
  const dLng = toRad(b.x - a.x);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.y)) * Math.cos(toRad(b.y)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type TravelEstimate = { mode: 'walk' | 'transit'; minutes: number; km: number };

const ROAD_FACTOR = 1.3; // 직선보다 실제 길이 1.3배 길다고 봐요
const WALK_KMH = 4.5; // 걷는 속도
const TRANSIT_KMH = 20; // 지하철·버스 평균 속도 (기다리는 시간 빼고)
const TRANSIT_EXTRA_MIN = 10; // 정류장까지 걷고 기다리는 시간
const WALK_LIMIT_KM = 1.2; // 이보다 가까우면 걸어가요

export function estimateTravel(from: Coords, to: Coords): TravelEstimate {
  const km = distanceKm(from, to) * ROAD_FACTOR;
  // 5분 단위로 올림해요. (최소 5분)
  const round5 = (min: number) => Math.max(5, Math.ceil(min / 5) * 5);
  if (km <= WALK_LIMIT_KM) {
    return { mode: 'walk', minutes: round5((km / WALK_KMH) * 60), km };
  }
  return { mode: 'transit', minutes: round5((km / TRANSIT_KMH) * 60 + TRANSIT_EXTRA_MIN), km };
}

// 화면에 보여 줄 글자. 예: "🚶 걸어서 약 10분" / "🚇 대중교통 약 25분"
// "도보"보다 "걸어서"가 더 쉽게 읽혀요. "약"은 대충 계산한 시간이라는 뜻이라 꼭 붙여요.
export function formatTravel(t: TravelEstimate): string {
  return t.mode === 'walk' ? `🚶 걸어서 약 ${t.minutes}분` : `🚇 대중교통 약 ${t.minutes}분`;
}
