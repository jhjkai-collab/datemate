// 점선 타임라인이에요. 만나는 시간부터 1시간 간격 점이 위에서 아래로 이어져요.
//  - 빈 점: "＋ 일정 넣기"를 누르면 밥/카페/놀거리를 정할 수 있어요.
//  - 일정 칸: 좌우로 넘기는 장소 카드 + 각자 고른 장소 + 확정
//  - 일정 사이: 🚶/🚇 이동 시간 (대략)
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { PlaceCarousel } from '@/components/place-carousel';
import { ThemedText } from '@/components/themed-text';
import { SLOT_KINDS, tastesForKind } from '@/constants/slot-kinds';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Coords, Pick, PlaceSummary, Slot } from '@/types/plan';
import type { Place } from '@/types/place';
import type { TasteId } from '@/types/session';
import { searchPlaces } from '@/utils/kakao';
import { googleMapUrl, naverMapUrl } from '@/utils/map-links';
import type { Participant } from '@/utils/participants';
import { summarize } from '@/utils/plan';
import { estimateTravel, formatTravel } from '@/utils/travel';
import { formatClock, pointCount, pointIndex, pointTime } from '@/utils/timeline';

const BLUE = '#208AEF';

// 같은 검색을 여러 번 하지 않게, 검색 결과를 잠깐 기억해 두는 곳 (앱을 끄면 사라져요)
// Map: "이름표 → 값" 모음. 이름표는 "지역|취향들" 이에요.
const searchCache = new Map<string, Promise<Place[]>>();
function cachedSearch(area: string, tastes: TasteId[]): Promise<Place[]> {
  const key = `${area}|${tastes.join(',')}`;
  let promise = searchCache.get(key);
  if (!promise) {
    promise = searchPlaces(area, tastes, 15);
    promise.catch(() => searchCache.delete(key)); // 실패한 검색은 기억하지 않아요 (다시 시도할 수 있게)
    searchCache.set(key, promise);
  }
  return promise;
}

export type TimelineProps = {
  meetAt: Date;
  area: string;
  tastes: TasteId[];
  slots: Slot[];
  picks: Pick[];
  participants: Participant[];
  myId: string | null;
  isHost: boolean;
  completed: boolean; // 일정 완료면 더 늘어나지 않고 편집 버튼이 숨어요
  extraHours: number; // 마지막 일정 뒤로 보여 줄 빈 시간 수 (아래로 내리면 늘어나요)
  onAddAt: (index: number) => void; // 빈 점의 "＋ 일정 넣기"
  onPick: (slot: Slot, place: Place) => void;
  onConfirm: (slot: Slot, place: PlaceSummary | null) => void; // null = 확정 취소
  onDelete: (slot: Slot) => void;
};

export function Timeline(props: TimelineProps) {
  const { meetAt, slots, picks, myId, completed, extraHours } = props;
  const count = pointCount(meetAt, slots, completed, extraHours);

  // 이 칸의 위치: 확정된 장소 → 없으면 내가 고른 장소 → 없으면 모름(null)
  function locationOf(slot: Slot): Coords | null {
    if (slot.confirmed?.coords) return slot.confirmed.coords;
    const mine = picks.find((p) => p.slotId === slot.id && p.participantId === myId);
    return mine?.place.coords ?? null;
  }

  // 위에서 아래로 줄(row)을 하나씩 그려요. 순서 계산은 아래 layoutRows 함수가 해요.
  return (
    <View>
      {layoutRows(meetAt, slots, count).map((item) => {
        if (item.type === 'empty') {
          return (
            <EmptyPoint
              key={`p${item.index}`}
              time={pointTime(meetAt, item.index)}
              isFirst={item.index === 0}
              canAdd={!completed}
              onAdd={() => props.onAddAt(item.index)}
            />
          );
        }
        if (item.type === 'travel') {
          // 앞 일정과 이 일정 사이의 이동 시간 (두 곳 위치를 다 알 때만)
          const from = locationOf(item.from);
          const to = locationOf(item.to);
          if (!from || !to) return null;
          return <TravelRow key={`t${item.to.id}`} text={formatTravel(estimateTravel(from, to))} />;
        }
        return <SlotBlock key={item.slot.id} slot={item.slot} {...props} />;
      })}
    </View>
  );
}

// 타임라인에 그릴 줄의 순서를 정해요: 빈 점 / 이동 시간 / 일정 칸
type RowItem =
  | { type: 'empty'; index: number }
  | { type: 'travel'; from: Slot; to: Slot }
  | { type: 'slot'; slot: Slot };

function layoutRows(meetAt: Date, slots: Slot[], count: number): RowItem[] {
  const items: RowItem[] = [];
  let previous: Slot | null = null; // 바로 앞 일정 칸
  let i = 0;
  while (i < count) {
    const slot = slots.find((s) => pointIndex(meetAt, s.startAt) === i);
    if (!slot) {
      items.push({ type: 'empty', index: i });
      i++;
      continue;
    }
    if (previous) items.push({ type: 'travel', from: previous, to: slot });
    items.push({ type: 'slot', slot });
    previous = slot;
    // 일정이 끝나는 점부터 다시 이어가요. (끝 점에서 바로 다음 일정을 시작할 수 있어요)
    i = Math.max(i + 1, pointIndex(meetAt, slot.endAt));
  }
  return items;
}

// ── 왼쪽 점선 기둥 ──
// 작은 막대를 여러 개 세로로 쌓아서 점선처럼 보이게 해요. 넘치는 건 overflow: hidden으로 잘라요.
function Rail({ dot, filled }: { dot: boolean; filled?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.rail}>
      {dot && (
        <View
          style={[
            styles.dot,
            { borderColor: filled ? BLUE : theme.textSecondary },
            filled && { backgroundColor: BLUE },
          ]}
        />
      )}
      <View style={styles.dashes}>
        {Array.from({ length: 60 }, (_, k) => (
          <View key={k} style={[styles.dash, { backgroundColor: theme.textSecondary }]} />
        ))}
      </View>
    </View>
  );
}

function EmptyPoint({
  time,
  isFirst,
  canAdd,
  onAdd,
}: {
  time: Date;
  isFirst: boolean;
  canAdd: boolean;
  onAdd: () => void;
}) {
  return (
    <View style={styles.row}>
      <Rail dot />
      <View style={[styles.body, styles.emptyBody]}>
        <ThemedText type="small" themeColor="textSecondary">
          {formatClock(time)}
          {isFirst ? '  만나는 시간' : ''}
        </ThemedText>
        {canAdd && (
          <Pressable onPress={onAdd} style={({ pressed }) => pressed && { opacity: 0.5 }}>
            <ThemedText type="small" style={styles.add}>
              ＋ 일정 넣기
            </ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function TravelRow({ text }: { text: string }) {
  return (
    <View style={styles.row}>
      <Rail dot={false} />
      <View style={[styles.body, styles.travelBody]}>
        <ThemedText type="small" themeColor="textSecondary">
          {text}
        </ThemedText>
      </View>
    </View>
  );
}

// ── 일정 칸 하나 ──
function SlotBlock({ slot, ...props }: TimelineProps & { slot: Slot }) {
  const theme = useTheme();
  const { area, tastes, picks, participants, myId, isHost, completed } = props;
  const [places, setPlaces] = useState<'loading' | string | Place[]>('loading');
  // 확정된 칸은 카드 줄을 접어 둬요. "다른 곳 보기"를 누르면 펼쳐져요.
  const [showCards, setShowCards] = useState(slot.confirmed === null);

  // 이 칸 종류에 맞는 장소를 찾아요. (밥이면 한식·일식…, 카페면 카페·술집…)
  const searchTastes = tastesForKind(slot.kind, tastes);
  const tastesKey = searchTastes.join(',');
  useEffect(() => {
    let alive = true; // 화면을 떠난 뒤 결과가 오면 무시하려고요
    cachedSearch(area, tastesKey.split(',') as TasteId[])
      .then((result) => alive && setPlaces(result))
      .catch((error) => {
        console.warn('장소 검색 실패:', error);
        const detail = __DEV__ && error instanceof Error ? `\n(${error.message})` : '';
        if (alive) setPlaces(`장소를 불러오지 못했어요.${detail}`);
      });
    return () => {
      alive = false;
    };
  }, [area, tastesKey]);

  // 이 칸에서 각자 고른 것
  const slotPicks = picks.filter((p) => p.slotId === slot.id);
  const nickname = (id: string) => participants.find((p) => p.id === id)?.nickname ?? '?';
  const myPick = slotPicks.find((p) => p.participantId === myId) ?? null;
  // 장소 id → 고른 사람 닉네임들
  const pickers: Record<string, string[]> = {};
  for (const p of slotPicks) (pickers[p.place.id] ??= []).push(nickname(p.participantId));

  // 검색이 끝났을 때만 카드 목록이 있어요.
  const cardPlaces = Array.isArray(places) ? places : [];

  function openMap(place: PlaceSummary) {
    const asPlace = { name: place.name, address: place.address } as Place;
    Alert.alert('어느 지도에서 열까요?', place.name, [
      { text: '카카오맵', onPress: () => Linking.openURL(place.url) },
      { text: '네이버지도', onPress: () => Linking.openURL(naverMapUrl(asPlace)) },
      { text: '구글지도', onPress: () => Linking.openURL(googleMapUrl(asPlace)) },
      { text: '취소', style: 'cancel' },
    ]);
  }

  return (
    <View style={styles.row}>
      <Rail dot filled />
      <View style={[styles.body, styles.slotBody]}>
        {/* 제목 줄: 13:00 ~ 15:00 · 🎉 놀거리 [삭제] */}
        <View style={styles.titleRow}>
          <ThemedText type="smallBold" style={styles.flex}>
            {formatClock(slot.startAt)} ~ {formatClock(slot.endAt)} · {SLOT_KINDS[slot.kind].label}
          </ThemedText>
          {isHost && !completed && (
            <Pressable
              onPress={() => props.onDelete(slot)}
              style={({ pressed }) => pressed && { opacity: 0.5 }}>
              <ThemedText type="small" themeColor="textSecondary">
                삭제
              </ThemedText>
            </Pressable>
          )}
        </View>

        {/* 확정된 장소 */}
        {slot.confirmed && (
          <View style={styles.confirmed}>
            <ThemedText type="small" style={styles.white}>
              ✅ 확정
            </ThemedText>
            <ThemedText style={styles.white}>{slot.confirmed.name}</ThemedText>
            <ThemedText type="small" style={styles.whiteSoft}>
              {slot.confirmed.address}
            </ThemedText>
            <View style={styles.titleRow}>
              <Pressable
                onPress={() => openMap(slot.confirmed!)}
                style={({ pressed }) => [styles.whiteButton, pressed && { opacity: 0.7 }]}>
                <ThemedText type="small" style={styles.blue}>
                  🗺️ 지도 앱에서 열기
                </ThemedText>
              </Pressable>
              {isHost && !completed && (
                <Pressable
                  onPress={() => props.onConfirm(slot, null)}
                  style={({ pressed }) => pressed && { opacity: 0.5 }}>
                  <ThemedText type="small" style={[styles.white, styles.underline]}>
                    확정 취소
                  </ThemedText>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* 각자 고른 곳: 모든 참여자를 보여 주고, 아직 안 고른 사람은 "고르는 중" */}
        <View style={[styles.picks, { backgroundColor: theme.backgroundElement }]}>
          {participants.map((person) => {
            const pick = slotPicks.find((p) => p.participantId === person.id);
            return (
              <ThemedText key={person.id} type="small">
                <ThemedText type="smallBold">{person.nickname}</ThemedText>
                {person.id === myId ? ' (나)' : ''}: {pick ? pick.place.name : '고르는 중…'}
              </ThemedText>
            );
          })}
        </View>

        {/* 좌우로 넘기는 장소 카드 */}
        {slot.confirmed && !showCards ? (
          !completed && (
            <Pressable onPress={() => setShowCards(true)}>
              <ThemedText type="small" style={styles.add}>
                다른 곳 보기
              </ThemedText>
            </Pressable>
          )
        ) : places === 'loading' ? (
          <ActivityIndicator />
        ) : typeof places === 'string' ? (
          <ThemedText type="small" themeColor="textSecondary">
            {places}
          </ThemedText>
        ) : cardPlaces.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            이 지역에서 맞는 장소를 찾지 못했어요.
          </ThemedText>
        ) : (
          !completed && (
            <PlaceCarousel
              places={cardPlaces}
              myPickId={myPick?.place.id ?? null}
              pickers={pickers}
              confirmedId={slot.confirmed?.id ?? null}
              canConfirm={isHost}
              onPick={(place) => props.onPick(slot, place)}
              onConfirm={(place) => props.onConfirm(slot, summarize(place))}
            />
          )
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rail: { width: 24, alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, marginTop: 3 },
  dashes: { flex: 1, overflow: 'hidden', alignItems: 'center', paddingTop: 4, gap: 4 },
  dash: { width: 2, height: 4, opacity: 0.5 },
  body: { flex: 1, paddingLeft: Spacing.two },
  emptyBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 24, // 빈 시간 점 사이 간격 (일정을 넣기 전엔 촘촘하게)
    paddingTop: 1,
  },
  travelBody: { paddingVertical: Spacing.two },
  slotBody: { gap: Spacing.two, paddingBottom: Spacing.four },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  add: { color: BLUE, fontWeight: 700 },
  confirmed: { backgroundColor: BLUE, borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  white: { color: '#ffffff', fontWeight: 700 },
  whiteSoft: { color: '#ffffffcc' },
  blue: { color: BLUE, fontWeight: 700 },
  underline: { textDecorationLine: 'underline' },
  whiteButton: {
    flex: 1,
    marginTop: Spacing.one,
    paddingVertical: Spacing.two,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
  },
  picks: { borderRadius: 12, padding: Spacing.two, gap: Spacing.half },
});
