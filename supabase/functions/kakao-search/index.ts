// 카카오 장소 검색을 "대신" 해 주는 서버 함수예요. (Supabase Edge Function, Deno라는 서버용 자바스크립트로 돌아가요)
//
// 왜 필요해요?
//  앱(특히 웹)에 카카오 키를 넣으면 누구나 그 키를 꺼내 쓸 수 있어요.
//  그래서 키는 이 서버 함수 안에만 두고(Supabase 비밀 금고 "secrets"), 앱은 "이 검색어로 찾아 줘"라고만 부탁해요.
//
// 지키는 것들 (보안)
//  1) 우리 앱에 로그인(익명 로그인 포함)한 사람만 쓸 수 있어요.
//  2) 한 사람이 1분에 너무 많이 검색하면 막아요. 하루 전체 검색 수도 제한해서 카카오 무료 사용량을 지켜요.
//  3) 검색어 길이·종류를 검사해서 이상한 요청은 바로 거절해요.
import { createClient } from 'npm:@supabase/supabase-js@2';

const KAKAO_KEY = Deno.env.get('KAKAO_REST_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';

// 공개 키(publishable/anon) 꺼내기. 새 방식(JSON 묶음)과 예전 방식 둘 다 지원해요.
function publicKey(): string {
  const legacy = Deno.env.get('SUPABASE_ANON_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    return keys.default ?? Object.values(keys)[0] ?? '';
  } catch {
    return '';
  }
}

// 어느 웹 주소에서 부르는 걸 허락할지 (CORS). 배포 후 우리 사이트 주소를 ALLOWED_ORIGINS에 넣어요.
// 예: "https://datemate.pages.dev". 비어 있으면 개발 중이라 보고 모두 허락해요.
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

function corsHeaders(origin: string | null): Record<string, string> {
  const allow =
    ALLOWED_ORIGINS.length === 0 ? '*' : origin && ALLOWED_ORIGINS.includes(origin) ? origin : '';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function reply(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  });
}

const ALLOWED_CATEGORIES = ['FD6', 'CE7']; // 음식점, 카페

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  // 브라우저가 먼저 보내는 "물어보기" 요청(OPTIONS)에는 허락만 답해요.
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405, origin);
  if (!KAKAO_KEY) return reply({ error: 'server not configured' }, 500, origin);

  // 1) 로그인한 사람인지 확인: 요청에 붙어 온 로그인 표(토큰)로 Supabase에 물어봐요.
  const authHeader = req.headers.get('Authorization') ?? '';
  const supabase = createClient(SUPABASE_URL, publicKey(), {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser(
    authHeader.replace('Bearer ', ''),
  );
  if (userError || !userData.user) return reply({ error: 'login required' }, 401, origin);

  // 2) 입력 검사
  let body: { query?: unknown; category?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply({ error: 'bad json' }, 400, origin);
  }
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  const category = typeof body.category === 'string' ? body.category : undefined;
  if (query.length < 1 || query.length > 60) return reply({ error: 'bad query' }, 400, origin);
  if (category && !ALLOWED_CATEGORIES.includes(category)) {
    return reply({ error: 'bad category' }, 400, origin);
  }

  // 3) 횟수 제한: 데이터베이스 함수(kakao_quota_ok)가 세어 줘요. 넘으면 429(너무 많은 요청)
  const { data: ok, error: quotaError } = await supabase.rpc('kakao_quota_ok');
  if (quotaError) return reply({ error: 'quota check failed' }, 500, origin);
  if (!ok) return reply({ error: 'too many requests' }, 429, origin);

  // 4) 진짜 카카오 검색
  const params = new URLSearchParams({ query, size: '15', sort: 'accuracy' });
  if (category) params.set('category_group_code', category);
  const kakao = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${params}`, {
    headers: { Authorization: `KakaoAK ${KAKAO_KEY}` },
  });
  if (!kakao.ok) return reply({ error: `kakao ${kakao.status}` }, 502, origin);

  // 앱에 필요한 칸만 골라서 돌려줘요. (카카오 응답을 그대로 넘기지 않아요)
  const json = await kakao.json();
  const documents = (json.documents ?? []).map((d: Record<string, string>) => ({
    id: d.id,
    place_name: d.place_name,
    category_name: d.category_name,
    phone: d.phone,
    address_name: d.address_name,
    road_address_name: d.road_address_name,
    place_url: d.place_url,
    x: d.x,
    y: d.y,
  }));
  return reply({ documents }, 200, origin);
});
