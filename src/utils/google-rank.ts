// 카카오로 찾은 장소들에 "구글 평점"을 붙이고, 1순위를 맨 앞으로 올려 주는 함수예요.
//
// 🔒 구글 키는 앱에 없어요. 서버 함수(supabase/functions/google-rank)가 키를 들고 대신 물어봐요.
//    (카카오 검색과 같은 방식이에요. 앱 파일을 뜯어봐도 키가 안 나와요)
//
// 💸 구글은 많이 부르면 돈이 나와서, 서버가 횟수를 세요 (한 달 900번, 한 사람 하루 20번).
//    횟수를 넘거나 구글이 실패하면? 평점 없이 카카오 순서 그대로 보여 줘요. 앱은 절대 멈추지 않아요.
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

// places에 구글 평점을 붙여서 돌려줘요. 1순위 장소는 맨 앞으로 옮겨요. (나머지 순서는 그대로)
export async function withGoogleRank(query: string, places: Place[]): Promise<Place[]> {
  // 서버에 보낼 후보: 좌표가 있는 곳만, 최대 15곳 (서버도 15곳까지만 받아요)
  const candidates = places
    .filter((p) => p.coords !== null)
    .slice(0, 15)
    .map((p) => ({ id: p.id, name: p.name, x: p.coords!.x, y: p.coords!.y }));
  if (candidates.length < 2) return places; // 1곳이면 고를 게 없어요

  try {
    const { data, error } = await supabase.functions.invoke('google-rank', {
      body: { query, candidates },
    });
    if (error) throw error;
    const ranked = ((data as { ranked?: Ranked[] })?.ranked ?? []).filter(
      (r) => typeof r.rating === 'number' && typeof r.count === 'number',
    );
    if (ranked.length === 0) return places; // 키가 없거나, 횟수 초과거나, 짝지은 가게가 없을 때

    const topId = ranked[0].id;
    // Map: "카카오 장소 id → 구글 평점" 모음
    const byId = new Map(ranked.map((r) => [r.id, r]));
    const rated = places.map((p) => {
      const r = byId.get(p.id);
      return r ? { ...p, google: { rating: r.rating, count: r.count, top: p.id === topId } } : p;
    });
    // 1순위를 맨 앞으로: 나머지는 카카오 순서 그대로 둬요 (너무 많이 섞이면 헷갈려서요)
    const top = rated.find((p) => p.id === topId);
    return top ? [top, ...rated.filter((p) => p.id !== topId)] : rated;
  } catch (error) {
    // 평점은 "있으면 좋은 것"이라, 실패해도 조용히 카카오 결과만 보여 줘요.
    console.warn('구글 평점 불러오기 실패:', error);
    return places;
  }
}
