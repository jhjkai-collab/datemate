// 카카오로 찾은 장소들에 "구글 평점"을 붙이고, 1순위를 맨 앞으로 올려 주는 함수예요.
//
// 🔒 구글 키는 앱에 없어요. 서버 함수(supabase/functions/google-rank)가 키를 들고 대신 물어봐요.
//    (카카오 검색과 같은 방식이에요. 앱 파일을 뜯어봐도 키가 안 나와요)
//
// 💸 구글은 많이 부르면 돈이 나와서, 서버가 횟수를 세요 (한 달 900번, 한 사람 하루 20번).
//    그래서 추천 목록은 평소엔 카카오 결과만 보여 주고,
//    "⭐ 구글 평점순으로 보기" 버튼을 누를 때만 구글에 물어봐요. (자동으로 부르면 화면 열 때마다 1번씩 써요)
//    횟수를 넘거나 구글이 실패하면? 카카오 순서 그대로 보여 줘요. 앱은 절대 멈추지 않아요.
import { SEARCH_RULES } from '@/constants/place-keywords';
import { supabase } from '@/lib/supabase';
import type { Place } from '@/types/place';
import type { TasteId } from '@/types/session';

// 서버가 돌려주는 한 줄의 모양 (점수가 높은 순서로 와요)
type Ranked = { id: string; rating: number; count: number; score: number };

// 구글에 물어볼 검색어 만들기.
// 구글은 검색 한 번에 20곳만 알려 줘서, 후보들과 가장 잘 겹치는 검색어를 골라야 해요.
//  - 고른 게 하나면 그 검색어 그대로:        "강남역 카페"
//  - 밥 종류만 여러 개면 묶어서:            "강남역 맛집"
//  - 그 밖에는 첫 번째 것으로:               "강남역 한식"
export function googleQuery(area: string, tastes: TasteId[]): string {
  const rules = tastes.filter((t) => t in SEARCH_RULES).map((t) => SEARCH_RULES[t]);
  if (rules.length === 0) return `${area} 맛집`;
  if (rules.length === 1) return `${area} ${rules[0].keywords[0]}`;
  if (rules.every((r) => r.category === 'FD6')) return `${area} 맛집`;
  return `${area} ${rules[0].keywords[0]}`;
}

// ── 같은 검색은 구글을 다시 부르지 않게 기억해 두기 ──
// Map: "이름표 → 값" 모음. 이름표 = 검색어 + 후보 가게 id들 (후보가 같아야 같은 검색이에요)
// 값은 Promise(나중에 올 결과)라서, 결과가 오기 전에 버튼을 두 번 눌러도 구글은 한 번만 불러요.
// ⚠️ 구글 약관상 평점은 기기에 "저장"하면 안 돼요. 그래서 메모리에만 두고, 앱을 끄면 사라져요.
const rankCache = new Map<string, Promise<Place[] | null>>();

// places를 구글 평점 높은 순으로 줄 세워서 돌려줘요. 실패하면 null (카카오 순서 그대로 쓰면 돼요).
// 같은 검색을 또 누르면 저장해 둔 결과를 바로 돌려줘서 구글 횟수가 줄지 않아요.
export function googleRank(query: string, places: Place[]): Promise<Place[] | null> {
  const key = `${query}|${places.map((p) => p.id).join(',')}`;
  let promise = rankCache.get(key);
  if (!promise) {
    promise = fetchGoogleRank(query, places);
    // 실패(null)는 기억하지 않아요. 그래야 나중에 다시 눌러 볼 수 있어요.
    promise.then((result) => result === null && rankCache.delete(key));
    rankCache.set(key, promise);
  }
  return promise;
}

// 실제로 서버(google-rank)에 물어보는 부분. 버튼을 눌렀을 때만 불려요.
async function fetchGoogleRank(query: string, places: Place[]): Promise<Place[] | null> {
  // 서버에 보낼 후보: 좌표가 있는 곳만, 최대 15곳 (서버도 15곳까지만 받아요)
  const candidates = places
    .filter((p) => p.coords !== null)
    .slice(0, 15)
    .map((p) => ({ id: p.id, name: p.name, x: p.coords!.x, y: p.coords!.y }));
  if (candidates.length < 2) return null; // 1곳이면 줄 세울 게 없어요

  try {
    const { data, error } = await supabase.functions.invoke('google-rank', {
      body: { query, candidates },
    });
    if (error) throw error;
    const ranked = ((data as { ranked?: Ranked[] })?.ranked ?? [])
      .filter((r) => typeof r.rating === 'number' && typeof r.count === 'number')
      .sort((a, b) => b.score - a.score); // 점수 높은 순 (서버도 이 순서지만 한 번 더 확실하게)
    if (ranked.length === 0) return null; // 키가 없거나, 횟수 초과거나, 짝지은 가게가 없을 때

    const topId = ranked[0].id;
    // Map: "카카오 장소 id → 순위(0부터)와 평점"
    const byId = new Map(ranked.map((r, rank) => [r.id, { ...r, rank }]));
    const rated = places.map((p) => {
      const r = byId.get(p.id);
      return r ? { ...p, google: { rating: r.rating, count: r.count, top: p.id === topId } } : p;
    });
    // 줄 세우기: 평점 있는 곳은 점수 순서로 앞에, 평점 없는 곳은 카카오 순서 그대로 뒤에.
    const withRating = rated
      .filter((p) => byId.has(p.id))
      .sort((a, b) => byId.get(a.id)!.rank - byId.get(b.id)!.rank);
    const withoutRating = rated.filter((p) => !byId.has(p.id));
    return [...withRating, ...withoutRating];
  } catch (error) {
    // 평점은 "있으면 좋은 것"이라, 실패해도 앱은 멈추지 않고 카카오 결과를 그대로 보여 줘요.
    console.warn('구글 평점 불러오기 실패:', error);
    return null;
  }
}
