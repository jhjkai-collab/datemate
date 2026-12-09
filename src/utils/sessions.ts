// 만남(세션)을 Supabase의 sessions 표에 저장하고, 다시 불러오는 함수들이에요.
import { supabase } from '@/lib/supabase';
import type { Place } from '@/types/place';
import type { SessionDraft, TasteId } from '@/types/session';
import { joinSession } from '@/utils/participants';

// 데이터베이스에 저장된 한 줄(행)의 모양.
// 데이터베이스는 칸 이름을 snake_case(밑줄)로 쓰고, 날짜를 글자(ISO 형식)로 돌려줘요.
type SessionRow = {
  id: string;
  created_at: string;
  host_nickname: string;
  meet_at: string;
  area: string;
  budget_per_person: number;
  tastes: TasteId[];
  // 9번 기능(최종 확정)에서 추가된 칸. 아직 확정 전이면 null이에요.
  // ?: 는 "이 칸이 아예 없을 수도 있다"는 뜻 (003 명령문을 실행하기 전에도 앱이 멈추지 않게)
  confirmed_place_id?: string | null;
  confirmed_place_name?: string | null;
  confirmed_place_address?: string | null;
  confirmed_place_url?: string | null;
  confirmed_at?: string | null;
};

// 최종 확정한 장소의 모양 (9번 기능)
export type ConfirmedPlace = {
  id: string;
  name: string;
  address: string;
  url: string; // 카카오맵 주소
  confirmedAt: Date;
};

// 앱 안에서 쓰는 "저장된 만남"의 모양. 입력 내용(SessionDraft)에 id, 닉네임, 만든 시각이 더해져요.
// & 는 "두 설계도를 합친다"는 뜻이에요.
export type Session = SessionDraft & {
  id: string;
  hostNickname: string;
  createdAt: Date;
  confirmedPlace: ConfirmedPlace | null; // 아직 안 정했으면 null
};

// 데이터베이스 모양(SessionRow) → 앱 모양(Session)으로 바꿔요.
function fromRow(row: SessionRow): Session {
  return {
    id: row.id,
    createdAt: new Date(row.created_at),
    hostNickname: row.host_nickname,
    meetAt: new Date(row.meet_at),
    area: row.area,
    budgetPerPerson: row.budget_per_person,
    tastes: row.tastes,
    confirmedPlace:
      row.confirmed_place_id && row.confirmed_place_name
        ? {
            id: row.confirmed_place_id,
            name: row.confirmed_place_name,
            address: row.confirmed_place_address ?? '',
            url: row.confirmed_place_url ?? '',
            confirmedAt: new Date(row.confirmed_at ?? row.created_at),
          }
        : null,
  };
}

// 새 만남을 저장하고, 저장된 결과(고유 번호 id 포함)를 돌려줘요.
// 실패하면 오류를 던져요(throw). 부르는 쪽에서 try/catch로 잡아서 안내를 보여 줘요.
export async function createSession(draft: SessionDraft, hostNickname: string): Promise<Session> {
  const { data, error } = await supabase
    .from('sessions') // sessions 표에
    .insert({
      // 한 줄을 넣어요
      host_nickname: hostNickname,
      meet_at: draft.meetAt.toISOString(), // Date → "2026-12-08T10:00:00.000Z" 같은 글자
      area: draft.area,
      budget_per_person: draft.budgetPerPerson,
      tastes: draft.tastes,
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
  const { data, error } = await supabase
    .from('sessions')
    .select('*') // 모든 칸을
    .eq('id', id) // id가 같은 줄만
    .maybeSingle(); // 0줄 또는 1줄 (없으면 null)

  if (error) throw error;
  return data ? fromRow(data as SessionRow) : null;
}

// 최종 확정을 취소해요. 확정 칸을 모두 비워서(null) "아직 고르는 중"으로 되돌려요.
export async function cancelConfirm(sessionId: string): Promise<void> {
  const { error } = await supabase
    .from('sessions')
    .update({
      confirmed_place_id: null,
      confirmed_place_name: null,
      confirmed_place_address: null,
      confirmed_place_url: null,
      confirmed_at: null,
    })
    .eq('id', sessionId);
  if (error) throw error;
}

// 여러 만남을 한 번에 불러와요. 만나는 날짜가 늦은(최근) 것부터. (10번 기록 탭)
export async function listSessionsByIds(ids: string[]): Promise<Session[]> {
  if (ids.length === 0) return []; // 참여한 만남이 없으면 물어볼 필요도 없어요
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .in('id', ids) // in: id가 이 목록 안에 있는 줄만
    .order('meet_at', { ascending: false }); // 날짜 내림차순 (최근 것 먼저)

  if (error) throw error;
  return (data as SessionRow[]).map(fromRow);
}

// 장소를 최종 확정해요. (9번 기능) 이미 확정했어도 다른 장소로 바꿀 수 있어요.
// Pick<Place, ...>: Place 설계도에서 필요한 칸만 골라 쓴다는 뜻
export async function confirmPlace(
  sessionId: string,
  place: Pick<Place, 'id' | 'name' | 'address' | 'kakaoUrl'>,
): Promise<void> {
  const { error } = await supabase
    .from('sessions')
    .update({
      confirmed_place_id: place.id,
      confirmed_place_name: place.name,
      confirmed_place_address: place.address,
      confirmed_place_url: place.kakaoUrl,
      confirmed_at: new Date().toISOString(),
    })
    .eq('id', sessionId);
  if (error) throw error;
}
