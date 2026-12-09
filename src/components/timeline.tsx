// 점선 타임라인이에요. 만나는 시간부터 1시간 간격 점이 위에서 아래로 이어져요.
//  - 빈 점: "＋ 일정 넣기"를 누르면 밥/카페/놀거리를 정할 수 있어요.
//  - 일정 칸: 좌우로 넘기는 장소 카드 + 각자 고른 장소 + 확정
//  - 일정 사이: 🚶/🚇 이동 시간 (대략)
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  type GestureResponderEvent,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { PlaceCarousel } from '@/components/place-carousel';
import { ThemedText } from '@/components/themed-text';
import { SLOT_KINDS, tastesForKind } from '@/constants/slot-kinds';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Pick, PlaceSummary, Slot } from '@/types/plan';
import type { Place } from '@/types/place';
import type { TasteId } from '@/types/session';
import { searchByQuery, searchPlaces } from '@/utils/kakao';
import { googleMapUrl, naverMapUrl, type RoutePoint } from '@/utils/map-links';
import { openKakaoRoute } from '@/utils/open-route';
import { chooseOne } from '@/utils/dialog';
import { openSafeUrl } from '@/utils/safe-url';
import type { Participant } from '@/utils/participants';
import {
  isNote,
  NOTE_MAX,
  noteFromSummary,
  noteToPlace,
  summarize,
  summaryToPlace,
} from '@/utils/plan';
import { estimateTravel, formatTravel, type TravelEstimate } from '@/utils/travel';
import {
  formatClock,
  formatDuration,
  pointCount,
  pointIndex,
  pointTime,
  slotSteps,
  STEPS_PER_HOUR,
} from '@/utils/timeline';

const GREEN = '#2DB84C'; // 도보 이동 구간 점선 색

// 직접 적기 입력칸 예시 글 (칸 종류별)
const NOTE_EXAMPLES = { meal: '치킨 시켜 먹기', cafe: '집에서 커피', play: '보드게임' } as const;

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
  onResize: (slot: Slot, steps: number) => void; // 손잡이를 끌어서 길이를 바꿨을 때 (steps = 30분 칸 수)
  onEditTime: (slot: Slot) => void; // 시간 글자를 눌렀을 때 → 길이 바꾸기 창
  maxStepsFor: (slot: Slot) => number; // 이 일정이 늘어날 수 있는 최대 칸 수
};

export function Timeline(props: TimelineProps) {
  const { meetAt, slots, picks, myId, completed, extraHours } = props;
  const count = pointCount(meetAt, slots, completed, extraHours);

  // 이 칸의 장소: 확정된 장소 → 없으면 내가 고른 장소 → 없으면 모름(null). 좌표가 있어야 해요.
  function placeOf(slot: Slot): RoutePoint | null {
    const mine = picks.find((p) => p.slotId === slot.id && p.participantId === myId);
    const place = slot.confirmed?.coords ? slot.confirmed : mine?.place;
    return place?.coords ? { name: place.name, ...place.coords } : null;
  }

  // 일정 사이 이동 시간을 먼저 계산해 둬요. (두 곳 위치를 다 알 때만) 이름표 = 도착하는 칸 id
  const items = layoutRows(meetAt, slots, count, completed);
  const travels: Record<string, Leg> = {};
  for (const item of items) {
    if (item.type !== 'travel') continue;
    const from = placeOf(item.from);
    const to = placeOf(item.to);
    if (from && to) travels[item.to.id] = { from, to, estimate: estimateTravel(from, to) };
  }

  // 위에서 아래로 줄(row)을 하나씩 그려요. 순서 계산은 아래 layoutRows 함수가 해요.
  return (
    <View>
      {items.map((item) => {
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
          const travel = travels[item.to.id];
          if (!travel) return null;
          return <TravelRow key={`t${item.to.id}`} leg={travel} />;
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

// completed(일정 완료)면 일정 사이의 빈 시간 점은 빼고, 일정끼리 바로 붙여서 보여 줘요.
function layoutRows(meetAt: Date, slots: Slot[], count: number, completed: boolean): RowItem[] {
  const items: RowItem[] = [];
  let previous: Slot | null = null; // 바로 앞 일정 칸
  let i = 0;
  while (i < count) {
    const slot = slots.find((s) => pointIndex(meetAt, s.startAt) === i);
    if (!slot) {
      // 빈 점은 정각(2칸마다)에만 보여 줘요. 단, 30분에 끝난 일정 바로 뒤에는 그 자리에도 하나 보여 줘요.
      const onHour = i % STEPS_PER_HOUR === 0;
      const rightAfterSlot = previous !== null && pointIndex(meetAt, previous.endAt) === i;
      if ((!completed && (onHour || rightAfterSlot)) || i === 0)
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
// ⚠️ 예전엔 막대 60개의 높이(약 480px)만큼 줄이 길어지는 문제가 있었어요. 그래서 absolute로 바꿨어요.
// color: 점선 색 (안 주면 회색). 도보 구간은 초록색이에요.
function Rail({ dot, filled, color }: { dot: boolean; filled?: boolean; color?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.rail}>
      {dot && (
        <View
          style={[
            styles.dot,
            { borderColor: filled ? theme.accent : theme.textSecondary },
            filled && { backgroundColor: theme.accent },
          ]}
        />
      )}
      <View style={[styles.dashes, dot && styles.dashesBelowDot]}>
        {Array.from({ length: 60 }, (_, k) => (
          <View
            key={k}
            style={[
              styles.dash,
              { backgroundColor: color ?? theme.textSecondary },
              color !== undefined && styles.dashStrong,
            ]}
          />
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
  const theme = useTheme();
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
            <ThemedText type="small" style={[styles.add, { color: theme.accent }]}>
              ＋ 일정 넣기
            </ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// 일정 사이 이동 시간 줄. 도보는 "사이에 낀" 느낌으로 아주 얇게 + 초록 점선, 대중교통은 회색으로 조금 더 넓게.
// 이동 구간 하나: 어디서 → 어디로, 대략 몇 분
type Leg = { from: RoutePoint; to: RoutePoint; estimate: TravelEstimate };

// 누르면 카카오맵에서 이 구간 길찾기가 열려요. (도보면 도보, 멀면 대중교통으로)
function TravelRow({ leg }: { leg: Leg }) {
  const walk = leg.estimate.mode === 'walk';
  return (
    <View style={styles.row}>
      <Rail dot={false} color={walk ? GREEN : undefined} />
      <Pressable
        onPress={() => openKakaoRoute([leg.from, leg.to], walk ? 'foot' : 'publictransit')}
        style={({ pressed }) => [
          styles.body,
          walk ? styles.walkBody : styles.travelBody,
          pressed && { opacity: 0.5 },
        ]}>
        <ThemedText
          type="small"
          themeColor="textSecondary"
          style={walk ? styles.walkText : undefined}>
          {formatTravel(leg.estimate)} · 길찾기 ›
        </ThemedText>
      </Pressable>
    </View>
  );
}

// ── 일정 칸 하나 ──
function SlotBlock({ slot, ...props }: TimelineProps & { slot: Slot }) {
  const theme = useTheme();
  const { area, tastes, picks, participants, myId, isHost, completed } = props;
  const [places, setPlaces] = useState<'loading' | string | Place[]>('loading');
  // "다른 곳 보기"를 눌렀는지. 확정되면 카드 줄은 기본으로 접혀요. (확정 전엔 항상 보여요)
  const [expanded, setExpanded] = useState(false);
  const showCards = slot.confirmed === null || expanded;
  // 직접 검색: query = 검색창 글자, found = 검색 결과 (null이면 추천 목록을 보여 줘요)
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<null | 'loading' | string | Place[]>(null);
  // 직접 적기 입력칸 글자
  const [note, setNote] = useState('');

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

  // 길이를 바꿀 수 있는지: 방장이고, 일정 완료 전일 때
  const canResize = isHost && !completed;
  // 손잡이를 끄는 중인지 (끄는 동안 칸 테두리를 주인공 색으로)
  const [stretching, setStretching] = useState(false);

  // 확정되고 카드를 접어 둔 상태 = 짧게 보여 주기
  const compact = slot.confirmed !== null && !showCards;

  // 이 칸에서 각자 고른 것
  const slotPicks = picks.filter((p) => p.slotId === slot.id);
  const nickname = (id: string) => participants.find((p) => p.id === id)?.nickname ?? '?';
  const myPick = slotPicks.find((p) => p.participantId === myId) ?? null;
  // 장소 id → 고른 사람 닉네임들
  const pickers: Record<string, string[]> = {};
  for (const p of slotPicks) (pickers[p.place.id] ??= []).push(nickname(p.participantId));

  // 카드에 보여 줄 목록: 직접 검색한 결과가 있으면 그것, 없으면 추천 목록
  const shown = found ?? places;
  // 카드 순서: ① 확정된 곳 → ② 누군가 고른 곳 (많이 고른 순) → ③ 나머지 추천·검색 결과
  // 상대가 뒤쪽 카드나 직접 검색으로 고른 곳도 맨 앞에서 바로 찾을 수 있게요.
  const listed = Array.isArray(shown) ? shown : [];
  const chosen: Place[] = [];
  const chosenSummaries = [slot.confirmed, ...slotPicks.map((p) => p.place)];
  for (const summary of chosenSummaries) {
    if (!summary || chosen.some((c) => c.id === summary.id)) continue; // 같은 곳은 한 장만
    // 지금 목록에 있는 카드면 그걸 쓰고, 없으면(다른 검색으로 고른 곳) 저장된 요약으로 카드를 만들어요
    chosen.push(
      listed.find((place) => place.id === summary.id) ??
        (isNote(summary.id)
          ? noteFromSummary(summary, searchTastes[0])
          : summaryToPlace(summary, searchTastes[0])),
    );
  }
  // 확정된 곳은 맨 앞에 그대로 두고, 나머지 고른 곳은 고른 사람이 많은 순서로
  const confirmedCard = slot.confirmed ? chosen.slice(0, 1) : [];
  const pickedCards = chosen
    .slice(confirmedCard.length)
    .sort((a, b) => (pickers[b.id]?.length ?? 0) - (pickers[a.id]?.length ?? 0));
  const cardPlaces = [
    ...confirmedCard,
    ...pickedCards,
    ...listed.filter((place) => !chosen.some((c) => c.id === place.id)),
  ];

  // "✏️ 직접 적기": 적은 글자를 내 선택으로 바로 골라요. 그러면 다른 사람에게도 카드로 보여요.
  function addNote() {
    if (note.trim().length === 0) return;
    props.onPick(slot, noteToPlace(note, searchTastes[0]));
    setNote('');
  }

  // 검색창에서 "검색"(엔터)을 눌렀을 때
  async function runSearch() {
    if (query.trim().length === 0) return;
    setFound('loading');
    try {
      // 이 칸 종류의 첫 번째 취향으로 표시해요 (예: 밥 칸이면 한식)
      setFound(await searchByQuery(area, query, searchTastes[0]));
    } catch (error) {
      console.warn('직접 검색 실패:', error);
      const detail =
        __DEV__ && error instanceof Error
          ? `
(${error.message})`
          : '';
      setFound(`검색하지 못했어요.${detail}`);
    }
  }

  // 검색 지우고 추천 목록으로 돌아가기
  function clearSearch() {
    setQuery('');
    setFound(null);
  }

  function openMap(place: PlaceSummary) {
    const asPlace = { name: place.name, address: place.address } as Place;
    // openSafeUrl: https 주소만 열어요 (다른 사람이 저장한 주소라서 안전 확인)
    chooseOne(`어느 지도에서 열까요? (${place.name})`, [
      { text: '카카오맵', onPress: () => openSafeUrl(place.url) },
      { text: '네이버지도', onPress: () => openSafeUrl(naverMapUrl(asPlace)) },
      { text: '구글지도', onPress: () => openSafeUrl(googleMapUrl(asPlace)) },
    ]);
  }

  return (
    <View style={styles.row}>
      <Rail dot filled />
      {/* 확정되고 카드를 접어 둔 칸은 아래 여백을 더 줄여서 촘촘하게 보여요 */}
      <View
        style={[
          styles.body,
          styles.slotBody,
          compact && styles.slotCompact,
          styles.slotCard,
          { backgroundColor: theme.backgroundElement },
          stretching && { borderColor: theme.accent },
        ]}>
        {/* 제목 줄: 13:00 ~ 15:00 · 🎉 놀거리 [삭제]. 방장은 시간을 눌러서 길이를 바꿀 수 있어요 */}
        <View style={styles.titleRow}>
          <Pressable
            onPress={() => props.onEditTime(slot)}
            disabled={!canResize}
            style={({ pressed }) => [styles.flex, pressed && { opacity: 0.5 }]}>
            <ThemedText type="smallBold">
              {formatClock(slot.startAt)} ~ {formatClock(slot.endAt)} ·{' '}
              {SLOT_KINDS[slot.kind].label}
              {canResize && (
                <ThemedText type="small" themeColor="textSecondary">
                  {'  '}✎ {formatDuration(slotSteps(slot))}
                </ThemedText>
              )}
            </ThemedText>
          </Pressable>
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
          <View style={[styles.confirmed, { backgroundColor: theme.accent }]}>
            <ThemedText type="small" style={styles.white}>
              ✅ 확정
            </ThemedText>
            <ThemedText style={styles.white}>{slot.confirmed.name}</ThemedText>
            {slot.confirmed.address !== '' && (
              <ThemedText type="small" style={styles.whiteSoft}>
                {slot.confirmed.address}
              </ThemedText>
            )}
            <View style={styles.titleRow}>
              {/* 직접 적은 항목은 지도 위치가 없어서 지도 버튼을 숨겨요 */}
              {!isNote(slot.confirmed.id) && (
                <Pressable
                  onPress={() => openMap(slot.confirmed!)}
                  style={({ pressed }) => [styles.whiteButton, pressed && { opacity: 0.7 }]}>
                  <ThemedText type="small" style={[styles.blue, { color: theme.accent }]}>
                    🗺️ 지도 앱에서 열기
                  </ThemedText>
                </Pressable>
              )}
              {isNote(slot.confirmed.id) && <View style={styles.flex} />}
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

        {/* 각자 고른 곳: 모든 참여자를 보여 주고, 아직 안 고른 사람은 "고르는 중". 확정 후 접힌 칸에선 숨겨요 */}
        {!compact && (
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
        )}

        {/* 좌우로 넘기는 장소 카드 */}
        {slot.confirmed && !showCards ? (
          !completed && (
            <Pressable onPress={() => setExpanded(true)}>
              <ThemedText type="small" style={[styles.add, { color: theme.accent }]}>
                다른 곳 보기
              </ThemedText>
            </Pressable>
          )
        ) : completed ? null : (
          <View style={styles.cardArea}>
            {/* 직접 검색창: 가고 싶은 가게 이름이나 메뉴를 입력하고 엔터(검색) */}
            <View style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={runSearch} // 키보드의 "검색" 버튼을 누르면 실행
                returnKeyType="search"
                placeholder={`🔎 직접 찾기 (예: 스타벅스, 이자카야)`}
                placeholderTextColor={theme.textSecondary}
                style={[styles.searchInput, { color: theme.text }]}
              />
              {(query.length > 0 || found !== null) && (
                <Pressable onPress={clearSearch} hitSlop={8}>
                  <ThemedText type="small" themeColor="textSecondary">
                    ✕
                  </ThemedText>
                </Pressable>
              )}
            </View>
            {found !== null && found !== 'loading' && typeof found !== 'string' && (
              <ThemedText type="small" themeColor="textSecondary">
                ‘{query}’ 검색 결과 {found.length}곳 · ✕를 누르면 추천으로 돌아가요
              </ThemedText>
            )}
            {/* 직접 적기: 지도에 없는 곳에서 만날 때, 뭘 먹을지·할지를 글로 적어요 */}
            <View style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
              <TextInput
                value={note}
                onChangeText={setNote}
                onSubmitEditing={addNote}
                returnKeyType="done"
                maxLength={NOTE_MAX}
                placeholder={`✏️ 직접 적기 (예: ${NOTE_EXAMPLES[slot.kind]})`}
                placeholderTextColor={theme.textSecondary}
                style={[styles.searchInput, { color: theme.text }]}
              />
              {note.trim().length > 0 && (
                <Pressable onPress={addNote} hitSlop={8}>
                  <ThemedText type="small" style={[styles.add, { color: theme.accent }]}>
                    추가
                  </ThemedText>
                </Pressable>
              )}
            </View>
            <CardList
              shown={shown}
              cardPlaces={cardPlaces}
              emptyText={
                found !== null
                  ? '검색 결과가 없어요. 위의 ✏️ 직접 적기로 적어 보세요.'
                  : '이 지역에서 맞는 장소를 찾지 못했어요. 위의 ✏️ 직접 적기로 적어 보세요.'
              }>
              <PlaceCarousel
                places={cardPlaces}
                myPickId={myPick?.place.id ?? null}
                pickers={pickers}
                confirmedId={slot.confirmed?.id ?? null}
                canConfirm={isHost}
                onPick={(place) => props.onPick(slot, place)}
                onConfirm={(place) => {
                  // 다른 곳으로 바꿔서 확정하면, 펼쳐 둔 카드 줄을 다시 접어요
                  setExpanded(false);
                  props.onConfirm(slot, summarize(place));
                }}
              />
            </CardList>
          </View>
        )}

        {/* 칸 아래쪽: 일정 길이만큼 칸이 길어져요. 방장은 손잡이를 끌어서 칸을 쭉 늘리고 줄여요 */}
        <TimeStretch
          slot={slot}
          canResize={canResize}
          onDragChange={setStretching}
          maxSteps={canResize ? props.maxStepsFor(slot) : slotSteps(slot)}
          onResize={(steps) => props.onResize(slot, steps)}
        />
      </View>
    </View>
  );
}

// ── 일정 칸 늘리기 ──
// 일정 칸 아래쪽에 "늘어나는 빈 공간"을 둬서, 길이가 길수록 칸 자체가 길어져요. (30분마다 PX_PER_STEP 픽셀)
// 손잡이를 끌면 칸이 손가락을 따라 "쭉" 늘어나거나 줄어들고(스프링 애니메이션),
// 손을 떼면 그 길이로 저장해요.
const PX_PER_STEP = 18;

function TimeStretch({
  slot,
  canResize,
  maxSteps,
  onResize,
  onDragChange,
}: {
  slot: Slot;
  canResize: boolean;
  maxSteps: number;
  onResize: (steps: number) => void;
  onDragChange: (dragging: boolean) => void;
}) {
  const theme = useTheme();
  const start = slotSteps(slot); // 지금 저장된 길이 (30분 칸 수)
  const [preview, setPreview] = useState<number | null>(null); // 끄는 중인 길이 (안 끌면 null)
  // 끌기 시작한 손가락 높이. 화면을 다시 그릴 필요가 없는 값이라 ref에 넣어요 (바로 읽을 수 있어요)
  const originY = useRef(0);
  const steps = preview ?? start; // 화면에 보여 줄 길이
  const dragging = preview !== null;

  // 막대 높이를 애니메이션 값으로 들고 있어요. 길이가 바뀌면 스프링처럼 통통 튀며 따라가요.
  // 1시간(2칸)까지는 기본 크기, 그보다 길면 30분마다 PX_PER_STEP만큼 칸이 더 길어져요.
  const extra = (n: number) => Math.max(0, n - STEPS_PER_HOUR) * PX_PER_STEP;
  const [height] = useState(() => new Animated.Value(extra(start)));
  useEffect(() => {
    Animated.spring(height, {
      toValue: extra(steps),
      friction: 7, // 작을수록 더 출렁여요
      tension: 140, // 클수록 더 빨리 따라와요
      useNativeDriver: false, // 높이(height)는 네이티브 애니메이션이 안 돼서 false
    }).start();
  }, [height, steps]);

  // 손가락이 움직인 거리 → 새 길이. 1칸(30분) ~ maxSteps 사이로 제한해요.
  const stepsFor = (pageY: number) =>
    Math.max(1, Math.min(maxSteps, start + Math.round((pageY - originY.current) / PX_PER_STEP)));

  // 리액트 네이티브의 "터치 담당자(responder)" 기능: 손잡이가 터치를 맡겠다고 손을 들면,
  // 손가락이 움직일 때마다 onResponderMove가 불려요. 화면 스크롤에 터치를 뺏기지 않게 막아 둬요.
  const touch = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponderCapture: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      originY.current = e.nativeEvent.pageY;
      setPreview(start);
      onDragChange(true);
    },
    onResponderMove: (e: GestureResponderEvent) => setPreview(stepsFor(e.nativeEvent.pageY)),
    onResponderRelease: (e: GestureResponderEvent) => {
      setPreview(null);
      onDragChange(false);
      onResize(stepsFor(e.nativeEvent.pageY));
    },
    onResponderTerminate: () => {
      setPreview(null);
      onDragChange(false);
    },
  };

  return (
    <View>
      {/* 늘어나는 빈 공간: 이 높이가 스프링처럼 변하면서 일정 칸 전체가 쭉 늘어나요 */}
      <Animated.View style={{ height }} />
      {/* 칸 맨 아래 오른쪽: 끝나는 시각과 길이 */}
      <ThemedText
        type="small"
        style={[styles.endLabel, { color: theme.accent }, dragging && styles.endLabelDragging]}>
        ~{formatClock(pointTime(slot.startAt, steps))}까지 · {formatDuration(steps)}
      </ThemedText>

      {canResize && (
        <View {...touch} accessibilityLabel="끌어서 일정 길이 바꾸기" style={styles.handle}>
          <View
            style={[
              styles.grip,
              { backgroundColor: dragging ? theme.accent : theme.backgroundSelected },
            ]}
          />
        </View>
      )}
    </View>
  );
}

// 카드 목록 상태별 표시: 불러오는 중 / 오류 / 비어 있음 / 카드(children)
function CardList({
  shown,
  cardPlaces,
  emptyText,
  children,
}: {
  shown: 'loading' | string | Place[];
  cardPlaces: Place[];
  emptyText: string;
  children: React.ReactNode;
}) {
  // 위에 보여 줄 상태 글: 불러오는 중이면 빙글빙글, 오류면 오류 글, 찾은 게 없으면 안내 글
  const status =
    shown === 'loading' ? (
      <ActivityIndicator />
    ) : typeof shown === 'string' || shown.length === 0 ? (
      <ThemedText type="small" themeColor="textSecondary">
        {typeof shown === 'string' ? shown : emptyText}
      </ThemedText>
    ) : null;
  // 직접 적은 카드가 있으면 검색이 실패해도 카드는 보여 줘요
  return (
    <>
      {status}
      {cardPlaces.length > 0 && children}
    </>
  );
}

const styles = StyleSheet.create({
  cardArea: { gap: Spacing.two },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: Spacing.two,
    gap: Spacing.two,
  },
  searchInput: { flex: 1, height: 38, fontSize: 15 },
  row: { flexDirection: 'row' },
  rail: { width: 24, alignItems: 'center' },
  // 점선은 "겹쳐 그리기"(absolute)로 줄 높이만큼만 채워요. 점선 때문에 줄이 길어지지 않게요.
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, marginTop: 3 },
  dashes: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    alignItems: 'center',
    gap: 4,
  },
  dashesBelowDot: { top: 21 }, // 점(14) + 위 여백(3) + 간격(4) 아래부터
  dash: { width: 2, height: 4, opacity: 0.5 },
  dashStrong: { opacity: 1 }, // 색이 있는 점선(도보)은 진하게
  body: { flex: 1, paddingLeft: Spacing.two },
  emptyBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 24, // 빈 시간 점 사이 간격 (일정을 넣기 전엔 촘촘하게)
    paddingTop: 1,
  },
  travelBody: { paddingVertical: 0 },
  walkBody: { paddingVertical: 0 }, // 도보는 여백 없이 "사이에 낀" 느낌으로
  walkText: { fontSize: 11, lineHeight: 14, color: GREEN },
  slotBody: { gap: Spacing.one, paddingBottom: Spacing.two },
  slotCompact: { paddingBottom: 0, gap: Spacing.half },
  // 일정 칸 = 카드 (배경색은 테마에서)
  slotCard: {
    marginLeft: Spacing.two,
    marginBottom: Spacing.two,
    padding: Spacing.two,
    paddingLeft: Spacing.two,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  endLabel: { alignSelf: 'flex-end', fontSize: 12 },
  endLabelDragging: { fontSize: 15, fontWeight: 800 },
  handle: {
    alignItems: 'center',
    paddingTop: Spacing.one,
    paddingBottom: 2,
    cursor: 'ns-resize', // 웹: 마우스를 올리면 위아래 화살표
    userSelect: 'none', // 웹: 끌 때 글자가 선택되지 않게
  },
  grip: { width: 40, height: 5, borderRadius: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  add: { fontWeight: 700 }, // 색은 테마 색
  confirmed: { borderRadius: 18, padding: Spacing.three, gap: Spacing.one },
  whiteButton: {
    flex: 1,
    marginTop: Spacing.one,
    paddingVertical: Spacing.two,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
  },
  white: { color: '#ffffff', fontWeight: 700 },
  whiteSoft: { color: '#ffffffcc' },
  blue: { fontWeight: 700 },
  underline: { textDecorationLine: 'underline' },
  picks: { borderRadius: 12, padding: Spacing.two, gap: Spacing.half },
});
