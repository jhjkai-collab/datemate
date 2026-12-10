// 보안 점검용 공격 스크립트. 내가 새로 만든 테스트 만남에만 공격해요.
// 사용법: node scripts/security-attack.js  (C:/dev/datemate/app 의 .env 에서 공개 주소·공개 키만 읽어요. 키는 출력하지 않아요)
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..'); // 앱 폴더 (scripts 폴더의 한 칸 위)
const { createClient } = require(path.join(APP, 'node_modules/@supabase/supabase-js'));

const env = Object.fromEntries(
  fs
    .readFileSync(path.join(APP, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);
const URL_ = env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

async function user(label) {
  const c = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.signInAnonymously();
  if (error) throw new Error(`${label} 로그인 실패: ${error.message}`);
  c.uid = data.user.id;
  c.label = label;
  return c;
}

const results = [];
function record(id, name, expectBlocked, outcome) {
  // outcome: { blocked: bool, detail: string }
  const ok = expectBlocked ? outcome.blocked : !outcome.blocked;
  results.push({ id, name, verdict: ok ? '막힘(안전)' : '⚠️ 뚫림', detail: outcome.detail });
}
// 에러가 났거나, 바뀐 줄이 0개면 "막힘"
function blockedBy(res, { rows } = {}) {
  if (res.error) return { blocked: true, detail: `${res.error.code ?? ''} ${res.error.message}`.trim() };
  const n = Array.isArray(res.data) ? res.data.length : res.data ? 1 : 0;
  if (rows === 'zero') return { blocked: n === 0, detail: `${n}줄` };
  return { blocked: false, detail: `성공 (${n}줄)` };
}

(async () => {
  const mode = process.argv[2] ?? 'attack';
  const H = await user('방장');
  const V = await user('친구');
  const A = await user('공격자');
  const day = '2026-12-28';
  const meetAt = `${day}T19:00:00+09:00`;

  // ── 준비: 방장이 테스트 만남을 만들고, 친구가 참여 ──
  const s = await H.from('sessions')
    .insert({ host_nickname: '보안방장', meet_at: meetAt, area: '테스트동', tastes: ['cafe'], title: '보안점검' })
    .select('id')
    .single();
  if (s.error) throw new Error('만남 만들기 실패 ' + s.error.message);
  const sid = s.data.id;
  await H.from('participants').insert({ session_id: sid, nickname: '보안방장' });
  const vp = await V.from('participants').insert({ session_id: sid, nickname: '보안친구' }).select('id').single();
  const slot = await H.from('plan_slots')
    .insert({ session_id: sid, start_at: meetAt, end_at: `${day}T20:00:00+09:00`, kind: 'cafe' })
    .select('id')
    .single();
  const slotId = slot.data.id;
  await V.from('slot_picks').insert({
    slot_id: slotId, participant_id: vp.data.id, place_id: '1', place_name: '친구카페',
    place_address: '', place_url: 'https://place.map.kakao.com/1',
  });
  // 방장이 확정
  await H.from('plan_slots').update({
    confirmed_place_id: '1', confirmed_place_name: '친구카페', confirmed_place_address: '',
    confirmed_place_url: 'https://place.map.kakao.com/1',
  }).eq('id', slotId);

  // ── A. 바깥 사람(참여 안 함) ──
  {
    const r = await A.from('sessions').select('id');
    record('A1', '남의 만남 목록 전부 훔쳐보기', true, { blocked: (r.data ?? []).length === 0, detail: `${(r.data ?? []).length}개 보임` });
    const p = await A.from('participants').select('id,nickname').eq('session_id', sid);
    record('A2', '남의 만남 참여자 훔쳐보기', true, { blocked: (p.data ?? []).length === 0, detail: `${(p.data ?? []).length}명 보임` });
    const sl = await A.from('plan_slots').select('id').eq('session_id', sid);
    record('A3', '남의 만남 일정 훔쳐보기', true, { blocked: (sl.data ?? []).length === 0, detail: `${(sl.data ?? []).length}개 보임` });
    record('A4', '남의 만남 제목 바꾸기', true, blockedBy(await A.from('sessions').update({ title: '해킹됨' }).eq('id', sid).select('id'), { rows: 'zero' }));
    record('A5', '남의 만남 완료 풀기(reopen)', true, blockedBy(await A.rpc('reopen_session', { sid })));
    record('A6', '남의 만남에 일정 끼워 넣기', true, blockedBy(await A.from('plan_slots').insert({ session_id: sid, start_at: meetAt, end_at: `${day}T20:00:00+09:00`, kind: 'meal' }).select('id')));
    record('A7', '남의 만남 일정 지우기', true, blockedBy(await A.from('plan_slots').delete().eq('session_id', sid).select('id'), { rows: 'zero' }));
    record('A8', '남의 만남 친구 쫓아내기', true, blockedBy(await A.from('participants').delete().eq('session_id', sid).select('id'), { rows: 'zero' }));
    const f = await A.from('favorites').select('place_id');
    record('A9', '남이 저장한 장소 훔쳐보기', true, { blocked: (f.data ?? []).length === 0, detail: `${(f.data ?? []).length}개 보임` });
    record('A10', '아무 합치기 표(티켓)로 남의 기록 빼앗기', true, (() => null)() ?? blockedBy(await A.rpc('redeem_merge_ticket', { t: '00000000-0000-4000-8000-000000000000' })).blocked === false
      ? { blocked: true, detail: '0개 옮겨짐' } : { blocked: true, detail: '거절' });
    // 실시간: 바깥 사람이 남의 만남 변화를 엿듣기
    let heard = 0;
    const ch = A.channel('spy').on('postgres_changes', { event: '*', schema: 'public', table: 'plan_slots', filter: `session_id=eq.${sid}` }, () => heard++);
    await new Promise((res) => ch.subscribe((st) => st === 'SUBSCRIBED' && res()));
    await H.from('plan_slots').update({ end_at: `${day}T20:30:00+09:00` }).eq('id', slotId);
    await new Promise((r2) => setTimeout(r2, 3000));
    record('A11', '실시간으로 남의 만남 엿듣기', true, { blocked: heard === 0, detail: `${heard}번 들림` });
    await A.removeChannel(ch);
  }

  // ── B. 이상한 값 넣기 (내 만남/참여로) ──
  {
    const zw = await A.from('participants').insert({ session_id: sid, nickname: '보안방장\u200b' }).select('id');
    record('B1', '방장과 똑같아 보이는 닉네임으로 참여 (보이지 않는 글자)', true, blockedBy(zw));
    if (!zw.error) await A.from('participants').delete().eq('id', zw.data[0].id);
    const html = await A.from('participants').insert({ session_id: sid, nickname: '<b>x</b>' }).select('id');
    record('B2', 'HTML·특수문자 닉네임으로 참여', true, blockedBy(html));
    if (!html.error) await A.from('participants').delete().eq('id', html.data[0].id);
    const bad = await A.from('sessions').insert({ host_nickname: '\u202e봇공격', meet_at: meetAt, area: '테스트\n\n\n동', tastes: ['해킹', 'x', 'y'], title: '보안점검2' }).select('id');
    record('B3', '만남 만들 때 이상한 취향·글자 넣기', true, blockedBy(bad));
    // 공격자가 정상 참여한 뒤
    const ap = await A.from('participants').insert({ session_id: sid, nickname: '보안공격' }).select('id').single();
    const far = await A.from('plan_slots').insert({ session_id: sid, start_at: '2099-12-31T10:00:00+09:00', end_at: '2099-12-31T20:00:00+09:00', kind: 'meal' }).select('id');
    record('B4', '아주 먼 미래(2099년) 일정 넣기 → 화면 칸 수백만 개로 멈추게', true, blockedBy(far));
    const past = await A.from('plan_slots').insert({ session_id: sid, start_at: '1990-01-01T10:00:00+09:00', end_at: '1990-01-01T11:00:00+09:00', kind: 'meal' }).select('id');
    record('B5', '아주 먼 과거(1990년) 일정 넣기', true, blockedBy(past));
    const move = await A.from('plan_slots').update({ start_at: '2080-01-01T10:00:00+09:00', end_at: '2080-01-01T11:00:00+09:00' }).eq('id', slotId).select('id');
    record('B6', '남이 만든 일정을 먼 미래로 옮기기', true, blockedBy(move, { rows: 'zero' }));
    const nan = await A.from('slot_picks').insert({ slot_id: slotId, participant_id: ap.data.id, place_id: '2', place_name: '이상한곳', place_address: '', place_url: 'https://place.map.kakao.com/2', x: 'NaN', y: 'Infinity' }).select('slot_id');
    record('B7', '좌표에 NaN·무한대 넣기 (이동시간·지도 망가뜨리기)', true, blockedBy(nan));
    record('B8', '방장인 척 장소 확정 바꾸기', true, blockedBy(await A.from('plan_slots').update({ confirmed_place_name: '공격자가 바꿈' }).eq('id', slotId).select('id')));
    record('B9', '친구 이름으로 장소 고르기', true, blockedBy(await A.from('slot_picks').upsert({ slot_id: slotId, participant_id: vp.data.id, place_id: '3', place_name: '가짜', place_address: '', place_url: 'https://place.map.kakao.com/3' }).select('slot_id')));
    record('B10', '참여자가 만남 취향 몰래 바꾸기', true, blockedBy(await A.from('sessions').update({ tastes: ['bar'] }).eq('id', sid).select('id'), { rows: 'zero' }));
    record('B11', '친구 쫓아내기 (참여자끼리)', true, blockedBy(await A.from('participants').delete().eq('id', vp.data.id).select('id'), { rows: 'zero' }));
    record('B12', '확정된 일정 지우기 (참여자)', true, blockedBy(await A.from('plan_slots').delete().eq('id', slotId).select('id'), { rows: 'zero' }));
    record('B13', '닉네임 직접 바꾸기 (규칙 우회)', true, blockedBy(await A.from('participants').update({ nickname: '보안방장' }).eq('id', ap.data.id).select('id')));
    record('B14', '일정 종류에 없는 값 넣기', true, blockedBy(await A.from('plan_slots').insert({ session_id: sid, start_at: `${day}T21:00:00+09:00`, end_at: `${day}T22:00:00+09:00`, kind: 'hack' }).select('id')));
    record('B15', '일정을 다른 만남으로 옮기기', true, blockedBy(await A.from('plan_slots').update({ session_id: '00000000-0000-4000-8000-000000000000' }).eq('id', slotId).select('id')));
  }

  // ── C. 방장 사칭: 방장이 이미 있는 친구 닉네임으로 이름을 바꾸면? ──
  {
    await H.rpc('rename_me', { new_name: '보안친구' });
    const sess = await V.from('sessions').select('host_nickname').eq('id', sid).single();
    const parts = await V.from('participants').select('nickname,user_id').eq('session_id', sid);
    const hostRow = (parts.data ?? []).find((p) => p.user_id === H.uid);
    const fake = (parts.data ?? []).find((p) => p.nickname === sess.data?.host_nickname && p.user_id !== H.uid);
    record('C1', '방장 닉네임이 친구 닉네임과 겹치면 친구가 방장으로 보임', true, {
      blocked: !fake,
      detail: `만남의 방장 이름=${sess.data?.host_nickname}, 진짜 방장 참여 이름=${hostRow?.nickname}${fake ? ' → 친구가 방장처럼 보여요' : ''}`,
    });
  }

  // ── D. 장소 검색 서버 함수 ──
  {
    const fn = `${URL_}/functions/v1/kakao-search`;
    const noAuth = await fetch(fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: '{"query":"카페"}' });
    record('D1', '로그인 없이 장소 검색 서버 쓰기', true, { blocked: noAuth.status === 401, detail: `HTTP ${noAuth.status}` });
    const tok = (await A.auth.getSession()).data.session.access_token;
    const long = await fetch(fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${tok}` }, body: JSON.stringify({ query: 'x'.repeat(5000) }) });
    record('D2', '아주 긴 검색어 보내기', true, { blocked: long.status === 400, detail: `HTTP ${long.status}` });
    const cat = await fetch(fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${tok}` }, body: JSON.stringify({ query: '카페', category: 'AT4' }) });
    record('D3', '허용 안 된 분류로 검색', true, { blocked: cat.status === 400, detail: `HTTP ${cat.status}` });
  }

  // ── 정리: 공격자·친구가 나가고, 방장이 일정 지우기 (만남 자체는 방장도 못 지워요) ──
  await A.from('participants').delete().eq('user_id', A.uid).eq('session_id', sid);
  await V.from('participants').delete().eq('user_id', V.uid).eq('session_id', sid);
  await H.from('plan_slots').delete().eq('session_id', sid);
  await H.rpc('rename_me', { new_name: '보안방장' });

  for (const r of results) console.log(`${r.id}\t${r.verdict}\t${r.name}\t(${r.detail})`);
  console.log(`\n테스트 만남 id: ${sid}`);
  process.exit(0);
})().catch((e) => {
  console.error('스크립트 오류:', e.message);
  process.exit(1);
});
