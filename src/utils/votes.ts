// 장소에 👍/👎 투표하고, 투표 결과를 불러오는 함수들이에요. (7번 기능)
import { supabase } from '@/lib/supabase';
import { loadParticipantId } from '@/utils/storage';

// 1 = 👍 좋아요, 0 = 🤔 애매해요, -1 = 👎 싫어요. 이 세 숫자만 들어갈 수 있어요.
export type VoteValue = 1 | 0 | -1;

// 투표 한 개의 모양
export type Vote = {
  participantId: string; // 누가
  placeId: string; // 어느 장소에
  value: VoteValue; // 👍인지 👎인지
};

// 이 만남의 모든 투표를 불러와요.
export async function listVotes(sessionId: string): Promise<Vote[]> {
  const { data, error } = await supabase
    .from('votes')
    .select('participant_id, place_id, value')
    .eq('session_id', sessionId);

  if (error) throw error;
  // 데이터베이스 모양(snake_case) → 앱 모양(camelCase)으로 바꿔요.
  return data.map((row) => ({
    participantId: row.participant_id as string,
    placeId: row.place_id as string,
    value: row.value as VoteValue,
  }));
}

// 내가 이 장소에 투표해요. 이미 투표했던 장소면 "마지막 선택으로 덮어쓰기"돼요.
export async function castVote(
  sessionId: string,
  placeId: string,
  value: VoteValue,
): Promise<void> {
  const participantId = await loadParticipantId(sessionId);
  if (!participantId) throw new Error('이 만남에 참여한 기록이 없어요.');

  // upsert = update + insert. 같은 (참여자, 장소) 줄이 있으면 바꾸고, 없으면 새로 넣어요.
  const { error } = await supabase.from('votes').upsert(
    {
      session_id: sessionId,
      participant_id: participantId,
      place_id: placeId,
      value,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'participant_id,place_id' }, // 이 두 칸이 같으면 "같은 줄"로 봐요
  );
  if (error) throw error;
}
