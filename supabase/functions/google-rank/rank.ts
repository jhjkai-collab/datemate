// 카카오 후보와 구글 결과를 짝짓고, 점수를 매겨 1순위를 고르는 "계산만 하는" 부분이에요.
// 네트워크나 DB를 안 쓰기 때문에 따로 떼어 두면 테스트하기 쉬워요.

export type Candidate = { id: string; name: string; x: number; y: number }; // 카카오: x=경도, y=위도
export type GPlace = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating?: number;
  count?: number;
  status?: string;
  mapsUri?: string;
};
export type Ranked = {
  id: string; // 카카오 장소 id (앱이 이미 쓰는 id)
  rating: number;
  count: number;
  score: number;
  mapsUri?: string;
};

// 두 좌표 사이 거리(미터)
export function meters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// 이름 비교용으로 다듬기: 공백·기호 빼고 소문자로
export function norm(s: string): string {
  return s.toLowerCase().replace(/[\s()\[\]{}.,·&'"!?\-_/]/g, '');
}

// 두 글자씩 잘라 겹치는 정도(0~1). 한글 가게 이름에 잘 맞아요.
export function similar(a: string, b: string): number {
  const A = norm(a);
  const B = norm(b);
  if (!A || !B) return 0;
  if (A === B) return 1;
  if (A.includes(B) || B.includes(A)) return 0.9;
  const grams = (s: string) => {
    const out: string[] = [];
    for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
    return out;
  };
  const ga = grams(A);
  const gb = grams(B);
  if (!ga.length || !gb.length) return 0;
  const pool = [...gb];
  let hit = 0;
  for (const g of ga) {
    const k = pool.indexOf(g);
    if (k >= 0) {
      hit++;
      pool.splice(k, 1);
    }
  }
  return (2 * hit) / (ga.length + gb.length);
}

// 카카오 후보 하나에 맞는 구글 장소 찾기.
// 가까우면서(80m 안) 이름이 비슷한 곳만 같은 가게로 봐요. 이름만 같은 다른 지점은 거리로 걸러져요.
export function match(c: Candidate, places: GPlace[]): GPlace | undefined {
  let best: GPlace | undefined;
  let bestScore = 0;
  for (const p of places) {
    const d = meters(c.y, c.x, p.lat, p.lng);
    const s = similar(c.name, p.name);
    const ok = (d <= 80 && s >= 0.5) || (d <= 25 && s >= 0.3);
    if (!ok) continue;
    const score = s - d / 1000; // 이름이 더 비슷하고 더 가까운 쪽
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export const MIN_REVIEWS = 5; // 리뷰가 이보다 적으면 1순위 후보에서 빼요
const PRIOR_WEIGHT = 20; // "리뷰 20개만큼은 평균 쪽으로 당겨서" 본다는 뜻

// 점수 = 리뷰 수를 반영한 평점(베이즈 평균).
// 평점 5.0에 리뷰 3개인 곳이 4.6에 리뷰 800개인 곳을 이기지 않게 하려는 거예요.
export function rank(cands: Candidate[], places: GPlace[]): Ranked[] {
  const matched: { c: Candidate; p: GPlace }[] = [];
  for (const c of cands) {
    const p = match(c, places);
    if (!p || p.rating == null || p.count == null) continue;
    if (p.status && p.status !== 'OPERATIONAL') continue; // 폐업·임시휴업 제외
    matched.push({ c, p });
  }
  const pool = matched.filter((m) => (m.p.count ?? 0) >= MIN_REVIEWS);
  if (!pool.length) return [];
  // 기준 평균: 이번 후보들의 평균(3곳 미만이면 4.0)
  const avg =
    pool.length >= 3 ? pool.reduce((s, m) => s + (m.p.rating ?? 0), 0) / pool.length : 4.0;
  return pool
    .map(({ c, p }) => {
      const v = p.count ?? 0;
      const R = p.rating ?? 0;
      const score = (v / (v + PRIOR_WEIGHT)) * R + (PRIOR_WEIGHT / (v + PRIOR_WEIGHT)) * avg;
      return { id: c.id, rating: R, count: v, score: Math.round(score * 1000) / 1000, mapsUri: p.mapsUri };
    })
    .sort((a, b) => b.score - a.score || b.count - a.count);
}

// 구글 검색 위치: 후보들 가운데 지점과, 후보를 다 덮는 반경(+500m, 최대 50km)
export function circle(cands: Candidate[]): { lat: number; lng: number; radius: number } {
  const lat = cands.reduce((s, c) => s + c.y, 0) / cands.length;
  const lng = cands.reduce((s, c) => s + c.x, 0) / cands.length;
  const far = Math.max(...cands.map((c) => meters(lat, lng, c.y, c.x)));
  return { lat, lng, radius: Math.min(50000, Math.round(far + 500)) };
}
