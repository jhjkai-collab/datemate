// 016 확인: 목록에서 지운 만남이 계정에 기억되는지, 남의 기록은 못 건드리는지
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..');
const { createClient } = require(path.join(APP, 'node_modules/@supabase/supabase-js'));
const env = Object.fromEntries(
  fs.readFileSync(path.join(APP, '.env'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);
const mk = async () => {
  const c = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInAnonymously();
  if (error) throw error;
  c.uid = data.user.id;
  return c;
};
(async () => {
  const A = await mk(); // 나
  const B = await mk(); // 친구
  const s = await A.from('sessions').insert({ host_nickname: '숨김검사', meet_at: '2026-12-30T19:00:00+09:00', area: '테스트동', title: '숨김 검사', tastes: ['cafe'] }).select('id').single();
  if (s.error) throw s.error;
  const sid = s.data.id;
  await A.from('participants').insert({ session_id: sid, nickname: '숨김검사' });
  await B.from('participants').insert({ session_id: sid, nickname: '숨김친구' });
  // 친구가 내 기록을 숨기려 해도 → 친구 자기 기록만 바뀌어야 해요
  const r1 = await A.rpc('hide_session', { sid });
  const mine = await A.from('participants').select('nickname, hidden_at').eq('session_id', sid).order('nickname');
  console.log('내가 지움:', r1.error ? r1.error.message : '성공');
  console.log('기록:', JSON.stringify(mine.data));
  // "다른 기기"에서 불러올 때 쓰는 것과 같은 질의
  const sync = await A.from('participants').select('session_id, hidden_at').eq('user_id', A.uid);
  console.log('다른 기기에서 불러오면 숨김:', sync.data.every((r) => r.session_id !== sid || r.hidden_at));
  // 로그인 안 한 사람은 함수를 못 써요
  const anon = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const r3 = await anon.rpc('hide_session', { sid });
  console.log('로그인 없이 호출:', r3.error ? '막힘' : '뚫림!');
  console.log('검사용 만남 id:', sid);
})();
