// 카카오로 찾은 후보들 중 "데이트메이트 1순위"를 구글 평점·리뷰 수로 골라 주는 서버 함수예요.
//
// 흐름
//  1) 로그인한 사람인지 확인 (kakao-search와 같은 방식)
//  2) 한 달 900번 · 1인 하루 20번 제한 확인 (DB 함수 google_quota_take)
//  3) 구글 Text Search를 "딱 한 번" 불러 이 동네 가게 20곳의 평점·리뷰 수를 받고
//  4) 카카오 후보와 짝지어 점수를 매긴 뒤 순서를 돌려줘요.
//  제한에 걸리거나 구글이 실패해도 앱은 멈추지 않아요: ranked가 빈 채로 와서, 앱은 카카오 순서 그대로 보여 줘요.
//
// 왜 후보마다 구글을 부르지 않나요?
//  후보 15곳을 하나씩 물으면 검색 한 번에 15번이 깎여서, 900번이 하루 이틀이면 끝나요.
//  동네 검색 한 번으로 받아 와 위치+이름으로 짝지으면 1번만 깎여요.
//
// 왜 결과를 하루 저장(캐시)하지 않나요?
//  구글 약관이 평점 같은 내용의 저장을 허락하지 않아요(가게 id와 30일 이내 좌표만 허용).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { circle, rank, type Candidate, type GPlace } from './rank.ts';

// trim()과 replace: 키를 붙여 넣을 때 따라 들어온 공백·줄바꿈·보이지 않는 글자를 지워요.
// (이런 글자가 섞이면 요청 머리글이 깨져서 구글에 닿지도 못해요)
const GOOGLE_KEY = (Deno.env.get('GOOGLE_PLACES_KEY') ?? '').replace(/[^\x21-\x7e]/g, '').trim();
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';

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
// 서버 전용 키: 횟수 함수는 이 키로만 부를 수 있게 막아 뒀어요. 앱에는 절대 들어가지 않아요.
function serverKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    return keys.default ?? Object.values(keys)[0] ?? '';
  } catch {
    return '';
  }
}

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

// 앱이 보낸 후보 검사: 이상한 값은 버려요.
function readCandidates(raw: unknown): Candidate[] {
  if (!Array.isArray(raw)) return [];
  const out: Candidate[] = [];
  for (const r of raw.slice(0, 15)) {
    const id = typeof r?.id === 'string' ? r.id : '';
    const name = typeof r?.name === 'string' ? r.name.trim() : '';
    const x = Number(r?.x);
    const y = Number(r?.y);
    if (!/^[0-9A-Za-z_-]{1,40}$/.test(id) || name.length < 1 || name.length > 60) continue;
    if (!(x > 124 && x < 132 && y > 33 && y < 39.5)) continue; // 한국 좌표 범위
    out.push({ id, name, x, y });
  }
  return out;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405, origin);

  // 1) 로그인 확인
  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(SUPABASE_URL, publicKey(), {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(
    authHeader.replace('Bearer ', ''),
  );
  if (userError || !userData.user) return reply({ error: 'login required' }, 401, origin);

  // 2) 입력 검사
  let body: { query?: unknown; candidates?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply({ error: 'bad json' }, 400, origin);
  }
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  if (query.length < 1 || query.length > 60) return reply({ error: 'bad query' }, 400, origin);
  const cands = readCandidates(body.candidates);
  if (cands.length < 2) return reply({ source: 'none', ranked: [] }, 200, origin); // 1곳이면 고를 게 없어요

  // 구글 키가 아직 없으면 조용히 카카오 순서로
  if (!GOOGLE_KEY) return reply({ source: 'off', ranked: [] }, 200, origin);

  // 3) 횟수 제한 (서버 키로만 부를 수 있는 함수)
  const admin = createClient(SUPABASE_URL, serverKey(), { auth: { persistSession: false } });
  const { data: quota, error: quotaError } = await admin.rpc('google_quota_take', {
    p_uid: userData.user.id,
  });
  if (quotaError) return reply({ source: 'error', ranked: [] }, 200, origin);
  if (quota !== 'ok') return reply({ source: 'limit', reason: quota, ranked: [] }, 200, origin);

  // 4) 구글 Text Search 한 번
  const c = circle(cands);
  let places: GPlace[] = [];
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_KEY,
        // 꼭 필요한 칸만: 칸을 늘리면 요금 등급이 바뀔 수 있어요.
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.location,places.rating,places.userRatingCount,places.businessStatus,places.googleMapsUri',
      },
      body: JSON.stringify({
        textQuery: query,
        languageCode: 'ko',
        regionCode: 'kr',
        pageSize: 20,
        locationBias: {
          circle: { center: { latitude: c.lat, longitude: c.lng }, radius: c.radius },
        },
      }),
    });
    if (!res.ok) {
      // 구글이 거절한 이유를 서버 기록(로그)에 남겨요. 키 값은 적지 않아요.
      const why = (await res.text()).slice(0, 300);
      console.error('google error', res.status, why);
      return reply({ source: 'error', status: res.status, ranked: [] }, 200, origin);
    }
    const json = await res.json();
    places = (json.places ?? []).map((p: Record<string, any>) => ({
      id: p.id,
      name: p.displayName?.text ?? '',
      lat: p.location?.latitude,
      lng: p.location?.longitude,
      rating: p.rating,
      count: p.userRatingCount,
      status: p.businessStatus,
      mapsUri: p.googleMapsUri,
    }));
  } catch (e) {
    // 요청 자체가 실패한 경우(예: 키에 보이지 않는 글자가 섞임). 이유만 기록하고, 키 값은 적지 않아요.
    console.error('google fetch failed', e instanceof Error ? e.message : String(e));
    return reply({ source: 'error', why: 'fetch', ranked: [] }, 200, origin);
  }

  // 5) 짝짓고 점수 매기기 → 앱에는 카카오 id 기준으로 돌려줘요
  const ranked = rank(cands, places.filter((p) => typeof p.lat === 'number'));
  return reply({ source: 'google', ranked }, 200, origin);
});
