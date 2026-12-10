// 타임라인 일정(칸)과 각자 고른 장소를 Supabase에 저장하고 불러오는 함수들이에요.
import { ensureSignedIn } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { Coords, Pick, PlaceSummary, Slot, SlotKind } from '@/types/plan';
import type { Place } from '@/types/place';
import type { TasteId } from '@/types/session';
import { loadParticipantId } from '@/utils/storage';

// ── 데이터베이스 모양 → 앱 모양 ──
type SlotRow = {
  id: string;
  session_id: string;
  start_at: string;
  end_at: string;
  kind: SlotKind;
  confirmed_place_id: string | null;
  confirmed_place_name: string | null;
  confirmed_place_address: string | null;
  confirmed_place_url: string | null;
  confirmed_x: number | null;
  confirmed_y: number | null;
};

type PickRow = {
  slot_id: string;
  participant_id: string;
  place_id: string;
  place_name: string;
  place_address: string;
  place_url: string;
  x: number | null;
  y: number | null;
};

// x, y가 둘 다 있을 때만 좌표로 만들어요.
function toCoords(x: number | null, y: number | null): Coords | null {
  return x !== null && y !== null ? { x, y } : null;
}

function slotFromRow(row: SlotRow): Slot {
  return {
    id: row.id,
    startAt: new Date(row.start_at),
    endAt: new Date(row.end_at),
    kind: row.kind,
    confirmed:
      row.confirmed_place_id && row.confirmed_place_name
        ? {
            id: row.confirmed_place_id,
            name: row.confirmed_place_name,
            address: row.confirmed_place_address ?? '',
            url: row.confirmed_place_url ?? '',
            coords: toCoords(row.confirmed_x, row.confirmed_y),
          }
        : null,
  };
}

function pickFromRow(row: PickRow): Pick {
  return {
    slotId: row.slot_id,
    participantId: row.participant_id,
    place: {
      id: row.place_id,
      name: row.place_name,
      address: row.place_address,
      url: row.place_url,
      coords: toCoords(row.x, row.y),
    },
  };
}

// ── 직접 적기 ──
// 지도에 장소가 없을 때(예: 집에서 만날 때) "치킨 시켜 먹기", "보드게임"처럼 글로 적는 항목이에요.
// 장소 카드와 똑같이 고르고 확정할 수 있게, 장소(Place) 모양으로 만들어요.
// id를 "note:적은 글자"로 정해서, 두 사람이 같은 글자를 적으면 같은 카드로 합쳐져요.
export const NOTE_MAX = 30; // 직접 적기 글자 수 제한

export function isNote(id: string): boolean {
  return id.startsWith('note:');
}

export function noteToPlace(text: string, tasteId: TasteId): Place {
  const name = text.trim().slice(0, NOTE_MAX);
  return {
    id: `note:${name}`,
    name,
    category: '✏️ 직접 적은 곳',
    address: '',
    phone: '',
    kakaoUrl: '', // 지도 주소 없음
    tasteId,
    coords: null, // 위치 없음 → 이동 시간·지도 버튼에서 빠져요
  };
}

// 저장된 요약(PlaceSummary) → 카드용 장소(Place). 직접 적은 항목을 카드로 다시 보여 줄 때 써요.
export function noteFromSummary(summary: PlaceSummary, tasteId: TasteId): Place {
  return noteToPlace(summary.name, tasteId);
}

// 저장된 카카오 장소 요약 → 카드용 장소. 상대가 다른 검색으로 고른 곳을 카드로 보여 줄 때 써요.
// (분류·전화번호는 저장하지 않아서 "누가 고른 곳"으로 표시해요)
export function summaryToPlace(summary: PlaceSummary, tasteId: TasteId): Place {
  return {
    id: summary.id,
    name: summary.name,
    category: '🙋 고른 곳',
    address: summary.address,
    phone: '',
    kakaoUrl: summary.url,
    tasteId,
    coords: summary.coords,
  };
}

// 카카오 장소(Place) → 저장용 요약(PlaceSummary)
export function summarize(place: Place): PlaceSummary {
  return {
    id: place.id,
    name: place.name,
    address: place.address,
    url: place.kakaoUrl,
    coords: place.coords,
  };
}

// ── 일정 칸 ──

// 이 만남의 일정 칸을 시간 순서대로 불러와요.
export async function listSlots(sessionId: string): Promise<Slot[]> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { data, error } = await supabase
    .from('plan_slots')
    .select('*')
    .eq('session_id', sessionId)
    .order('start_at');
  if (error) throw error;
  return (data as SlotRow[]).map(slotFromRow);
}

// 여러 만남의 일정 칸을 한 번에 (기록 탭). 결과: { 만남id: [칸, 칸, ...] }
export async function listSlotsForSessions(ids: string[]): Promise<Record<string, Slot[]>> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const result: Record<string, Slot[]> = {};
  if (ids.length === 0) return result;
  const { data, error } = await supabase
    .from('plan_slots')
    .select('*')
    .in('session_id', ids)
    .order('start_at');
  if (error) throw error;
  for (const row of data as SlotRow[]) {
    // ??= : 아직 목록이 없으면 빈 목록을 만들어 넣어요
    (result[row.session_id] ??= []).push(slotFromRow(row));
  }
  return result;
}

// 새 일정 칸을 넣어요.
export async function addSlot(
  sessionId: string,
  startAt: Date,
  endAt: Date,
  kind: SlotKind,
): Promise<void> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { error } = await supabase.from('plan_slots').insert({
    session_id: sessionId,
    start_at: startAt.toISOString(),
    end_at: endAt.toISOString(),
    kind,
  });
  if (error) throw error;
}

// 일정 칸을 지워요. (그 칸에서 고른 장소들도 같이 지워져요)
export async function deleteSlot(slotId: string): Promise<void> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { error } = await supabase.from('plan_slots').delete().eq('id', slotId);
  if (error) throw error;
}

// 칸의 장소를 확정해요. place가 null이면 확정을 취소해요.
export async function confirmSlot(slotId: string, place: PlaceSummary | null): Promise<void> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { error } = await supabase
    .from('plan_slots')
    .update({
      confirmed_place_id: place?.id ?? null, // ?. : place가 null이면 에러 없이 undefined
      confirmed_place_name: place?.name ?? null,
      confirmed_place_address: place?.address ?? null,
      confirmed_place_url: place?.url ?? null,
      confirmed_x: place?.coords?.x ?? null,
      confirmed_y: place?.coords?.y ?? null,
    })
    .eq('id', slotId);
  if (error) throw error;
}

// ── 각자 고른 장소 ──

// 이 만남의 모든 칸에서 각자 고른 장소들을 불러와요.
export async function listPicks(slotIds: string[]): Promise<Pick[]> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  if (slotIds.length === 0) return [];
  const { data, error } = await supabase.from('slot_picks').select('*').in('slot_id', slotIds);
  if (error) throw error;
  return (data as PickRow[]).map(pickFromRow);
}

// 내가 이 칸에서 장소를 골라요. 이미 골랐으면 마지막 선택으로 덮어써요.
export async function pickPlace(sessionId: string, slotId: string, place: PlaceSummary) {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const participantId = await loadParticipantId(sessionId);
  if (!participantId)
    throw new Error('이 만남에 참여한 기록이 없어요. 초대 링크로 다시 들어와 주세요.');
  const { error } = await supabase.from('slot_picks').upsert(
    {
      slot_id: slotId,
      participant_id: participantId,
      place_id: place.id,
      place_name: place.name,
      place_address: place.address,
      place_url: place.url,
      x: place.coords?.x ?? null,
      y: place.coords?.y ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'slot_id,participant_id' },
  );
  if (error) throw error;
}

// ── 일정 완료 ──

// 일정을 완료해요(done = true). false면 완료를 풀고 다시 편집할 수 있어요.
export async function setCompleted(sessionId: string, done: boolean): Promise<void> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { error } = await supabase
    .from('sessions')
    .update({ completed_at: done ? new Date().toISOString() : null })
    .eq('id', sessionId);
  if (error) throw error;
}

// 완료된 만남을 "다시 고치기" 상태로 돌려요. 참여자 누구나 할 수 있어요.
// (만남 표는 방장만 바꿀 수 있어서, 데이터베이스의 작은 함수 reopen_session을 불러요. 014 명령문 필요)
export async function reopenSession(sessionId: string): Promise<void> {
  await ensureSignedIn();
  const { error } = await supabase.rpc('reopen_session', { sid: sessionId });
  if (error) throw error;
}

// 일정 칸의 끝 시각을 바꿔요. (타임라인에서 손잡이를 끌거나, 길이 바꾸기 창에서)
// ⚠️ 서버에서 011_slot_resize.sql을 실행해야 바꿀 수 있어요. 014 명령문을 실행하면 참여자 누구나 바꿀 수 있어요.
export async function resizeSlot(slotId: string, endAt: Date): Promise<void> {
  await ensureSignedIn(); // 익명 로그인 먼저 (lib/auth.ts)
  const { error } = await supabase
    .from('plan_slots')
    .update({ end_at: endAt.toISOString() })
    .eq('id', slotId);
  if (error) throw error;
}

// 일정 여러 개를 같은 시간만큼 옮기기 (만난 날짜를 바꿨을 때. 만든 사람만, 012 명령문 필요)
// deltaMs: 옮길 시간(밀리초). 예: 하루 뒤로 = 24 * 60 * 60 * 1000
export async function moveSlots(slots: Slot[], deltaMs: number): Promise<void> {
  if (deltaMs === 0 || slots.length === 0) return;
  await ensureSignedIn();
  // Promise.all: 여러 개를 한꺼번에 보내고 모두 끝날 때까지 기다려요
  const results = await Promise.all(
    slots.map((s) =>
      supabase
        .from('plan_slots')
        .update({
          start_at: new Date(s.startAt.getTime() + deltaMs).toISOString(),
          end_at: new Date(s.endAt.getTime() + deltaMs).toISOString(),
        })
        .eq('id', s.id),
    ),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}
