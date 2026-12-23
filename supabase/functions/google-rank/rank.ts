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

// 카카오 가게 하나와 구글 가게 하나를 "같은 가게"로 묶은 짝
export type Pair = { c: Candidate; p: GPlace };

// 순위에 넣어도 되는 구글 가게인지: 평점이 있고, 리뷰가 충분하고, 영업 중인 곳만
function usable(p: GPlace): boolean {
  if (p.rating == null || (p.count ?? 0) < MIN_REVIEWS) return false;
  return !p.status || p.status === 'OPERATIONAL'; // 폐업·임시휴업 제외
}

// 카카오 후보마다 구글 가게를 찾아 짝지어요. 짝이 없는 후보는 빠져요.
export function pairUp(cands: Candidate[], places: GPlace[]): Pair[] {
  const pairs: Pair[] = [];
  for (const c of cands) {
    const p = match(c, places);
    if (p && usable(p)) pairs.push({ c, p });
  }
  return pairs;
}

// 구글이 알려 줬지만 카카오 후보 목록에는 없던 가게 중, 카카오에서 다시 찾아볼 곳을 골라요.
// 평점과 리뷰 수로 좋은 곳부터 최대 max곳. 동네(area)를 벗어난 곳은 빼요.
export function toLookUp(
  places: GPlace[],
  pairs: Pair[],
  area: { lat: number; lng: number; radius: number },
  max: number,
): GPlace[] {
  const used = new Set(pairs.map((m) => m.p.id));
  const rest = places.filter(
    (p) =>
      !used.has(p.id) && usable(p) && meters(area.lat, area.lng, p.lat, p.lng) <= area.radius,
  );
  const avg = average(rest);
  return rest.sort((a, b) => scoreOf(b, avg) - scoreOf(a, avg)).slice(0, max);
}

// 기준 평균: 이번 가게들의 평균(3곳 미만이면 4.0)
function average(places: GPlace[]): number {
  if (places.length < 3) return 4.0;
  return places.reduce((s, p) => s + (p.rating ?? 0), 0) / places.length;
}

// 점수 = 리뷰 수를 반영한 평점(베이즈 평균).
// 평점 5.0에 리뷰 3개인 곳이 4.6에 리뷰 800개인 곳을 이기지 않게 하려는 거예요.
function scoreOf(p: GPlace, avg: number): number {
  const v = p.count ?? 0;
  const w = v / (v + PRIOR_WEIGHT);
  return w * (p.rating ?? 0) + (1 - w) * avg;
}

// 짝지은 가게들을 점수 높은 순으로 줄 세워요. (같은 카카오 가게가 두 번 들어오면 한 번만)
export function rank(pairs: Pair[]): Ranked[] {
  const seen = new Set<string>();
  const pool = pairs.filter(({ c }) => !seen.has(c.id) && seen.add(c.id));
  const avg = average(pool.map((m) => m.p));
  return pool
    .map(({ c, p }) => ({
      id: c.id,
      rating: p.rating ?? 0,
      count: p.count ?? 0,
      score: Math.round(scoreOf(p, avg) * 1000) / 1000,
      mapsUri: p.mapsUri,
    }))
    .sort((a, b) => b.score - a.score || b.count - a.count);
}

// 구글 검색 위치: 후보들 가운데 지점과, 후보를 다 덮는 반경(+500m, 최대 50km)
export function circle(cands: Candidate[]): { lat: number; lng: number; radius: number } {
  const lat = cands.reduce((s, c) => s + c.y, 0) / cands.length;
  const lng = cands.reduce((s, c) => s + c.x, 0) / cands.length;
  const far = Math.max(...cands.map((c) => meters(lat, lng, c.y, c.x)));
  return { lat, lng, radius: Math.min(50000, Math.round(far + 500)) };
}
