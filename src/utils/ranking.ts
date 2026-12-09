// 투표 결과로 장소 순서를 정하는 함수예요. (8번 기능)
// 규칙
//  1) 참여자가 2명 이상이고, 모든 참여자가 👍한 장소 → 맨 위
//  2) 그다음은 👍가 많은 순
//  3) 👍 수가 같으면 👎가 적은 순 (🤔 애매해요는 순서에 영향을 주지 않아요)
//  4) 그래도 같으면 원래 순서(카카오 정확도순) 그대로
import type { Place } from '@/types/place';
import type { Vote, VoteValue } from '@/utils/votes';

// 순위가 매겨진 장소 한 개의 모양
export type RankedPlace = {
  place: Place;
  up: number; // 👍 수
  down: number; // 👎 수
  meh: number; // 🤔 애매해요 수
  everyoneLiked: boolean; // 모두 👍했는지
  myVote: VoteValue | null; // 내가 한 투표 (안 했으면 null)
};

export function rankPlaces(
  places: Place[],
  votes: Vote[],
  participantCount: number,
  myParticipantId: string | null,
): RankedPlace[] {
  const ranked = places.map((place, originalIndex) => {
    // 이 장소에 대한 투표만 골라요.
    const placeVotes = votes.filter((v) => v.placeId === place.id);
    const up = placeVotes.filter((v) => v.value === 1).length;
    const down = placeVotes.filter((v) => v.value === -1).length;
    const meh = placeVotes.filter((v) => v.value === 0).length;
    const mine = placeVotes.find((v) => v.participantId === myParticipantId);
    return {
      place,
      up,
      down,
      meh,
      everyoneLiked: participantCount >= 2 && up >= participantCount,
      myVote: mine ? mine.value : null,
      originalIndex, // 정렬할 때만 쓰고 밖으로는 안 내보내요
    };
  });

  // sort: 두 개(a, b)를 비교해서 음수면 a가 앞, 양수면 b가 앞이에요.
  ranked.sort((a, b) => {
    if (a.everyoneLiked !== b.everyoneLiked) return a.everyoneLiked ? -1 : 1;
    if (a.up !== b.up) return b.up - a.up;
    if (a.down !== b.down) return a.down - b.down;
    return a.originalIndex - b.originalIndex;
  });

  // originalIndex는 빼고 필요한 칸만 돌려줘요.
  return ranked.map((r) => ({
    place: r.place,
    up: r.up,
    down: r.down,
    meh: r.meh,
    everyoneLiked: r.everyoneLiked,
    myVote: r.myVote,
  }));
}
