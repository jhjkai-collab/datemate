// 만남(세션)을 Supabase의 sessions 표에 저장하고, 다시 불러오는 함수들이에요.
import { ensureSignedIn } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { SessionDraft, TasteId } from '@/types/session';
import { autoTitle } from '@/utils/format';
import { fromDateString, toDateString } from '@/utils/trip-days';
import { joinSession } from '@/utils/participants';

// 데이터베이스에 저장된 한 줄(행)의 모양.
// 데이터베이스는 칸 이름을 snake_case(밑줄)로 쓰고, 날짜를 글자(ISO 형식)로 돌려줘요.
type SessionRow = {
  id: string;
  created_at: string;
  host_nickname: string;
  host_user_id?: string | null; // 만든 사람의 로그인 이름표 id
  title?: string | null; // 만남 제목 (007 명령문 전엔 없을 수 있어요)
  meet_at: string;
  end_date?: string | null; // 몇 박 며칠의 마지막 날 "2026-12-22" (012 명령문 전엔 없을 수 있어요)
  area: string;
  tastes: TasteId[];
  // 일정 완료 시각. 완료 전이면 null (004 명령문을 실행하기 전엔 칸이 아예 없을 수도 있어서 ?:)
  completed_at?: string | null;
};

// 앱 안에서 쓰는 "저장된 만남"의 모양. 입력 내용(SessionDraft)에 id, 닉네임, 만든 시각이 더해져요.
// & 는 "두 설계도를 합친다"는 뜻이에요.
export type Session = SessionDraft & {
  id: string;
  hostNickname: string;
  hostUserId: string | null; // 방장 확인은 닉네임 말고 이걸로 해요 (닉네임은 겹치거나 바뀔 수 있어요)
  createdAt: Date;
  completedAt: Date | null; // 일정을 완료한 시각 (아직이면 null)
};

// 데이터베이스 모양(SessionRow) → 앱 모양(Session)으로 바꿔요.
function fromRow(row: SessionRow): Session {
  return {
    id: row.id,
    createdAt: new Date(row.created_at),
    hostNickname: row.host_nickname,
    hostUserId: row.host_user_id ?? null,
    // 제목이 비어 있으면 날짜·지역으로 자동 제목을 만들어요
    title: row.title || autoTitle(new Date(row.meet_at), row.area),
    meetAt: new Date(row.meet_at),
    endDate: row.end_date ? fromDateString(row.end_date) : null,
    area: row.area,
    tastes: row.tastes,
    completedAt: row.completed_at ? new Date(row.completed_at) : null,
  };
}

// 새 만남을 저장하고, 저장된 결과(고유 번호 id 포함)를 돌려줘요.
// 실패하면 오류를 던져요(throw). 부르는 쪽에서 try/catch로 잡아서 안내를 보여 줘요.
export async function createSession(draft: SessionDraft, hostNickname: string): Promise<Session> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { data, error } = await supabase
    .from('sessions') // sessions 표에
    .insert({
      // 한 줄을 넣어요
      host_nickname: hostNickname,
      title: draft.title.trim() || null, // 빈 제목은 저장하지 않아요 (자동 제목을 쓰게)
      meet_at: draft.meetAt.toISOString(), // Date → "2026-12-08T10:00:00.000Z" 같은 글자
      area: draft.area,
      tastes: draft.tastes,
      // 당일치기면 이 칸을 아예 안 보내요. (012 명령문을 아직 안 돌린 데이터베이스에서도 만들 수 있게)
      ...(draft.endDate ? { end_date: toDateString(draft.endDate) } : {}),
    })
    .select() // 넣은 줄을 다시 돌려 달라고 해요 (자동으로 만들어진 id를 알기 위해)
    .single(); // 한 줄만 받을 거라고 알려 줘요

  if (error) throw error;
  const session = fromRow(data as SessionRow);

  // 만든 사람도 첫 번째 참여자로 등록해요. (그래야 참여자 목록과 투표에 같이 들어가요)
  await joinSession(session.id, hostNickname);
  return session;
}

// 고유 번호(id)로 만남 하나를 불러와요. 없으면 null을 돌려줘요.
export async function getSession(id: string): Promise<Session | null> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { data, error } = await supabase
    .from('sessions')
    .select('*') // 모든 칸을
    .eq('id', id) // id가 같은 줄만
    .maybeSingle(); // 0줄 또는 1줄 (없으면 null)

  if (error) throw error;
  return data ? fromRow(data as SessionRow) : null;
}

// 여러 만남을 한 번에 불러와요. 만나는 날짜가 늦은(최근) 것부터. (10번 기록 탭)
export async function listSessionsByIds(ids: string[]): Promise<Session[]> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  if (ids.length === 0) return []; // 참여한 만남이 없으면 물어볼 필요도 없어요
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .in('id', ids) // in: id가 이 목록 안에 있는 줄만
    .order('meet_at', { ascending: false }); // 날짜 내림차순 (최근 것 먼저)

  if (error) throw error;
  return (data as SessionRow[]).map(fromRow);
}

// 초대 미리보기: 아직 참여하지 않은 사람도 링크(만남 id)만 알면 볼 수 있는 정보예요.
// 보안 규칙상 참여 전에는 만남 표를 직접 못 읽어서, 데이터베이스 함수(get_invite)로 꼭 필요한 것만 받아요.
export type Invite = Pick<
  Session,
  'title' | 'hostNickname' | 'area' | 'meetAt' | 'endDate' | 'tastes'
>;

export async function getInvite(id: string): Promise<Invite | null> {
  await ensureSignedIn();
  const { data, error } = await supabase.rpc('get_invite', { sid: id });
  if (error) throw error;
  const row = (data as SessionRow[] | null)?.[0]; // 결과는 목록 모양이라 첫 줄만 써요
  if (!row) return null;
  return {
    title: row.title || autoTitle(new Date(row.meet_at), row.area),
    hostNickname: row.host_nickname,
    area: row.area,
    meetAt: new Date(row.meet_at),
    endDate: row.end_date ? fromDateString(row.end_date) : null,
    tastes: row.tastes,
  };
}

// 만남 제목 바꾸기 (만든 사람만. 데이터베이스 규칙이 확인해요). 빈 제목이면 자동 제목으로 돌아가요.
export async function updateTitle(id: string, title: string): Promise<void> {
  await ensureSignedIn();
  const { error } = await supabase
    .from('sessions')
    .update({ title: title.trim() || null })
    .eq('id', id);
  if (error) throw error;
}

// 만남 정보(언제·어디서·뭐 할지) 고치기 (만든 사람만. 데이터베이스 규칙이 확인해요. 012·013 명령문 필요)
// endDate: 몇 박 며칠이면 마지막 날, 당일치기로 바꾸면 null
export async function updateWhenWhere(
  id: string,
  change: { meetAt: Date; endDate: Date | null; area: string; tastes: TasteId[] },
): Promise<void> {
  await ensureSignedIn();
  const { error } = await supabase
    .from('sessions')
    .update({
      meet_at: change.meetAt.toISOString(),
      end_date: change.endDate ? toDateString(change.endDate) : null,
      area: change.area.trim(),
      tastes: change.tastes,
    })
    .eq('id', id);
  if (error) throw error;
}
