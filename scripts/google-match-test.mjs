// 구글 가게와 카카오 후보를 짝짓는 계산(rank.ts)이 맞는지 확인하는 스크립트예요.
// 실행: node scripts/google-match-test.mjs   (인터넷도 키도 필요 없어요. Node 22.18 이상)
import assert from 'node:assert/strict';
import { circle, pairUp, rank, toLookUp } from '../supabase/functions/google-rank/rank.ts';

// 강남역 근처의 가짜 가게들. dx = 가운데에서 동쪽으로 옮긴 정도 (0.001 ≒ 90m)
const kakao = (id, name, dx) => ({ id, name, x: 127.0276 + dx, y: 37.4979 });
const google = (id, name, dx, rating, count, status = 'OPERATIONAL') => ({
  id, name, lng: 127.0276 + dx, lat: 37.4979, rating, count, status,
});

const cands = [kakao('k1', '가나다카페', 0), kakao('k2', '라마바커피', 0.002)];
const area = circle(cands);
const places = [
  google('g1', '가나다 카페', 0, 4.2, 100), // k1과 같은 가게
  google('g2', '인기많은집', 0.003, 4.8, 900), // 후보에 없던 인기 가게
  google('g3', '리뷰적은집', 0.003, 5.0, 2), // 리뷰가 너무 적음
  google('g4', '문닫은집', 0.003, 4.9, 500, 'CLOSED_PERMANENTLY'), // 폐업
  google('g5', '먼동네집', 0.05, 4.9, 500), // 약 4km 밖
  google('g6', '보통집', 0.001, 4.0, 300), // 후보에 없던 보통 가게
];

// 1) 이름과 위치가 맞는 곳만 짝이 돼요
const pairs = pairUp(cands, places);
assert.deepEqual(pairs.map((m) => [m.c.id, m.p.id]), [['k1', 'g1']]);

// 2) 다시 찾아볼 곳: 이미 짝지은 곳·리뷰 적은 곳·폐업·먼 곳은 빠지고, 좋은 곳부터 나와요
assert.deepEqual(toLookUp(places, pairs, area, 8).map((p) => p.id), ['g2', 'g6']);
assert.deepEqual(toLookUp(places, pairs, area, 1).map((p) => p.id), ['g2']);

// 3) 이번에 고친 문제: 겹치는 가게가 0곳이어도 다시 찾아볼 곳이 남아 있어야 해요
const none = pairUp([kakao('k9', '전혀다른집', 0)], places.slice(1));
assert.equal(none.length, 0);
assert.ok(toLookUp(places.slice(1), none, area, 8).length > 0);

// 4) 새로 찾은 가게까지 합쳐 점수 순. 같은 카카오 가게가 두 번 와도 한 번만 나와요
const extra = { c: kakao('k3', '인기많은집', 0.003), p: places[1] };
assert.deepEqual(rank([...pairs, extra, extra]).map((r) => r.id), ['k3', 'k1']);
assert.deepEqual(rank([]), []);

console.log('통과: 짝짓기·다시 찾기·순위 계산이 모두 맞아요');
