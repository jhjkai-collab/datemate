// 만남에 참여하고, 참여자 목록을 불러오는 함수들이에요. (6번 기능)
import { ensureSignedIn } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import {
  forgetParticipantId,
  hideSessionLocally,
  loadHidden,
  loadParticipantId,
  saveParticipantId,
} from '@/utils/storage';

// 앱에서 쓰는 참여자 한 명의 모양
export type Participant = {
  id: string;
  nickname: string;
  userId: string; // 로그인 이름표 id (방장인지 가릴 때 닉네임 대신 이걸로 비교해요)
};

// 같은 만남에 같은 닉네임이 이미 있을 때 던지는 오류 (화면에서 "다른 닉네임을 써 주세요"라고 알려 주려고요)
export class NicknameTakenError extends Error {}

// 만남에 참여해요. 성공하면 "이 만남에서 나는 누구인지(참여자 id)"를 폰에 기억해 둬요.
export async function joinSession(sessionId: string, nickname: string): Promise<Participant> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { data, error } = await supabase
    .from('participants')
    .insert({ session_id: sessionId, nickname })
    .select('id, nickname, user_id') // 넣은 줄에서 id, 닉네임, 이름표 id를 돌려받아요
    .single();

  if (error) {
    // 23505 = 데이터베이스의 "이미 같은 값이 있어요(unique 위반)" 오류 번호
    if (error.code === '23505') {
      // 이 기기(익명 이름표)가 이미 참여한 만남이면 → 그 참여 정보를 다시 찾아서 기억해요.
      // (폰 저장소의 참여 기록만 지워진 경우)
      if (error.message.includes('participants_session_user')) {
        const { data: me, error: findError } = await supabase
          .from('participants')
          .select('id, nickname, user_id')
          .eq('session_id', sessionId)
          .eq('user_id', (await supabase.auth.getUser()).data.user?.id ?? '')
          .single();
        if (findError) throw findError;
        await saveParticipantId(sessionId, me.id);
        return { id: me.id, nickname: me.nickname, userId: me.user_id };
      }
      throw new NicknameTakenError('이 만남에 같은 닉네임이 있어요. 다른 닉네임을 적어 주세요.');
    }
    throw error;
  }

  await saveParticipantId(sessionId, data.id);
  return { id: data.id, nickname: data.nickname, userId: data.user_id };
}

// 이 만남의 참여자 목록을 참여한 순서대로 불러와요.
export async function listParticipants(sessionId: string): Promise<Participant[]> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { data, error } = await supabase
    .from('participants')
    .select('id, nickname, user_id')
    .eq('session_id', sessionId)
    .order('created_at'); // 먼저 참여한 사람부터

  if (error) throw error;
  return data.map((p) => ({ id: p.id, nickname: p.nickname, userId: p.user_id }));
}

// 데이터베이스에서 "내가 참여한 만남"을 모두 찾아서 이 폰에 적어 둬요.
// 폰을 바꾸고 카카오로 로그인했을 때 기록이 돌아오는 게 이 함수 덕분이에요.
export async function syncMyParticipations(): Promise<void> {
  await ensureSignedIn();
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) return;
  let { data, error } = await supabase
    .from('participants')
    .select('id, session_id, hidden_at')
    .eq('user_id', userId);
  if (error) {
    // 016 명령문 전이라 hidden_at 칸이 없으면: 예전처럼 지운 표시 없이 불러와요
    const old = await supabase.from('participants').select('id, session_id').eq('user_id', userId);
    if (old.error) throw old.error;
    data = old.data.map((row) => ({ ...row, hidden_at: null }));
    error = null;
  }
  if (!data) return;
  await Promise.all(data.map((row) => saveParticipantId(row.session_id, row.id)));
  // 예전에 이 기기에서만 지운 만남은 계정에도 남겨요 (한 번만 올라가면 돼요)
  const localHidden = await loadHidden();
  await Promise.all(
    data
      .filter((row) => !row.hidden_at && localHidden.includes(row.session_id))
      .map((row) => supabase.rpc('hide_session', { sid: row.session_id })),
  );
  // 다른 기기에서 목록에서 지운 만남은 이 기기에서도 숨겨요
  await Promise.all(
    data.filter((row) => row.hidden_at).map((row) => hideSessionLocally(row.session_id)),
  );
}

// 목록에서 지우기: 이 기기에 적어 두고(바로 반영), 데이터베이스의 내 참여 기록에도 남겨요(다른 기기에서도 안 보이게).
// 데이터베이스 쪽이 실패해도(016 명령문 전 등) 이 기기에서는 지워져요.
export async function hideSession(sessionId: string): Promise<void> {
  await hideSessionLocally(sessionId);
  try {
    await ensureSignedIn();
    const { error } = await supabase.rpc('hide_session', { sid: sessionId });
    if (error) throw error;
  } catch (error) {
    console.warn('지운 만남을 계정에 기억하지 못했어요 (이 기기에서는 지워졌어요):', error);
  }
}

// 이 만남에서 내 참여자 id를 찾아요. 폰에 없으면 데이터베이스에서 찾아보고, 찾으면 폰에 적어 둬요.
export async function findMyParticipantId(sessionId: string): Promise<string | null> {
  const saved = await loadParticipantId(sessionId);
  if (saved) return saved;
  await ensureSignedIn();
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) return null;
  const { data } = await supabase
    .from('participants')
    .select('id')
    .eq('session_id', sessionId)
    .eq('user_id', userId)
    .maybeSingle(); // 없으면 오류 대신 null
  if (!data) return null;
  await saveParticipantId(sessionId, data.id);
  return data.id;
}

// 내가 이 만남의 참여자인지 확인해요. 폰에 기억된 참여자 id가 있으면 참여한 거예요.
export async function isJoined(sessionId: string): Promise<boolean> {
  return (await loadParticipantId(sessionId)) !== null;
}

// 만남에서 나가기 (만든 사람은 못 나가요. 데이터베이스 규칙이 막아요. 013 명령문 필요)
// 내 참여 기록을 지우면, 내가 고른 장소도 데이터베이스가 함께 지워요.
export async function leaveSession(sessionId: string, participantId: string): Promise<void> {
  await ensureSignedIn();
  // select(): 실제로 지워진 줄을 돌려받아요. 규칙에 막히면 오류 대신 "0줄"이 와서 그걸로 확인해요.
  const { data, error } = await supabase
    .from('participants')
    .delete()
    .eq('id', participantId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('만남에서 나가지 못했어요 (권한 없음)');
  await forgetParticipantId(sessionId);
}
