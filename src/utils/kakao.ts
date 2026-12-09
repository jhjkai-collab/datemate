// 카카오 로컬 API로 장소를 찾는 함수예요.
// 문서: https://developers.kakao.com/docs/ko/local/dev-guide (키워드로 장소 검색하기)
// ⚠️ 카카오 규칙상 검색 결과를 데이터베이스에 저장하면 안 돼요. 그래서 화면을 열 때마다 새로 검색해요.
import { SEARCH_RULES } from '@/constants/place-keywords';
import type { Place } from '@/types/place';
import type { TasteId } from '@/types/session';

const KAKAO_KEY = process.env.EXPO_PUBLIC_KAKAO_REST_KEY ?? '';
export const isKakaoConfigured = KAKAO_KEY.length > 0;

// 카카오가 돌려주는 장소 한 개의 모양 (필요한 칸만 적었어요)
type KakaoDocument = {
  id: string;
  place_name: string;
  category_name: string; // 예: "음식점 > 한식 > 육류,고기"
  phone: string;
  address_name: string;
  road_address_name: string;
  place_url: string;
  x: string; // 경도 (글자로 와요. 예: "127.0276")
  y: string; // 위도
};

// 검색 한 번: "강남역 카페" 같은 검색어로 최대 15개를 가져와요.
async function searchKeyword(query: string, category?: string): Promise<KakaoDocument[]> {
  // URLSearchParams: 주소 뒤에 붙는 ?query=...&size=... 부분을 안전하게 만들어 줘요. (한글도 알아서 바꿔 줘요)
  const params = new URLSearchParams({ query, size: '15', sort: 'accuracy' });
  if (category) params.set('category_group_code', category);

  // fetch: 인터넷으로 요청을 보내는 기본 함수. 카카오는 헤더에 "KakaoAK 키"를 넣어야 해요.
  const response = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${params}`, {
    headers: { Authorization: `KakaoAK ${KAKAO_KEY}` },
  });

  if (!response.ok) {
    // 실패하면 카카오가 보낸 오류 내용을 같이 담아서 던져요. (예: 401 = 키가 틀림)
    const body = await response.text();
    throw new Error(`카카오 오류 ${response.status}: ${body}`);
  }

  const json = (await response.json()) as { documents: KakaoDocument[] };
  return json.documents;
}

// 카카오 모양 → 앱 모양(Place)으로 바꿔요.
function toPlace(doc: KakaoDocument, tasteId: TasteId): Place {
  // "음식점 > 한식 > 육류,고기" → 마지막 칸 "육류,고기"만 써요.
  const parts = doc.category_name.split(' > ');
  return {
    id: doc.id,
    name: doc.place_name,
    category: parts[parts.length - 1] ?? '',
    address: doc.road_address_name || doc.address_name, // || : 앞이 빈 글자면 뒤를 써요
    phone: doc.phone,
    kakaoUrl: doc.place_url,
    tasteId,
    // Number(): 글자 → 숫자. 숫자가 아니면(NaN) 좌표 없음(null)으로 둬요.
    coords:
      Number.isFinite(Number(doc.x)) && Number.isFinite(Number(doc.y))
        ? { x: Number(doc.x), y: Number(doc.y) }
        : null,
  };
}

// 지역과 고른 것들로 장소 후보를 limit개(기본 10개) 만들어요.
// 고른 것이 여러 개면 한쪽만 몰리지 않게 "돌아가면서 하나씩" 뽑아요. (카페1, 한식1, 노래방1, 카페2, ...)
export async function searchPlaces(area: string, tastes: TasteId[], limit = 10): Promise<Place[]> {
  if (!isKakaoConfigured) {
    throw new Error('.env에 EXPO_PUBLIC_KAKAO_REST_KEY가 비어 있어요.');
  }

  // 1) 검색할 목록 만들기. 예: [{taste:'cafe', keyword:'카페'}, {taste:'game', keyword:'피시방'}, ...]
  // (filter: 예전에 저장된, 지금은 없는 취향 id가 섞여 있어도 앱이 멈추지 않게 걸러요)
  const searches = tastes
    .filter((taste) => taste in SEARCH_RULES)
    .flatMap((taste) =>
      SEARCH_RULES[taste].keywords.map((keyword) => ({
        taste,
        query: `${area} ${keyword}`,
        category: SEARCH_RULES[taste].category,
      })),
    );

  // 2) 모두 동시에 검색해요. allSettled: 몇 개가 실패해도 나머지 결과는 살려요.
  const results = await Promise.allSettled(searches.map((s) => searchKeyword(s.query, s.category)));

  // 전부 실패했으면 첫 번째 오류를 그대로 알려 줘요. (키가 틀렸거나 인터넷이 끊긴 경우)
  const failures = results.filter((r) => r.status === 'rejected');
  if (failures.length === results.length && failures[0]) {
    throw failures[0].reason;
  }

  // 검색마다 Place 목록으로 바꿔 둬요. 실패한 검색은 빈 목록.
  const lists: Place[][] = results.map((r, i) =>
    r.status === 'fulfilled' ? r.value.map((doc) => toPlace(doc, searches[i].taste)) : [],
  );

  // 3) 돌아가면서 하나씩 뽑기. 같은 장소가 두 번 나오면 건너뛰어요. (Set = 중복 없는 모음)
  const picked: Place[] = [];
  const seen = new Set<string>();
  for (let round = 0; picked.length < limit; round++) {
    let anyLeft = false; // 이번 바퀴에 뽑을 게 하나라도 있었는지
    for (const list of lists) {
      const place = list[round];
      if (!place) continue;
      anyLeft = true;
      if (seen.has(place.id)) continue;
      seen.add(place.id);
      picked.push(place);
      if (picked.length >= limit) break;
    }
    if (!anyLeft) break; // 더 뽑을 게 없으면 멈춰요 (결과가 10개보다 적을 수도 있어요)
  }
  return picked;
}

// 사용자가 직접 입력한 검색어로 찾아요. (예: "홍대 이자카야", "스타벅스")
// 검색어에 지역 이름이 없으면 앞에 붙여서 그 지역 근처로 찾아요.
// tasteId: 이 장소를 어느 종류로 볼지 (Place 설계도에 필요해서 넣어요)
export async function searchByQuery(
  area: string,
  query: string,
  tasteId: TasteId,
): Promise<Place[]> {
  if (!isKakaoConfigured) {
    throw new Error('.env에 EXPO_PUBLIC_KAKAO_REST_KEY가 비어 있어요.');
  }
  const text = query.trim();
  if (text.length === 0) return [];
  const fullQuery = text.includes(area) ? text : `${area} ${text}`;
  const docs = await searchKeyword(fullQuery);
  return docs.map((doc) => toPlace(doc, tasteId));
}
