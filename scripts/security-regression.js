// 015 추가 확인: 지역·제목·취향 따로 + 정상 사용은 그대로 되는지 (회귀 확인)
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..'); // 앱 폴더 (scripts 폴더의 한 칸 위)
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
const out = (id, name, expectOk, res) => {
  const ok = !res.error;
  console.log(`${id}\t${ok === expectOk ? '✓ 예상대로' : '✗ 이상함'}\t${name}\t(${res.error ? res.error.message : '성공'})`);
};
(async () => {
  const H = await mk();
  const base = { host_nickname: '정상방장', meet_at: '2026-12-29T18:00:00+09:00', tastes: ['korean'] };
  out('E1', '지역에 줄바꿈', false, await H.from('sessions').insert({ ...base, area: '테스트\n동' }).select('id'));
  out('E2', '제목에 보이지 않는 글자', false, await H.from('sessions').insert({ ...base, area: '테스트동', title: '안녕\u200b' }).select('id'));
  out('E3', '없는 취향 값', false, await H.from('sessions').insert({ ...base, area: '테스트동', tastes: ['해킹'] }).select('id'));
  // 정상 사용 (회귀 확인)
  const s = await H.from('sessions').insert({ ...base, area: '성수동', title: '정상 만남', end_date: '2026-12-31', tastes: ['korean', 'cafe', 'bar'] }).select('id').single();
  out('N1', '정상 만남 만들기 (2박 3일)', true, s);
  const sid = s.data.id;
  out('N2', '정상 참여', true, await H.from('participants').insert({ session_id: sid, nickname: '정상방장' }).select('id'));
  const slot = await H.from('plan_slots').insert({ session_id: sid, start_at: '2026-12-31T01:00:00+09:00', end_at: '2026-12-31T03:00:00+09:00', kind: 'bar' }).select('id').single();
  out('N3', '마지막 날 새벽 일정 넣기', true, slot);
  out('N4', '3일차 일정 길이 바꾸기', true, await H.from('plan_slots').update({ end_at: '2026-12-31T04:00:00+09:00' }).eq('id', slot.data.id).select('id'));
  out('N5', '만남 정보 고치기 (하루 뒤로 + 예전 취향 값 유지)', true, await H.from('sessions').update({ meet_at: '2026-12-30T18:00:00+09:00', end_date: '2027-01-01', area: '홍대', tastes: ['korean', 'pc_bang'] }).eq('id', sid).select('id'));
  out('N6', '일정도 하루 뒤로 옮기기', true, await H.from('plan_slots').update({ start_at: '2027-01-01T01:00:00+09:00', end_at: '2027-01-01T04:00:00+09:00' }).eq('id', slot.data.id).select('id'));
  out('N7', '장소 확정 (좌표 포함)', true, await H.from('plan_slots').update({ confirmed_place_id: '9', confirmed_place_name: '테스트술집', confirmed_place_address: '', confirmed_place_url: 'https://place.map.kakao.com/9', confirmed_x: 127.05, confirmed_y: 37.54 }).eq('id', slot.data.id).select('id'));
  out('N8', '닉네임 바꾸기', true, await H.rpc('rename_me', { new_name: '정상방장2' }));
  out('N9', '완료 표시', true, await H.from('sessions').update({ completed_at: new Date().toISOString() }).eq('id', sid).select('id'));
  // 정리
  await H.from('sessions').update({ completed_at: null }).eq('id', sid);
  await H.from('plan_slots').delete().eq('session_id', sid);
  console.log('테스트 만남 id:', sid);
  process.exit(0);
})().catch((e) => { console.error('오류', e.message); process.exit(1); });
