// 점선 타임라인이에요. 만나는 시간부터 시간 점이 위에서 아래로 이어져요.
//  - 빈 점: "＋ 일정 넣기"를 누르면 밥/카페/놀거리를 정할 수 있어요.
//  - 일정 카드: ① 시간·종류 → ② 확정된 장소 또는 각자 고른 장소 → ③ 좌우로 넘기는 장소 카드 순서예요.
//  - 일정 사이: 🚶/🚇 이동 시간 (대략)
//
// 🎨 왼쪽 기둥(레일) 읽는 법
//  - 회색 동글 점선: 비어 있는 시간      - 주인공 색 선: 일정이 있는 시간
//  - 초록 점선: 걸어서 가는 길          - 회색 긴 점선: 대중교통으로 가는 길
//  - 일정 점: 속이 빈 동그라미 = 아직 고르는 중 / ✓ 동그라미 = 확정
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  type GestureResponderEvent,
  Pressable,
  type StyleProp,
  StyleSheet,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';

import { PlaceCarousel } from '@/components/place-carousel';
import { ThemedText } from '@/components/themed-text';
import { alpha, Button, PressableScale, softShadow } from '@/components/ui-kit';
import { SLOT_KINDS, tastesForKind } from '@/constants/slot-kinds';
import { Motion, NATIVE_DRIVER, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import type { Pick, PlaceSummary, Slot } from '@/types/plan';
import type { Place } from '@/types/place';
import type { TasteId } from '@/types/session';
import { googleQuery, googleRank } from '@/utils/google-rank';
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

// 직접 적기 입력칸 예시 글 (일정 종류별). 지도에 없는 "할 일"을 떠올리기 쉽게요.
const NOTE_EXAMPLES = {
  meal: '치킨 시켜 먹기',
  cafe: '집에서 커피',
  bar: '편의점 맥주',
  play: '한강 산책',
} as const;

// ── 크기 규칙 ── 레일(왼쪽 기둥)의 점과 카드의 시간 글자가 같은 높이에 오도록 숫자를 맞춰 뒀어요.
const RAIL_W = 24; // 왼쪽 기둥 너비
const ROW_H = 44; // 빈 시간 점 한 줄 높이 (손가락으로 누르기 좋은 최소 크기 44)
const POINT_DOT = 10; // 빈 시간 점 크기
const SLOT_DOT = 18; // 일정 점 크기
const CARD_BORDER = 1.5; // 일정 카드 테두리 두께
const CARD_PAD = Spacing.three; // 일정 카드 안쪽 여백 (16)
const CARD_GAP = Spacing.two; // 일정 카드 아래 여백
const HEADER_H = 28; // 일정 카드 맨 윗줄(시간·종류) 높이
// 일정 점의 가운데 높이 = 카드 테두리 + 안쪽 여백 + 윗줄 높이의 절반 → 점이 시간 글자 옆에 와요
const SLOT_DOT_CENTER = CARD_BORDER + CARD_PAD + HEADER_H / 2;
const DASH_COUNT = 24; // 점선 토막 개수 (한 줄을 채우고도 남을 만큼)

// 같은 검색을 여러 번 하지 않게, 검색 결과를 잠깐 기억해 두는 곳 (앱을 끄면 사라져요)
// Map: "이름표 → 값" 모음. 이름표는 "지역|취향들" 이에요.
const searchCache = new Map<string, Promise<Place[]>>();
function cachedSearch(area: string, tastes: TasteId[]): Promise<Place[]> {
  const key = `${area}|${tastes.join(',')}`;
  let promise = searchCache.get(key);
  if (!promise) {
    // 카카오로 후보 15곳만 찾아요. 구글 평점은 "⭐ 구글 평점순으로 보기"를 눌렀을 때만 불러요.
    // (예전엔 여기서 구글도 자동으로 불렀는데, 한 달 900번 한도를 아끼려고 버튼으로 바꿨어요)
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
  // 맨 첫 점 옆 표시. 기본은 "만나는 시간". 몇 박 며칠의 2일차부터는 null(표시 없음)
  startLabel?: string | null;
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
              startLabel={props.startLabel === undefined ? '만나는 시간' : props.startLabel}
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

// ── 왼쪽 기둥(레일)의 점선 ──
// 작은 점·막대를 세로로 여러 개 쌓아서 점선처럼 보이게 해요. 넘치는 건 overflow: hidden으로 잘라요.
// ⚠️ 예전엔 막대 높이만큼 줄이 길어지는 문제가 있었어요. 그래서 점선은 absolute(겹쳐 그리기)로 그려요.
// line: free(빈 시간, 동글동글 회색) / walk(걷기, 초록 점선) / transit(대중교통, 회색 점선)
// align: 넘칠 때 점선을 어느 쪽에 붙일지 (start = 위, center = 가운데, end = 아래)
type Line = 'free' | 'walk' | 'transit';
const ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end' } as const;

function Dashes({
  line,
  align = 'center',
  style,
}: {
  line: Line;
  align?: keyof typeof ALIGN;
  style: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const free = line === 'free';
  return (
    <View
      style={[
        styles.dashes,
        free ? styles.freeGap : styles.dashGap,
        { justifyContent: ALIGN[align] },
        style,
      ]}>
      {Array.from({ length: DASH_COUNT }, (_, k) => (
        <View
          key={k}
          style={[
            free ? styles.freeDot : styles.dash,
            { backgroundColor: line === 'walk' ? theme.success : theme.textSecondary },
            line !== 'walk' && (free ? styles.faint : styles.half),
          ]}
        />
      ))}
    </View>
  );
}

// ── 빈 시간 점 ── "20:00  [＋ 일정 넣기]". 맨 첫 점에는 "만나는 시간" 표시가 붙어요.
// 시간 바로 옆에 버튼을 둬서 "몇 시에 넣는지" 헷갈리지 않게 했어요.
function EmptyPoint({
  time,
  isFirst,
  startLabel,
  canAdd,
  onAdd,
}: {
  time: Date;
  isFirst: boolean;
  startLabel: string | null;
  canAdd: boolean;
  onAdd: () => void;
}) {
  const theme = useTheme();
  const clock = formatClock(time);
  return (
    <View style={[styles.row, styles.pointRow]}>
      <View style={[styles.rail, styles.railCenter]}>
        {/* 맨 첫 점(만나는 시간)은 점 아래로만 선을 그려요. 위로 삐져나오지 않게요 */}
        <Dashes
          line="free"
          align={isFirst ? 'start' : 'center'}
          style={isFirst ? styles.fromCenter : styles.fill}
        />
        <View
          style={[
            styles.pointDot,
            isFirst
              ? { backgroundColor: theme.accent, borderColor: theme.accent }
              : { backgroundColor: theme.background, borderColor: alpha(theme.textSecondary, 0.5) },
          ]}
        />
      </View>
      <View style={[styles.body, styles.pointBody]}>
        <ThemedText
          type={isFirst ? 'smallBold' : 'small'}
          themeColor={isFirst ? 'text' : 'textSecondary'}
          style={styles.tabular}>
          {clock}
        </ThemedText>
        {/* 점선 테두리 알약 = "여기 비어 있어요, 채워 보세요". 눈에 띄되 가볍게 */}
        {canAdd && (
          <PressableScale
            onPress={onAdd}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`${clock}에 일정 넣기`}
            style={[styles.addPill, { borderColor: alpha(theme.accent, 0.45) }]}>
            <ThemedText type="small" style={{ color: theme.accentText }}>
              ＋ 일정 넣기
            </ThemedText>
          </PressableScale>
        )}
        {isFirst && startLabel && (
          <View style={[styles.startBadge, { backgroundColor: theme.accentSoft }]}>
            <ThemedText type="caption" style={{ color: theme.accentText }}>
              {startLabel}
            </ThemedText>
          </View>
        )}
      </View>
    </View>
  );
}

// ── 일정 사이 이동 시간 줄 ──
// 도보는 초록 점선 + 초록 글자, 대중교통은 회색. 누르면 카카오맵에서 이 구간 길찾기가 열려요.
// 이동 구간 하나: 어디서 → 어디로, 대략 몇 분
type Leg = { from: RoutePoint; to: RoutePoint; estimate: TravelEstimate };

function TravelRow({ leg }: { leg: Leg }) {
  const theme = useTheme();
  const walk = leg.estimate.mode === 'walk';
  const text = formatTravel(leg.estimate);
  return (
    <View style={[styles.row, styles.travelRow]}>
      <View style={styles.rail}>
        <Dashes line={walk ? 'walk' : 'transit'} style={styles.fill} />
      </View>
      <View style={[styles.body, styles.travelBody]}>
        <PressableScale
          onPress={() => openKakaoRoute([leg.from, leg.to], walk ? 'foot' : 'publictransit')}
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel={`${text}. 카카오맵에서 길찾기`}
          style={[
            styles.travelPill,
            { borderColor: walk ? alpha(theme.success, 0.45) : theme.border },
          ]}>
          <ThemedText
            type="caption"
            style={[styles.tabular, { color: walk ? theme.success : theme.textSecondary }]}>
            {text}
            <ThemedText type="caption" style={{ color: theme.accentText }}>
              {'   '}길찾기 ›
            </ThemedText>
          </ThemedText>
        </PressableScale>
      </View>
    </View>
  );
}

// ── 일정 칸 하나 ──
function SlotBlock({ slot, ...props }: TimelineProps & { slot: Slot }) {
  const theme = useTheme();
  const { meetAt, area, tastes, picks, participants, myId, isHost, completed } = props;
  const [places, setPlaces] = useState<'loading' | string | Place[]>('loading');
  // "다시 불러오기"를 누를 때마다 1씩 늘려요. 이 숫자가 바뀌면 추천 장소를 다시 찾아요.
  const [reloadKey, setReloadKey] = useState(0);
  // "다른 장소 보기"를 눌렀는지. 확정되면 카드 줄은 기본으로 접혀요. (확정 전엔 항상 보여요)
  const [expanded, setExpanded] = useState(false);
  const showCards = slot.confirmed === null || expanded;
  // 직접 검색: query = 검색창 글자, searched = 실제로 검색한 글자, found = 검색 결과 (null이면 추천 목록)
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState('');
  const [found, setFound] = useState<null | 'loading' | string | Place[]>(null);
  // 직접 적기 입력칸 글자
  const [note, setNote] = useState('');
  // 지금 펼쳐 둔 도구: 직접 찾기(search) / 직접 적기(note) / 없음(null). 평소엔 접어 둬서 장소 카드가 돋보여요.
  const [tool, setTool] = useState<'search' | 'note' | null>(null);
  // 움직임 신호 두 개: 내가 방금 확정을 눌렀는지(확정 상자가 톡 나타나요), 내가 고른 횟수(내 동그라미가 통 튀어요)
  const [celebrate, setCelebrate] = useState(false);
  const [pickPulse, setPickPulse] = useState(0);
  // 정렬 방식: 'kakao'(기본, 공짜) / 'google'(버튼을 눌렀을 때만, 구글 횟수를 1번 써요)
  const [sortMode, setSortMode] = useState<'kakao' | 'google'>('kakao');
  // 구글 순으로 줄 세운 목록. for = 어떤 카카오 목록으로 만든 건지 (목록이 바뀌면 다시 받아야 해서요)
  const [ranked, setRanked] = useState<{ for: Place[]; list: Place[] } | null>(null);
  const [ranking, setRanking] = useState(false); // 구글에 물어보는 중
  const [rankNote, setRankNote] = useState<string | null>(null); // 실패했을 때 안내 글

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
        if (alive)
          setPlaces(
            `장소를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 불러와 주세요.${detail}`,
          );
      });
    return () => {
      alive = false;
    };
  }, [area, tastesKey, reloadKey]);

  // 추천 장소 다시 불러오기 (오류가 났을 때 버튼으로)
  function reload() {
    setPlaces('loading');
    setReloadKey((k) => k + 1);
  }

  // 길이를 바꿀 수 있는지: 방장이고, 일정 완료 전일 때
  // 일정 시간·길이 바꾸기: 참여자 누구나 (014 명령문). 완료된 뒤에는 아무도 못 바꿔요.
  const canResize = !completed;
  // 장소 확정·확정 취소: 방장만
  const canDecide = isHost && !completed;
  // 지우기: 방장은 다, 참여자는 아직 확정 안 된 일정만
  const canDelete = canResize && (isHost || slot.confirmed === null);
  // 손잡이를 끄는 중인지 (끄는 동안 카드 테두리를 주인공 색으로 + 살짝 떠 보이게)
  const [stretching, setStretching] = useState(false);

  // 확정되고 카드를 접어 둔 상태 = 짧게 보여 주기
  const compact = slot.confirmed !== null && !showCards;
  // 만나는 시간에 바로 시작하는 일정이면 레일 점 위로 선을 그리지 않아요
  const isFirst = pointIndex(meetAt, slot.startAt) === 0;

  // 이 칸에서 각자 고른 것
  const slotPicks = picks.filter((p) => p.slotId === slot.id);
  const nickname = (id: string) => participants.find((p) => p.id === id)?.nickname ?? '?';
  const myPick = slotPicks.find((p) => p.participantId === myId) ?? null;
  // 장소 id → 고른 사람 닉네임들
  const pickers: Record<string, string[]> = {};
  for (const p of slotPicks) (pickers[p.place.id] ??= []).push(nickname(p.participantId));

  // 확정된 곳과 다른 곳을 고른 사람들 (다른 곳 제안). 확정 상자 아래에 알려 줘요.
  const suggesters = slot.confirmed
    ? slotPicks
        .filter((p) => p.place.id !== slot.confirmed?.id)
        .map((p) => (p.participantId === myId ? '나' : `${nickname(p.participantId)}님`))
    : [];

  // 모두(2명 이상)가 같은 곳을 골랐으면 한 줄로 알려 줘요. 확정만 남았다는 뜻이에요.
  const pickedIds = participants.map(
    (person) => slotPicks.find((p) => p.participantId === person.id)?.place.id ?? null,
  );
  const allSame =
    participants.length >= 2 && pickedIds.every((id) => id !== null && id === pickedIds[0]);
  const matchNote =
    slot.confirmed === null && allSame
      ? canDecide
        ? '모두 같은 곳을 골랐어요. 첫 번째 카드에서 ‘이곳으로 확정’을 눌러 주세요.'
        : '모두 같은 곳을 골랐어요.'
      : null;

  // "⭐ 구글 평점순으로 보기" 버튼을 눌렀을 때
  async function showGoogle() {
    if (!Array.isArray(places) || ranking) return;
    setRankNote(null);
    // 이미 받아 둔 결과가 있으면 구글을 부르지 않고 바로 바꿔요
    if (ranked?.for === places) {
      setSortMode('google');
      return;
    }
    setRanking(true);
    // googleRank 안에도 기억 장소가 있어서, 다른 칸에서 같은 검색을 이미 했다면 공짜로 바로 와요
    const result = await googleRank(googleQuery(area, searchTastes), places);
    setRanking(false);
    if (result) {
      setRanked({ for: places, list: result });
      setSortMode('google');
    } else {
      setRankNote('지금은 구글 평점을 불러올 수 없어요. 카카오 순서로 보여 드릴게요.');
    }
  }

  // 추천 목록: 구글 순으로 보기를 골랐고, 지금 카카오 목록으로 받은 결과가 있으면 그것, 아니면 카카오 순서
  const recommended =
    sortMode === 'google' && ranked !== null && ranked.for === places ? ranked.list : places;
  const googleShown = recommended !== places;
  // 카드에 보여 줄 목록: 직접 검색한 결과가 있으면 그것, 없으면 추천 목록
  const shown = found ?? recommended;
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
    setTool(null); // 다 적었으면 입력칸을 접어요 (내 선택은 위 "누가 골랐는지"에 바로 보여요)
    setPickPulse((n) => n + 1);
  }

  // 검색창에서 "찾기"(또는 엔터)를 눌렀을 때. text = 찾을 글자
  async function runSearch(text: string) {
    if (text.trim().length === 0) return;
    setSearched(text.trim());
    setFound('loading');
    try {
      // 이 칸 종류의 첫 번째 취향으로 표시해요 (예: 밥 칸이면 한식)
      setFound(await searchByQuery(area, text, searchTastes[0]));
    } catch (error) {
      console.warn('직접 검색 실패:', error);
      const detail = __DEV__ && error instanceof Error ? `\n(${error.message})` : '';
      setFound(`검색하지 못했어요. 인터넷 연결을 확인하고 다시 찾아 주세요.${detail}`);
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
    chooseOne(`‘${place.name}’ 어느 지도 앱으로 열까요?`, [
      { text: '카카오맵', onPress: () => openSafeUrl(place.url) },
      { text: '네이버 지도', onPress: () => openSafeUrl(naverMapUrl(asPlace)) },
      { text: '구글 지도', onPress: () => openSafeUrl(googleMapUrl(asPlace)) },
    ]);
  }

  const confirmed = slot.confirmed;
  const range = `${formatClock(slot.startAt)} – ${formatClock(slot.endAt)}`;

  return (
    <View style={styles.row}>
      {/* 왼쪽 기둥: 시간 글자 옆의 점 + 일정 시간만큼 이어지는 주인공 색 선 */}
      <View style={styles.rail}>
        {!isFirst && <Dashes line="free" align="end" style={styles.aboveSlotDot} />}
        <View style={[styles.slotLine, { backgroundColor: alpha(theme.accent, 0.3) }]} />
        <Dashes line="free" align="start" style={styles.belowCard} />
        <View
          style={[
            styles.slotDot,
            {
              borderColor: theme.accent,
              backgroundColor: confirmed ? theme.accent : theme.background,
              boxShadow: `0px 0px 0px 4px ${alpha(theme.accent, 0.16)}`, // 점 둘레의 연한 빛
            },
          ]}>
          {confirmed && (
            <ThemedText style={[styles.dotCheck, { color: theme.onAccent }]}>✓</ThemedText>
          )}
        </View>
      </View>

      <View style={styles.body}>
        <View
          style={[
            styles.slotCard,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: stretching ? theme.accent : theme.border,
            },
            softShadow(theme.shadow, stretching ? 2 : 1),
            canResize && styles.slotCardResizable,
          ]}>
          {/* ① 시간 + 종류. 시간을 눌러 길이를 바꿀 수 있어요 (✎ 표시, 참여자 누구나) */}
          <View style={styles.header}>
            <View style={styles.headerMain}>
              <Pressable
                onPress={() => props.onEditTime(slot)}
                disabled={!canResize}
                hitSlop={8}
                accessibilityRole={canResize ? 'button' : undefined}
                accessibilityLabel={canResize ? `${range}, 시간 바꾸기` : range}
                style={({ pressed }) => [styles.timeButton, pressed && styles.pressed]}>
                <ThemedText type="heading" style={styles.tabular}>
                  {range}
                </ThemedText>
                {canResize && (
                  <ThemedText type="small" style={{ color: theme.accentText }}>
                    ✎
                  </ThemedText>
                )}
              </Pressable>
              <View
                style={[
                  styles.kindChip,
                  { backgroundColor: theme.background, borderColor: theme.border },
                ]}>
                <ThemedText type="smallBold">{SLOT_KINDS[slot.kind].label}</ThemedText>
              </View>
            </View>
            {canDelete && (
              <Pressable
                onPress={() => props.onDelete(slot)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="이 일정 삭제"
                style={({ pressed }) => pressed && styles.pressed}>
                <ThemedText type="small" themeColor="textSecondary">
                  삭제
                </ThemedText>
              </Pressable>
            )}
          </View>

          {/* ② 확정된 장소: 가장 눈에 띄게. 방금 확정했으면 톡 튀어나와요 */}
          {confirmed && (
            <ConfirmedBox
              key={confirmed.id}
              place={confirmed}
              celebrate={celebrate}
              canCancel={canDecide}
              onOpenMap={() => openMap(confirmed)}
              onCancel={() => props.onConfirm(slot, null)}
            />
          )}

          {/* 확정된 곳 말고 다른 곳을 고른 사람이 있으면: 누르면 카드를 펼쳐서 보여 줘요 */}
          {confirmed && suggesters.length > 0 && !completed && (
            <Pressable
              onPress={() => setExpanded(true)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.suggestNote,
                { backgroundColor: theme.accentSoft },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small" style={{ color: theme.accentText }}>
                {suggesters.length === 1 && suggesters[0] === '나'
                  ? '💬 내가 다른 곳을 골랐어요'
                  : `💬 ${suggesters.join(', ')}이 다른 곳을 골랐어요`}
                {isHost ? ' · 보고 바꿔서 확정할 수 있어요' : ''}
              </ThemedText>
            </Pressable>
          )}

          {/* ③ 누가 무엇을 골랐는지. 확정 후 접힌 칸에선 숨겨요 */}
          {!compact && participants.length > 0 && (
            <WhoPicked
              participants={participants}
              slotPicks={slotPicks}
              myId={myId}
              pulse={pickPulse}
              note={matchNote}
            />
          )}

          {/* 확정 뒤에도 다른 장소를 다시 볼 수 있어요 (펼치기 / 접기) */}
          {confirmed && !completed && (
            <Pressable
              onPress={() => setExpanded(!expanded)}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              style={({ pressed }) => [styles.selfStart, pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={{ color: theme.accentText }}>
                {/* 방장은 "다른 장소 보기", 초대받은 사람은 "다른 곳 제안하기" (골라 두면 방장이 봐요) */}
                {expanded
                  ? isHost
                    ? '다른 장소 접기 ▴'
                    : '제안 접기 ▴'
                  : isHost
                    ? '다른 장소 보기 ▾'
                    : '다른 곳 제안하기 ▾'}
              </ThemedText>
            </Pressable>
          )}

          {/* ④ 장소 고르기: 작은 도구 버튼(직접 찾기·적기) + 좌우로 넘기는 장소 카드 */}
          {showCards && !completed && (
            <Reveal animate={expanded} style={styles.cardArea}>
              <View style={styles.tools}>
                <ToolChip
                  label="🔎 직접 찾기"
                  active={tool === 'search'}
                  onPress={() => setTool(tool === 'search' ? null : 'search')}
                />
                <ToolChip
                  label="✏️ 직접 적기"
                  active={tool === 'note'}
                  onPress={() => setTool(tool === 'note' ? null : 'note')}
                />
              </View>

              {/* 직접 찾기: 가게 이름이나 메뉴를 적고 "찾기" (키보드의 검색 버튼도 돼요) */}
              {tool === 'search' && (
                <Reveal animate style={styles.toolBody}>
                  <View style={styles.inputRow}>
                    <View
                      style={[
                        styles.inputBox,
                        { backgroundColor: theme.background, borderColor: theme.border },
                      ]}>
                      <TextInput
                        autoFocus
                        value={query}
                        onChangeText={setQuery}
                        onSubmitEditing={() => runSearch(query)}
                        returnKeyType="search"
                        placeholder="가게 이름이나 메뉴"
                        placeholderTextColor={theme.textSecondary}
                        accessibilityLabel="장소 직접 찾기"
                        style={[styles.input, { color: theme.text }]}
                      />
                      {(query.length > 0 || found !== null) && (
                        <Pressable
                          onPress={clearSearch}
                          hitSlop={12}
                          accessibilityRole="button"
                          accessibilityLabel="검색 지우고 추천 다시 보기">
                          <ThemedText type="small" themeColor="textSecondary">
                            ✕
                          </ThemedText>
                        </Pressable>
                      )}
                    </View>
                    <Button
                      label="찾기"
                      size="sm"
                      variant="soft"
                      onPress={() => runSearch(query)}
                      disabled={query.trim().length === 0}
                      loading={found === 'loading'}
                    />
                  </View>
                </Reveal>
              )}

              {/* 직접 적기: 지도에 없는 곳에서 만날 때, 뭘 먹을지·할지를 글로 적어 내 선택으로 골라요 */}
              {tool === 'note' && (
                <Reveal animate style={styles.toolBody}>
                  <View style={styles.inputRow}>
                    <View
                      style={[
                        styles.inputBox,
                        { backgroundColor: theme.background, borderColor: theme.border },
                      ]}>
                      <TextInput
                        autoFocus
                        value={note}
                        onChangeText={setNote}
                        onSubmitEditing={addNote}
                        returnKeyType="done"
                        maxLength={NOTE_MAX}
                        placeholder={`예: ${NOTE_EXAMPLES[slot.kind]}`}
                        placeholderTextColor={theme.textSecondary}
                        accessibilityLabel="직접 적기"
                        style={[styles.input, { color: theme.text }]}
                      />
                    </View>
                    <Button
                      label="고르기"
                      size="sm"
                      variant="soft"
                      onPress={addNote}
                      disabled={note.trim().length === 0}
                    />
                  </View>
                  <ThemedText type="caption" themeColor="textSecondary">
                    지도에 없는 곳도 적어서 내 선택으로 고를 수 있어요.
                  </ThemedText>
                </Reveal>
              )}

              {/* 지금 검색 결과를 보고 있다는 표시 + 추천으로 돌아가기 */}
              {found !== null && (
                <View style={styles.resultBar}>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    numberOfLines={1}
                    style={styles.flex}>
                    ‘{searched}’ 검색 결과{Array.isArray(found) ? ` ${found.length}곳` : ''}
                  </ThemedText>
                  <Pressable
                    onPress={clearSearch}
                    hitSlop={12}
                    accessibilityRole="button"
                    style={({ pressed }) => pressed && styles.pressed}>
                    <ThemedText type="smallBold" style={{ color: theme.accentText }}>
                      추천 다시 보기
                    </ThemedText>
                  </Pressable>
                </View>
              )}

              {/* ⭐ 구글 평점순 보기: 추천 목록이 2곳 이상일 때만. 누를 때만 구글을 불러요 (횟수 아끼기) */}
              {found === null && Array.isArray(places) && places.length >= 2 && (
                <View style={styles.rankBar}>
                  {googleShown ? (
                    <>
                      <ThemedText
                        type="small"
                        themeColor="textSecondary"
                        numberOfLines={1}
                        style={styles.flex}>
                        ⭐ 구글 평점 높은 순이에요
                      </ThemedText>
                      <Pressable
                        onPress={() => setSortMode('kakao')}
                        hitSlop={12}
                        accessibilityRole="button"
                        style={({ pressed }) => pressed && styles.pressed}>
                        <ThemedText type="smallBold" style={{ color: theme.accentText }}>
                          기본 순서로
                        </ThemedText>
                      </Pressable>
                    </>
                  ) : (
                    <Button
                      label="⭐ 구글 평점순으로 보기"
                      size="sm"
                      variant="outline"
                      onPress={showGoogle}
                      loading={ranking}
                      accessibilityHint="구글 지도 별점이 높은 곳부터 보여 줘요"
                      style={styles.flex}
                    />
                  )}
                </View>
              )}
              {rankNote !== null && found === null && (
                <ThemedText type="caption" themeColor="textSecondary">
                  {rankNote}
                </ThemedText>
              )}

              <CardList
                shown={shown}
                cardPlaces={cardPlaces}
                emptyText={
                  found !== null
                    ? '다른 이름으로 찾거나 ✏️ 직접 적기로 적어 보세요.'
                    : '이 지역에서 맞는 장소를 찾지 못했어요. 🔎 직접 찾기나 ✏️ 직접 적기를 써 보세요.'
                }
                retryLabel={found !== null ? '다시 찾기' : '다시 불러오기'}
                onRetry={found !== null ? () => runSearch(searched) : reload}>
                <PlaceCarousel
                  places={cardPlaces}
                  myPickId={myPick?.place.id ?? null}
                  pickers={pickers}
                  confirmedId={slot.confirmed?.id ?? null}
                  canConfirm={isHost}
                  onPick={(place) => {
                    setPickPulse((n) => n + 1); // 내 동그라미가 통 튀게
                    props.onPick(slot, place);
                  }}
                  onConfirm={(place) => {
                    // 다른 곳으로 바꿔서 확정하면, 펼쳐 둔 카드 줄을 다시 접어요
                    setExpanded(false);
                    setCelebrate(true); // 확정 상자가 나타날 때 톡 튀어나오게
                    props.onConfirm(slot, summarize(place));
                  }}
                />
              </CardList>
            </Reveal>
          )}

          {/* 칸 아래쪽: 일정 길이만큼 칸이 길어져요. 손잡이를 끌어서 칸을 쭉 늘리고 줄여요 (참여자 누구나) */}
          <TimeStretch
            slot={slot}
            canResize={canResize}
            onDragChange={setStretching}
            maxSteps={canResize ? props.maxStepsFor(slot) : slotSteps(slot)}
            onResize={(steps) => props.onResize(slot, steps)}
          />
        </View>
      </View>
    </View>
  );
}

// ── 확정된 장소 상자 ──
// 밝은 바탕 + 주인공 색 테두리라 글자가 또렷해요. celebrate(방금 내가 확정함)면
// 상자가 살짝 작았다가 스프링처럼 커지고, ✓ 동그라미가 한 박자 늦게 톡 튀어나와요.
function ConfirmedBox({
  place,
  celebrate,
  canCancel,
  onOpenMap,
  onCancel,
}: {
  place: PlaceSummary;
  celebrate: boolean;
  canCancel: boolean;
  onOpenMap: () => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  // 0 → 1로 커지는 값 하나로 상자와 ✓를 함께 움직여요. 처음 화면을 열 때는 1(움직임 없음)에서 시작해요.
  const [pop] = useState(() => new Animated.Value(celebrate ? 0 : 1));
  useEffect(() => {
    if (!celebrate) return;
    if (reduced) {
      // "동작 줄이기": 크기 변화 없이 살며시 나타나기만 해요
      Animated.timing(pop, {
        toValue: 1,
        duration: Motion.base,
        useNativeDriver: NATIVE_DRIVER,
      }).start();
      return;
    }
    Animated.spring(pop, {
      toValue: 1,
      friction: 5, // 작을수록 더 통통 튀어요
      tension: 140,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [pop, celebrate, reduced]);

  const opacity = pop.interpolate({
    inputRange: [0, 0.5],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const scale = reduced ? 1 : pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const checkScale = reduced
    ? 1
    : pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.3, 0.3, 1] });
  // 직접 적은 항목은 지도 위치가 없어서 지도 버튼을 숨겨요
  const showMap = !isNote(place.id);

  return (
    <Animated.View
      style={[
        styles.confirmed,
        { backgroundColor: theme.background, borderColor: theme.accent },
        softShadow(theme.shadow, 1),
        { opacity, transform: [{ scale }] },
      ]}>
      <View style={styles.confirmedTop}>
        <Animated.View
          style={[
            styles.checkCircle,
            { backgroundColor: theme.accent, transform: [{ scale: checkScale }] },
          ]}>
          <ThemedText style={[styles.checkText, { color: theme.onAccent }]}>✓</ThemedText>
        </Animated.View>
        <ThemedText type="smallBold" style={{ color: theme.accentText }}>
          확정했어요
        </ThemedText>
      </View>
      <ThemedText type="heading">{place.name}</ThemedText>
      {place.address !== '' && (
        <ThemedText type="small" themeColor="textSecondary">
          {place.address}
        </ThemedText>
      )}
      {(showMap || canCancel) && (
        <View style={styles.confirmedActions}>
          {showMap ? (
            <Button
              label="지도 앱에서 열기"
              icon="🗺️"
              variant="soft"
              size="sm"
              onPress={onOpenMap}
              style={styles.flex}
            />
          ) : (
            <View style={styles.flex} />
          )}
          {canCancel && (
            <Pressable
              onPress={onCancel}
              hitSlop={12}
              accessibilityRole="button"
              style={({ pressed }) => pressed && styles.pressed}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.underline}>
                확정 취소
              </ThemedText>
            </Pressable>
          )}
        </View>
      )}
    </Animated.View>
  );
}

// ── 누가 골랐는지 ── 한 줄짜리 작은 이름표로 보여 줘요. (어떤 장소인지는 장소 카드의 🙋 이름표에 있어요)
//  [(현) 현준(나) ✓]  [(민) 민지 고르는 중]
// 고른 사람은 동그라미가 주인공 색으로 채워져요. 내가 고르면 내 동그라미가 "통" 튀어요.
function WhoPicked({
  participants,
  slotPicks,
  myId,
  pulse,
  note,
}: {
  participants: Participant[];
  slotPicks: Pick[];
  myId: string | null;
  pulse: number;
  note: string | null; // 맨 아래 한 줄 안내 (없으면 null)
}) {
  const theme = useTheme();
  return (
    <View style={styles.picks}>
      <View style={styles.pickBadges}>
        {participants.map((person) => {
          const picked = slotPicks.some((p) => p.participantId === person.id);
          const me = person.id === myId;
          const avatar = (
            <View
              style={[
                styles.avatar,
                { backgroundColor: picked ? theme.accent : theme.backgroundSelected },
              ]}>
              <ThemedText
                style={[
                  styles.avatarText,
                  { color: picked ? theme.onAccent : theme.textSecondary },
                ]}>
                {initialOf(person.nickname)}
              </ThemedText>
            </View>
          );
          return (
            <View
              key={person.id}
              accessible
              accessibilityLabel={`${person.nickname}${me ? '(나)' : ''}, ${picked ? '골랐어요' : '고르는 중'}`}
              style={[
                styles.pickBadge,
                {
                  backgroundColor: theme.background,
                  borderColor: picked ? alpha(theme.accent, 0.5) : theme.border,
                },
              ]}>
              {me ? <Bounce trigger={pulse}>{avatar}</Bounce> : avatar}
              <ThemedText type="smallBold" numberOfLines={1} style={styles.pickName}>
                {person.nickname}
                {me ? '(나)' : ''}
              </ThemedText>
              {picked ? (
                <ThemedText type="smallBold" style={{ color: theme.accentText }}>
                  ✓
                </ThemedText>
              ) : (
                <ThemedText type="caption" themeColor="textSecondary">
                  고르는 중
                </ThemedText>
              )}
            </View>
          );
        })}
      </View>
      {note && (
        <ThemedText type="smallBold" style={{ color: theme.accentText }}>
          {note}
        </ThemedText>
      )}
    </View>
  );
}

// 닉네임 첫 글자 (이모지처럼 두 칸짜리 글자도 안 깨지게 Array.from으로 나눠요)
function initialOf(nickname: string): string {
  return Array.from(nickname.trim())[0] ?? '?';
}

// 내가 장소를 고르면 감싼 것이 작아졌다가 "통" 튀어 돌아와요. (trigger 숫자가 바뀔 때마다)
function Bounce({ trigger, children }: { trigger: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (trigger === 0 || reduced) return; // 처음 그릴 때와 "동작 줄이기"에서는 가만히
    scale.setValue(0.5);
    Animated.spring(scale, {
      toValue: 1,
      friction: 4,
      tension: 180,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [trigger, reduced, scale]);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

// 사용자가 무언가를 열었을 때(다른 장소 보기, 직접 찾기·적기) 위에서 살짝 내려오며 나타나요.
// animate가 false면 움직임 없이 바로 보여요. (처음 화면을 그릴 때는 움직이지 않게)
function Reveal({
  animate,
  style,
  children,
}: {
  animate: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(animate ? 0 : 1));
  useEffect(() => {
    if (!animate) return;
    Animated.timing(progress, {
      toValue: 1,
      duration: Motion.base,
      easing: Easing.out(Easing.cubic), // 처음엔 빠르게, 끝에서 부드럽게 멈춰요
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [animate, progress]);
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0 : -8, 0],
  });
  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

// 직접 찾기 / 직접 적기 도구 버튼. 펼치면 연한 주인공 색으로 바뀌어요.
function ToolChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={4} // 높이 36 + 위아래 4 = 손가락 44
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: active }}
      style={[
        styles.toolChip,
        active
          ? { backgroundColor: theme.accentSoft, borderColor: theme.accent }
          : { backgroundColor: theme.background, borderColor: theme.border },
      ]}>
      <ThemedText type="small" style={{ color: active ? theme.accentText : theme.text }}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

// ── 일정 칸 늘리기 ──
// 일정 칸 아래쪽에 "늘어나는 빈 공간"을 둬서, 길이가 길수록 칸 자체가 길어져요. (30분마다 PX_PER_STEP 픽셀)
// 손잡이를 끌면 칸이 손가락을 따라 "쭉" 늘어나거나 줄어들고(스프링 애니메이션),
// 손을 떼면 그 길이로 저장해요.
const PX_PER_STEP = 18;
// 1시간(2칸)까지는 기본 크기, 그보다 길면 30분마다 PX_PER_STEP만큼 칸이 더 길어져요.
const extraHeight = (n: number) => Math.max(0, n - STEPS_PER_HOUR) * PX_PER_STEP;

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
  const reduced = useReducedMotion();
  const start = slotSteps(slot); // 지금 저장된 길이 (30분 칸 수)
  const [preview, setPreview] = useState<number | null>(null); // 끄는 중인 길이 (안 끌면 null)
  // 끌기 시작한 손가락 높이. 화면을 다시 그릴 필요가 없는 값이라 ref에 넣어요 (바로 읽을 수 있어요)
  const originY = useRef(0);
  const steps = preview ?? start; // 화면에 보여 줄 길이
  const dragging = preview !== null;

  // 빈 공간 높이를 애니메이션 값으로 들고 있어요. 길이가 바뀌면 스프링처럼 통통 튀며 따라가요.
  const [height] = useState(() => new Animated.Value(extraHeight(start)));
  useEffect(() => {
    // "동작 줄이기"를 켠 사람에게는 출렁임 없이 바로 그 길이로 바꿔요
    if (reduced) {
      height.setValue(extraHeight(steps));
      return;
    }
    Animated.spring(height, {
      toValue: extraHeight(steps),
      friction: 7, // 작을수록 더 출렁여요
      tension: 140, // 클수록 더 빨리 따라와요
      useNativeDriver: false, // 높이(height)는 네이티브 애니메이션이 안 돼서 false
    }).start();
  }, [height, steps, reduced]);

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
      {/* 칸 맨 아래 오른쪽: 끝나는 시각과 길이. 끄는 동안엔 크고 진하게 */}
      <ThemedText
        type="caption"
        style={[
          styles.endLabel,
          { color: dragging ? theme.accentText : theme.textSecondary },
          dragging && styles.endLabelDragging,
        ]}>
        {formatClock(pointTime(slot.startAt, steps))}까지 · {formatDuration(steps)}
      </ThemedText>

      {/* 손잡이: 카드 맨 아래 넓은 띠 전체(높이 44)를 끌 수 있어요 */}
      {canResize && (
        <View
          {...touch}
          accessibilityLabel="끌어서 일정 길이 바꾸기"
          accessibilityHint="위아래로 끌면 30분 단위로 바뀌어요"
          style={styles.handle}>
          <View
            style={[
              styles.grip,
              { backgroundColor: dragging ? theme.accent : alpha(theme.textSecondary, 0.35) },
            ]}
          />
        </View>
      )}
    </View>
  );
}

// 카드 목록 상태별 표시: 불러오는 중 / 오류(+다시 시도) / 비어 있음 / 카드(children)
function CardList({
  shown,
  cardPlaces,
  emptyText,
  retryLabel,
  onRetry,
  children,
}: {
  shown: 'loading' | string | Place[];
  cardPlaces: Place[];
  emptyText: string;
  retryLabel: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  let status: ReactNode = null;
  if (shown === 'loading') {
    status = (
      <View style={styles.statusRow}>
        <ActivityIndicator color={theme.accent} />
        <ThemedText type="small" themeColor="textSecondary">
          장소를 찾고 있어요
        </ThemedText>
      </View>
    );
  } else if (typeof shown === 'string') {
    status = (
      <View style={styles.statusBox}>
        <ThemedText type="small" themeColor="textSecondary">
          {shown}
        </ThemedText>
        <Button
          label={retryLabel}
          variant="outline"
          size="sm"
          onPress={onRetry}
          style={styles.selfStart}
        />
      </View>
    );
  } else if (shown.length === 0) {
    status = (
      <ThemedText type="small" themeColor="textSecondary">
        {emptyText}
      </ThemedText>
    );
  }
  // 고른 카드가 있으면 검색이 실패해도 카드는 보여 줘요
  return (
    <>
      {status}
      {cardPlaces.length > 0 && children}
    </>
  );
}

const styles = StyleSheet.create({
  // ── 줄과 레일 ──
  row: { flexDirection: 'row' },
  rail: { width: RAIL_W, alignItems: 'center' },
  railCenter: { justifyContent: 'center' }, // 점을 줄 가운데에
  body: { flex: 1, paddingLeft: Spacing.two },
  // 점선 묶음은 "겹쳐 그리기"(absolute)로 줄 높이만큼만 채워요. 점선 때문에 줄이 길어지지 않게요.
  dashes: {
    position: 'absolute',
    left: 0,
    right: 0,
    overflow: 'hidden',
    alignItems: 'center',
  },
  fill: { top: 0, bottom: 0 },
  fromCenter: { top: '50%', bottom: 0 },
  freeGap: { gap: 5 },
  dashGap: { gap: 3 },
  freeDot: { width: 3, height: 3, borderRadius: 1.5 },
  dash: { width: 2, height: 5, borderRadius: 1 },
  faint: { opacity: 0.4 },
  half: { opacity: 0.6 },
  pointDot: {
    width: POINT_DOT,
    height: POINT_DOT,
    borderRadius: POINT_DOT / 2,
    borderWidth: 2,
  },
  // 일정 줄의 레일: 점 위 점선 / 주인공 색 선 / 카드 아래 점선 / 점
  aboveSlotDot: { top: 0, height: SLOT_DOT_CENTER - SLOT_DOT / 2 - 2 },
  belowCard: { bottom: 0, height: CARD_GAP },
  slotLine: {
    position: 'absolute',
    top: SLOT_DOT_CENTER,
    bottom: CARD_GAP,
    left: (RAIL_W - 3) / 2,
    width: 3,
    borderRadius: 2,
  },
  slotDot: {
    position: 'absolute',
    top: SLOT_DOT_CENTER - SLOT_DOT / 2,
    left: (RAIL_W - SLOT_DOT) / 2,
    width: SLOT_DOT,
    height: SLOT_DOT,
    borderRadius: SLOT_DOT / 2,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotCheck: { fontSize: 10, lineHeight: 12, fontWeight: 900 },

  // ── 빈 시간 점 ──
  pointRow: { minHeight: ROW_H },
  pointBody: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  tabular: { fontVariant: ['tabular-nums'] }, // 숫자 폭을 똑같이 → 시간이 세로로 가지런해요
  addPill: {
    height: 32,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    justifyContent: 'center',
  },
  startBadge: {
    marginLeft: 'auto',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.sm,
  },

  // ── 이동 시간 ──
  travelRow: { minHeight: 36 },
  travelBody: { justifyContent: 'center', alignItems: 'flex-start', paddingVertical: Spacing.one },
  travelPill: {
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two + Spacing.one,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },

  // ── 일정 카드 ──
  slotCard: {
    borderRadius: Radius.lg,
    borderWidth: CARD_BORDER,
    padding: CARD_PAD,
    gap: Spacing.three,
    marginBottom: CARD_GAP,
  },
  slotCardResizable: { paddingBottom: 0 }, // 맨 아래는 손잡이 띠가 여백 역할을 해요
  header: { flexDirection: 'row', alignItems: 'center', minHeight: HEADER_H, gap: Spacing.two },
  headerMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  timeButton: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  kindChip: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  pressed: { opacity: 0.55 },
  flex: { flex: 1 },
  selfStart: { alignSelf: 'flex-start' },
  // ⭐ 구글 평점순 줄: [⭐ 구글 평점 높은 순이에요 ……… 기본 순서로] 또는 꽉 찬 버튼 하나
  rankBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 40 },
  underline: { textDecorationLine: 'underline' },

  // 확정 상자
  confirmed: { borderRadius: Radius.md, borderWidth: 2, padding: Spacing.three, gap: Spacing.one },
  confirmedTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  suggestNote: {
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: { fontSize: 13, lineHeight: 16, fontWeight: 900 },
  confirmedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginTop: Spacing.two,
  },

  // 누가 골랐는지
  picks: { gap: Spacing.two },
  pickBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pickBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingLeft: Spacing.one,
    paddingRight: Spacing.two + Spacing.one,
    height: 32,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  avatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 12, lineHeight: 16, fontWeight: 800 },
  pickName: { maxWidth: 120 },

  // 장소 고르기 영역
  cardArea: { gap: Spacing.two },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  toolChip: {
    height: 36,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  toolBody: { gap: Spacing.one },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  input: { flex: 1, alignSelf: 'stretch', fontSize: 16 }, // 16 미만이면 아이폰 웹에서 화면이 확대돼요
  resultBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 36 },
  statusBox: { gap: Spacing.two },

  // 늘리기 손잡이
  endLabel: { alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
  endLabelDragging: { fontSize: 16, lineHeight: 22, fontWeight: 800 },
  handle: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'ns-resize', // 웹: 마우스를 올리면 위아래 화살표
    userSelect: 'none', // 웹: 끌 때 글자가 선택되지 않게
    // 웹(안드로이드·아이폰 브라우저): 손잡이 위에서 손가락을 움직이면 화면 스크롤 대신 손잡이가 끌려요.
    // (이게 없으면 휴대폰 브라우저에서는 끌기가 시작되자마자 화면이 스크롤돼서 끌기가 끊겨요)
    touchAction: 'none',
  },
  grip: { width: 44, height: 5, borderRadius: 3 },
});
