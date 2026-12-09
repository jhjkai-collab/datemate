// ❤️ 저장한 장소 기능이에요. (데이터베이스 표: supabase/010_favorites.sql)
// - 장소 카드의 하트 버튼: useFavoriteIds() 로 "저장했는지" 보고, toggleFavorite() 로 저장/취소
// - 마이 탭: listFavorites() 로 목록을 불러오고, removeFavorite() 로 지워요
import { useEffect, useSyncExternalStore } from 'react';

import { ensureSignedIn } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { Place } from '@/types/place';
import type { TasteId } from '@/types/session';

// 마이 탭에 보여 줄 저장한 장소 하나
export type Favorite = {
  placeId: string;
  name: string;
  category: string;
  address: string;
  kakaoUrl: string;
  tasteId: string;
  coords: { x: number; y: number } | null;
};

// ── 저장한 장소 id 모음 (여러 카드가 함께 쓰는 "공용 상자") ──
// 카드마다 따로 데이터베이스에 물어보면 느리니까, 한 번만 불러와서 모두가 같이 봐요.
// 값이 바뀌면 listeners(구독자)에게 알려서 하트 모양이 바로 바뀌어요.
const EMPTY = new Set<string>();
let savedIds: Set<string> | null = null; // null = 아직 안 불러옴
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

// 데이터베이스에서 저장한 장소 id들을 다시 불러와요.
export function refreshFavoriteIds(): Promise<void> {
  loading ??= (async () => {
    try {
      await ensureSignedIn();
      const { data, error } = await supabase.from('favorites').select('place_id');
      if (error) throw error;
      savedIds = new Set(data.map((row) => row.place_id));
      emit();
    } catch (error) {
      console.warn('저장한 장소 불러오기 실패:', error);
    } finally {
      loading = null;
    }
  })();
  return loading;
}

// 로그인한 사람이 바뀌면(로그인·로그아웃) 공용 상자를 비우고 새로 불러와요.
export function resetFavoriteIds(): void {
  savedIds = null;
  emit();
  refreshFavoriteIds();
}

// 화면에서 쓰는 훅: 저장한 장소 id 모음을 돌려줘요. 바뀌면 화면이 자동으로 다시 그려져요.
// useSyncExternalStore: React 바깥의 값(공용 상자)을 화면과 연결해 주는 React 기능
export function useFavoriteIds(): Set<string> {
  const ids = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => savedIds ?? EMPTY,
  );
  useEffect(() => {
    if (savedIds === null) refreshFavoriteIds(); // 처음 한 번만 불러와요
  }, []);
  return ids;
}

// 하트 누르기: 저장돼 있으면 취소, 아니면 저장. 화면은 먼저 바꾸고(빠르게 보이게), 실패하면 되돌려요.
export async function toggleFavorite(place: Place): Promise<void> {
  const before = savedIds ?? new Set<string>();
  const wasSaved = before.has(place.id);
  const after = new Set(before);
  if (wasSaved) after.delete(place.id);
  else after.add(place.id);
  savedIds = after;
  emit();

  try {
    await ensureSignedIn();
    const { error } = wasSaved
      ? await supabase.from('favorites').delete().eq('place_id', place.id)
      : await supabase.from('favorites').insert({
          place_id: place.id,
          name: place.name,
          category: place.category,
          address: place.address,
          place_url: place.kakaoUrl,
          taste_id: place.tasteId,
          x: place.coords?.x ?? null,
          y: place.coords?.y ?? null,
        });
    if (error) throw error;
  } catch (error) {
    savedIds = before; // 실패하면 원래대로
    emit();
    throw error;
  }
}

// 마이 탭: 저장한 장소 목록 (최근 저장한 것부터)
export async function listFavorites(): Promise<Favorite[]> {
  await ensureSignedIn();
  const { data, error } = await supabase
    .from('favorites')
    .select('place_id, name, category, address, place_url, taste_id, x, y')
    .order('created_at', { ascending: false });
  if (error) throw error;
  savedIds = new Set(data.map((row) => row.place_id)); // 하트 상자도 같이 맞춰요
  emit();
  return data.map((row) => ({
    placeId: row.place_id,
    name: row.name,
    category: row.category,
    address: row.address,
    kakaoUrl: row.place_url,
    tasteId: row.taste_id,
    coords: row.x !== null && row.y !== null ? { x: row.x, y: row.y } : null,
  }));
}

// 마이 탭: 저장한 장소 지우기
export async function removeFavorite(placeId: string): Promise<void> {
  await ensureSignedIn();
  const { error } = await supabase.from('favorites').delete().eq('place_id', placeId);
  if (error) throw error;
  if (savedIds) {
    savedIds = new Set(savedIds);
    savedIds.delete(placeId);
    emit();
  }
}

// 저장한 장소를 지도 링크 함수에 넣을 수 있게 Place 모양으로 바꿔요.
export function favoriteToPlace(favorite: Favorite): Place {
  return {
    id: favorite.placeId,
    name: favorite.name,
    category: favorite.category,
    address: favorite.address,
    phone: '',
    kakaoUrl: favorite.kakaoUrl,
    tasteId: favorite.tasteId as TasteId,
    coords: favorite.coords,
  };
}
