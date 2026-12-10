// 타임라인 일정에 쓰는 설계도들이에요.

// 일정 칸의 종류: 밥 / 카페·술 / 놀거리
export type SlotKind = 'meal' | 'cafe' | 'bar' | 'play'; // 밥 / 카페 / 술 / 놀거리

// 위치 (카카오 좌표). x = 경도, y = 위도
export type Coords = { x: number; y: number };

// 확정되거나 골라진 장소 하나의 요약 (데이터베이스에 저장하는 칸만)
export type PlaceSummary = {
  id: string;
  name: string;
  address: string;
  url: string; // 카카오맵 주소
  coords: Coords | null;
};

// 일정 칸 하나. 예: 13:00~15:00 놀거리
export type Slot = {
  id: string;
  startAt: Date;
  endAt: Date;
  kind: SlotKind;
  confirmed: PlaceSummary | null; // 만든 사람이 확정한 장소 (아직이면 null)
};

// 한 사람이 한 칸에서 고른 장소
export type Pick = {
  slotId: string;
  participantId: string;
  place: PlaceSummary;
};
