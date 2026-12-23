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
import { toPlace, type KakaoDocument } from '@/utils/kakao';

// 서버가 돌려주는 한 줄의 모양 (점수가 높은 순서로 와요)
type Ranked = { id: string; rating: number; count: number; score: number };
// 우리 후보에는 없었지만 구글에서 인기 있어서 서버가 카카오에서 새로 찾아 준 가게. doc = 카카오 가게 정보
type Extra = Ranked & { doc: KakaoDocument };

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

// 숫자가 제대로 들어 있는 줄인지 확인 (서버 답이 이상해도 화면이 깨지지 않게)
const isRanked = (r: Ranked) => typeof r.rating === 'number' && typeof r.count === 'number';

// places에 구글 평점을 붙여서 돌려줘요.
// 순서: 평점이 있는 곳(점수 높은 순) → 나머지는 카카오 순서 그대로.
// 왜 새 가게도 넣나요? 카카오 15곳과 구글 20곳이 거의 안 겹쳐서, 겹치는 곳만 쓰면 평점이 하나도 안 붙을 때가 많아요.
export async function withGoogleRank(
  query: string,
  places: Place[],
  tasteId: TasteId, // 새로 더하는 가게를 어느 취향으로 볼지
): Promise<Place[]> {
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
    const answer = data as { ranked?: Ranked[]; extra?: Extra[] } | null;
    const ranked = (answer?.ranked ?? []).filter(isRanked);
    // extra가 없으면(서버가 예전 버전이면) 빈 목록 → 예전처럼 겹치는 가게에만 평점이 붙어요
    const known = new Set(places.map((p) => p.id));
    const extra = (answer?.extra ?? []).filter((r) => isRanked(r) && r.doc && !known.has(r.id));

    // 두 목록을 합쳐 점수 높은 순으로. 점수가 같으면 리뷰가 많은 곳이 먼저예요.
    const order = [...ranked, ...extra].sort((a, b) => b.score - a.score || b.count - a.count);
    if (order.length === 0) return places; // 키가 없거나, 횟수 초과거나, 구글이 실패했을 때

    // Map: "카카오 장소 id → 가게 정보" 모음 (원래 후보 + 새로 찾은 가게)
    const byId = new Map(places.map((p) => [p.id, p]));
    for (const r of extra) byId.set(r.id, toPlace(r.doc, tasteId));

    const rated = order.flatMap((r, i) => {
      const place = byId.get(r.id);
      return place ? [{ ...place, google: { rating: r.rating, count: r.count, top: i === 0 } }] : [];
    });
    const ratedIds = new Set(rated.map((p) => p.id));
    return [...rated, ...places.filter((p) => !ratedIds.has(p.id))];
  } catch (error) {
    // 평점은 "있으면 좋은 것"이라, 실패해도 조용히 카카오 결과만 보여 줘요.
    console.warn('구글 평점 불러오기 실패:', error);
    return places;
  }
}
