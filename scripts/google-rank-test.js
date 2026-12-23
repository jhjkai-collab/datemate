// 구글 1순위 서버 함수(google-rank)가 살아 있는지 확인하는 스크립트예요.
// 실행: node scripts/google-rank-test.js
// 익명으로 로그인 → 카카오 검색 → 그 결과로 google-rank 호출 → 결과의 "source"를 보여 줘요.
//   source: 'google' = 평점이 붙음 / 'off' = 구글 키가 아직 없음 / 'limit' = 횟수 초과 / 'error' = 구글 쪽 오류
// ⚠️ 키가 등록돼 있으면 구글을 1번 불러요 (한 달 900번 중 1번).
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..');
const { createClient } = require(path.join(APP, 'node_modules/@supabase/supabase-js'));
// .env 파일에서 "이름=값" 줄만 읽어요 (키 값은 화면에 찍지 않아요)
const env = Object.fromEntries(
  fs
    .readFileSync(path.join(APP, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);

(async () => {
  const supabase = createClient(
    env.EXPO_PUBLIC_SUPABASE_URL,
    env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false } },
  );
  const { error: signError } = await supabase.auth.signInAnonymously();
  if (signError) throw signError;

  const query = process.argv[2] || '강남역 카페';
  const { data: kakao, error: kakaoError } = await supabase.functions.invoke('kakao-search', {
    body: { query, category: 'CE7' },
  });
  if (kakaoError) throw kakaoError;
  const candidates = kakao.documents.map((d) => ({ id: d.id, name: d.place_name, x: Number(d.x), y: Number(d.y) }));
  console.log(`카카오 후보 ${candidates.length}곳`);

  const { data, error } = await supabase.functions.invoke('google-rank', { body: { query, candidates } });
  if (error) throw error;
  console.log('source:', data.source, data.reason ?? '', data.status ?? '');
  // extra = 후보에 없었는데 구글에서 인기 있어서 새로 더해진 가게
  const extra = data.extra ?? [];
  console.log(`평점 붙은 곳: 원래 후보 ${data.ranked.length}곳 + 새로 찾은 곳 ${extra.length}곳`);
  for (const r of [...data.ranked, ...extra].sort((a, b) => b.score - a.score).slice(0, 5)) {
    const name = r.doc?.place_name ?? candidates.find((c) => c.id === r.id)?.name;
    console.log(`  ${name}  ★${r.rating} (리뷰 ${r.count})  점수 ${r.score}`);
  }
})().catch((e) => {
  console.error('실패:', e.message ?? e);
  process.exit(1);
});
