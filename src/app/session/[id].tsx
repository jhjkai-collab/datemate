// ⭐ 만남 화면: 만남 정보 + 함께하는 사람 + 점선 타임라인 일정
// 파일 이름의 [id] 는 "이 자리에 아무 값이나 올 수 있다"는 뜻이에요. (동적 경로)
// 예: 주소가 /session/3f9c1e2a-... 이면 id = "3f9c1e2a-..." 가 돼요.
//
// 화면 순서 (위 → 아래)
//  1) 머리: D-day 뱃지, 만남 제목(만든 사람은 눌러서 바꿔요), 언제·어디서·누구랑 카드
//  2) 일정 짜기: 지금 할 일을 알려 주는 한 줄 안내 + 타임라인
//  3) 아래 버튼: 상황에 맞는 주인공 버튼(primary) 하나 + 보조 버튼들
//  4) 맨 아래 동그라미: 더 당기면 타임라인이 4시간 늘어나요
//
// 타임라인 사용법
//  1) 만나는 시간부터 1시간 간격 점이 아래로 이어져요. 끝은 없고, "일정 완료" 전까지 계속 늘어나요.
//  2) 점의 "＋ 일정 넣기" → 밥 / 카페·술 / 놀거리 + 몇 시간
//  3) 일정마다 장소 카드를 좌우로 넘기며 각자 하나씩 골라요. 누가 뭘 골랐는지 서로 보여요.
//  4) 확정은 따로: 만든 사람이 일정마다 "확정"을 눌러요. 다 정했으면 "일정 완료하기".
// 아직 참여하지 않은 사람이 이 화면에 오면 참여 화면(/join/id)으로 보내요.
import * as Linking from 'expo-linking';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type GestureResponderEvent,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';

import { DayPager } from '@/components/day-pager';
import { PullRing } from '@/components/pull-ring';
import { SlotEditor } from '@/components/slot-editor';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Timeline } from '@/components/timeline';
import { WhenWhereSheet, type WhenWhere } from '@/components/when-where-sheet';
import { alpha, Button, Card, EmptyState, FadeIn, SectionHeader } from '@/components/ui-kit';
import { SLOT_KINDS } from '@/constants/slot-kinds';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Pick, PlaceSummary, Slot, SlotKind } from '@/types/plan';
import type { Place } from '@/types/place';
import { formatMeetAt, formatTasteLines, TITLE_MAX } from '@/utils/format';
import {
  findMyParticipantId,
  leaveSession,
  listParticipants,
  type Participant,
} from '@/utils/participants';
import {
  addSlot,
  confirmSlot,
  deleteSlot,
  moveSlots,
  resizeSlot,
  listPicks,
  listSlots,
  pickPlace,
  reopenSession,
  setCompleted,
  summarize,
} from '@/utils/plan';
import { getSession, updateTitle, updateWhenWhere, type Session } from '@/utils/sessions';
import {
  dayIndexOf,
  dayOrigin,
  EARLIEST_HOUR,
  formatTripLength,
  formatTripRange,
  inTripRange,
  slotsOfDay,
  startOfDay,
  tripDays,
  type TripDay,
} from '@/utils/trip-days';
import type { RoutePoint } from '@/utils/map-links';
import { openKakaoRoute } from '@/utils/open-route';
import { askConfirm, askText, showAlert } from '@/utils/dialog';
import { inviteMessage, shareText } from '@/utils/share-link';

import { estimateTravel } from '@/utils/travel';
import {
  EXTRA_HOURS,
  formatClock,
  maxStepsFrom,
  overlaps,
  pointTime,
  slotSteps,
} from '@/utils/timeline';
import { supabase } from '@/lib/supabase';

const PULL_DISTANCE = 90; // 이만큼(픽셀) 더 당겨야 동그라미가 다 차요
const DAY_MS = 24 * 60 * 60 * 1000; // 하루를 밀리초(1/1000초)로

// 개발 중에만 진짜 오류 내용을 붙여서 보여 줘요. (원인 찾기용)
function errorDetail(error: unknown): string {
  return __DEV__ && error instanceof Object && 'message' in error
    ? `\n(${String(error.message)})`
    : '';
}

// 만나는 날까지 며칠 남았는지를 뱃지 글자로 바꿔요. 예) "D-3", "내일 만나요", "오늘 만나요", "지난 만남"
function dDay(meetAt: Date, endDate: Date | null): { label: string; past: boolean } {
  const today = new Date();
  today.setHours(0, 0, 0, 0); // 시각은 빼고 날짜만 비교해요
  const day = new Date(meetAt);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - today.getTime()) / DAY_MS);
  if (diff > 1) return { label: `D-${diff}`, past: false };
  if (diff === 1) return { label: '내일 만나요', past: false };
  if (diff === 0) return { label: '오늘 만나요', past: false };
  // 몇 박 며칠: 첫날은 지났지만 마지막 날이 안 지났으면 "여행 N일차"
  if (endDate) {
    const last = new Date(endDate);
    last.setHours(0, 0, 0, 0);
    if (last >= today) return { label: `여행 ${1 - diff}일차`, past: false };
  }
  return { label: '지난 만남', past: true };
}

// 지금 상황에 맞는 "다음에 할 일" 한 줄 안내. 긴 설명 대신 지금 필요한 한 가지만 말해요.
function planHint(p: {
  completed: boolean;
  slots: Slot[];
  picks: Pick[];
  myId: string | null;
  isHost: boolean;
  hostNickname: string;
}): { icon: string; text: string } {
  const open = p.slots.filter((s) => !s.confirmed); // 아직 확정 안 된 일정들
  if (p.completed) {
    return {
      icon: '✅',
      text:
        open.length < p.slots.length
          ? '일정을 완료했어요. 친구들과 공유해 보세요.'
          : '일정을 완료했어요.',
    };
  }
  if (p.slots.length === 0) {
    return { icon: '👇', text: '타임라인에서 원하는 시간을 눌러 첫 일정을 넣어 보세요.' };
  }
  // 확정 안 된 일정 중에 내가 아직 안 고른 게 있으면 → 고르기부터
  const needMyPick = open.some(
    (s) => !p.picks.some((pick) => pick.slotId === s.id && pick.participantId === p.myId),
  );
  if (needMyPick) {
    return { icon: '👆', text: '장소 카드를 넘겨 보고 마음에 드는 곳을 골라 주세요.' };
  }
  if (open.length > 0) {
    return p.isHost
      ? { icon: '📌', text: '다 골랐으면 일정마다 장소를 확정해 주세요.' }
      : { icon: '⏳', text: `${p.hostNickname}님이 확정하면 여기에 바로 보여요.` };
  }
  return p.isHost
    ? { icon: '✅', text: '모두 확정했어요. 공유하거나 일정을 완료해 주세요.' }
    : { icon: '✅', text: '모든 일정이 확정됐어요. 공유해서 같이 봐요.' };
}

export default function SessionScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();

  // 'loading' = 불러오는 중, 'error' = 실패, 'notFound' = 없는 만남, 'notJoined' = 아직 참여 안 함
  const [state, setState] = useState<'loading' | 'error' | 'notFound' | 'notJoined' | Session>(
    'loading',
  );
  const [myId, setMyId] = useState<string | null>(null); // 이 만남에서 내 참여자 id
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [planError, setPlanError] = useState(false); // 일정 표를 못 불러왔는지 (004 명령문 실행 전 등)
  const [editingAt, setEditingAt] = useState<Date | null>(null); // 일정 넣기 창을 연 시각 (닫혀 있으면 null)
  const [editingWhen, setEditingWhen] = useState(false); // 언제·어디서 고치기 창이 열렸는지
  // 몇 박 며칠: 지금 보는 날(0 = 1일차)과, 날마다 "더 이른 시간 보기"로 앞당긴 시간 수
  const [day, setDay] = useState(0);
  const [earlier, setEarlier] = useState<Record<number, number>>({});
  const [resizing, setResizing] = useState<Slot | null>(null); // 길이 바꾸기 창을 연 일정
  const [refreshing, setRefreshing] = useState(false);
  // 마지막 일정 뒤로 보여 줄 빈 시간 수. 처음엔 4시간, 화면 끝까지 내리면 4시간씩 늘어나요.
  const [extraHours, setExtraHours] = useState(EXTRA_HOURS);
  const [pull, setPull] = useState(0); // 맨 아래에서 얼마나 더 당겼는지 (0~1)
  const [topPull, setTopPull] = useState(0); // (웹) 맨 위에서 얼마나 끌어내렸는지 (0~1, 다 차면 새로고침)
  const [extending, setExtending] = useState(false); // 시간을 늘리는 중인지
  // useRef: 화면을 다시 그리지 않고 값만 기억하는 상자. "지금 저장 중인지" 표시에 써요.
  const busy = useRef(false);
  // 웹에서 "끝에서 더 끌기"를 계산할 때 쓰는 상자들
  const scrollRef = useRef<ScrollViewInstance>(null); // 스크롤 화면 자체
  // 손가락을 댄 높이와, 그때 맨 위·맨 아래였는지 (내용이 짧으면 둘 다일 수 있어요. 둘 다 아니면 null)
  const touchFrom = useRef<{ y: number; top: boolean; bottom: boolean } | null>(null);

  // 만남 + 참여자 + 일정 + 각자 고른 장소를 불러와요.
  const loadAll = useCallback(async () => {
    const [session, people] = await Promise.all([getSession(id), listParticipants(id)]);
    setState(session ?? 'notFound');
    setParticipants(people);
    try {
      // 만남 기간에서 너무 먼 일정(누가 일부러 넣은 2099년 같은 값)은 빼요 → utils/trip-days.ts
      const nextSlots = session
        ? (await listSlots(id)).filter((s) => inTripRange(session.meetAt, session.endDate, s))
        : [];
      setSlots(nextSlots);
      setPicks(await listPicks(nextSlots.map((s) => s.id))); // 고른 장소는 일정 id가 있어야 찾을 수 있어요
      setPlanError(false);
    } catch (error) {
      console.warn('일정 불러오기 실패:', error);
      setPlanError(true);
    }
  }, [id]);

  // "다시 불러오기"를 누른 횟수. 이 숫자가 바뀌면 아래 useEffect가 처음부터 다시 불러와요.
  const [attempt, setAttempt] = useState(0);

  // 화면이 열리면(또는 다시 불러오기): 내가 참여했는지 확인 → 전부 불러오기
  useEffect(() => {
    (async () => {
      try {
        const me = await findMyParticipantId(id); // 폰에 없으면 데이터베이스에서도 찾아봐요
        if (!me) {
          setState('notJoined');
          return;
        }
        setMyId(me);
        await loadAll();
      } catch (error) {
        console.warn('만남 불러오기 실패:', error);
        setState('error');
      }
    })();
  }, [id, loadAll, attempt]);

  // 실시간 반영: 친구가 고르거나 확정하면 데이터베이스가 "바뀌었어요" 하고 바로 알려 줘요. (Supabase Realtime)
  // 알림이 오면 0.3초 기다렸다가(여러 개가 한꺼번에 올 수 있어서) 한 번만 새로 불러와요.
  // 혹시 알림이 끊겨도 괜찮게, 30초마다 한 번씩은 직접 확인도 해요. (예전엔 5초마다 확인했어요)
  useFocusEffect(
    useCallback(() => {
      if (!myId) return;
      let pending: ReturnType<typeof setTimeout> | null = null;
      const reload = () => {
        if (pending) clearTimeout(pending);
        pending = setTimeout(() => {
          if (busy.current) return; // 저장 중이면 저장이 끝나고 어차피 새로 불러와요
          loadAll().catch((error) => console.warn('자동 새로고침 실패:', error));
        }, 300);
      };
      // channel: 이 만남 전용 "알림 받는 통로". 보안 규칙 때문에 내가 볼 수 있는 줄의 변화만 와요.
      const channel = supabase
        .channel(`session-${id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'plan_slots', filter: `session_id=eq.${id}` },
          reload,
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'participants', filter: `session_id=eq.${id}` },
          reload,
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${id}` },
          reload,
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'slot_picks' }, reload) // 이 표엔 만남 id가 없어서 전부 받아요 (내가 볼 수 있는 것만 와요)
        .subscribe();
      const timer = setInterval(reload, 30000);
      return () => {
        // 화면을 떠나면 통로와 타이머를 꺼요
        clearInterval(timer);
        if (pending) clearTimeout(pending);
        supabase.removeChannel(channel);
      };
    }, [id, myId, loadAll]),
  );

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await loadAll();
    } catch (error) {
      console.warn('새로고침 실패:', error);
    }
    setRefreshing(false);
  }

  // "다시 불러오기" 버튼 (만남을 못 불러왔을 때)
  function handleRetry() {
    setState('loading');
    setAttempt((n) => n + 1); // 숫자를 바꾸면 위의 useEffect가 다시 실행돼요
  }

  // 저장 작업 공통 도우미: 저장 → 새로 불러오기, 실패하면 "무엇이 안 됐는지 + 어떻게 하면 되는지" 안내
  // devHint: 개발할 때만 덧붙이는 원인 힌트 (사용자에게는 안 보여요)
  async function saveAndReload(action: () => Promise<void>, failTitle: string, devHint = '') {
    busy.current = true;
    try {
      await action();
      await loadAll();
    } catch (error) {
      console.warn(failTitle, error);
      showAlert(
        failTitle,
        `인터넷 연결을 확인하고 다시 해 주세요.${__DEV__ ? devHint : ''}${errorDetail(error)}`,
      );
    } finally {
      busy.current = false;
    }
  }

  // 일정 넣기 창에서 "…일정 넣기"를 눌렀을 때
  function handleAddSlot(kind: SlotKind, steps: number) {
    if (editingAt === null) return;
    if (overlaps(editingAt, slots, 0, steps)) {
      showAlert('다른 일정과 겹쳐요', '시간을 줄이거나 다른 시간에 넣어 주세요.');
      return;
    }
    const startAt = editingAt;
    const endAt = pointTime(startAt, steps); // 시작에서 steps칸(30분씩) 뒤
    saveAndReload(() => addSlot(id, startAt, endAt, kind), '일정을 넣지 못했어요');
  }

  // 각자 고르기: 화면을 먼저 바꾸고(빠르게 느껴지게), 서버에 저장해요.
  async function handlePick(slot: Slot, place: Place) {
    if (!myId) return;
    const summary = summarize(place);
    const before = picks;
    setPicks([
      ...picks.filter((p) => !(p.slotId === slot.id && p.participantId === myId)),
      { slotId: slot.id, participantId: myId, place: summary },
    ]);
    busy.current = true;
    try {
      await pickPlace(id, slot.id, summary);
    } catch (error) {
      console.warn('고르기 실패:', error);
      setPicks(before);
      showAlert(
        '장소를 고르지 못했어요',
        `인터넷 연결을 확인하고 다시 눌러 주세요.${errorDetail(error)}`,
      );
    } finally {
      busy.current = false;
    }
  }

  // 확정 / 변경 / 취소 (만든 사람만). place가 null이면 취소예요.
  async function handleConfirm(slot: Slot, place: PlaceSummary | null) {
    // 확정·변경은 묻지 않고 바로 저장해요.
    if (place) {
      saveAndReload(() => confirmSlot(slot.id, place), '확정하지 못했어요');
      return;
    }
    // 확정 취소만 한 번 물어봐요. (실수로 눌러서 지워지지 않게)
    const ok = await askConfirm({
      title: '확정을 취소할까요?',
      message: slot.confirmed
        ? `'${slot.confirmed.name}' 확정이 풀려요. 각자 고른 장소는 그대로 남아요.`
        : undefined,
      okText: '확정 취소',
      destructive: true,
    });
    if (ok) saveAndReload(() => confirmSlot(slot.id, null), '확정을 취소하지 못했어요');
  }

  // 일정 길이 바꾸기 (손잡이를 끌거나, 길이 바꾸기 창에서). steps = 새 길이(30분 칸 수)
  function handleResize(slot: Slot, steps: number) {
    if (steps === slotSteps(slot)) return; // 그대로면 저장할 필요 없어요
    // 화면부터 바로 바꾸고(빠르게 느껴지게), 서버에 저장해요. 실패하면 다시 불러와서 되돌려요.
    const endAt = pointTime(slot.startAt, steps);
    setSlots(slots.map((s) => (s.id === slot.id ? { ...s, endAt } : s)));
    saveAndReload(
      () => resizeSlot(slot.id, endAt),
      '시간을 바꾸지 못했어요',
      '\n(개발용: Supabase에 011 명령문을 실행했는지 확인해 주세요)',
    );
  }

  // 이 일정이 늘어날 수 있는 최대 칸 수 (자기 자신은 빼고, 다음 일정 전까지)
  function maxStepsFor(slot: Slot): number {
    const others = slots.filter((s) => s.id !== slot.id);
    return maxStepsFrom(slot.startAt, others, 0);
  }

  async function handleDelete(slot: Slot) {
    const ok = await askConfirm({
      title: '이 일정을 지울까요?',
      message: '각자 고른 장소도 함께 지워져요.',
      okText: '일정 지우기',
      destructive: true,
    });
    if (ok) saveAndReload(() => deleteSlot(slot.id), '일정을 지우지 못했어요');
  }

  // 확정된 일정을 한 번에 공유: "19:00 🍽️ 농민백암순대" 같은 줄을 카톡 등으로 보내요.
  async function handleShareSummary(session: Session) {
    const line = (slot: Slot) =>
      `${formatClock(slot.startAt)} ${SLOT_KINDS[slot.kind].emoji} ${slot.confirmed!.name}`;
    const confirmed = slots.filter((slot) => slot.confirmed);
    const days = tripDays(session.meetAt, session.endDate);
    // 당일치기: 줄만 / 몇 박 며칠: "[1일차 12/20 (토)]" 머리 아래에 그날 줄들
    const body =
      days.length === 1
        ? confirmed.map(line).join('\n')
        : days
            .map((d) => {
              const dayLines = slotsOfDay(session.meetAt, confirmed, d.index, days.length).map(
                line,
              );
              return dayLines.length ? `[${d.label} ${d.dateLabel}]\n${dayLines.join('\n')}` : '';
            })
            .filter(Boolean)
            .join('\n\n');
    const when =
      days.length === 1
        ? formatMeetAt(session.meetAt)
        : `${formatTripRange(session.meetAt, session.endDate)} · ${formatTripLength(session.meetAt, session.endDate)}`;
    const url = Linking.createURL(`/session/${session.id}`);
    await shareText(`✨ ${session.title}\n📅 ${when}\n📍 ${session.area}\n\n${body}\n\n${url}`);
  }

  // 만남에서 나가기 (만든 사람 말고 참여자만). 나가면 마이 탭으로 가요.
  async function handleLeave() {
    if (!myId) return;
    const ok = await askConfirm({
      title: '이 만남에서 나갈까요?',
      message:
        '내가 고른 장소도 함께 지워져요. 초대 링크로 다시 들어오면 언제든 다시 참여할 수 있어요.',
      okText: '나가기',
      destructive: true,
    });
    if (!ok) return;
    busy.current = true;
    try {
      await leaveSession(id, myId);
      router.replace('/my');
    } catch (error) {
      console.warn('만남 나가기 실패:', error);
      showAlert(
        '만남에서 나가지 못했어요',
        `인터넷 연결을 확인하고 다시 해 주세요.${__DEV__ ? '\n(개발용: Supabase에 013 명령문을 실행했는지 확인해 주세요)' : ''}`,
      );
    } finally {
      busy.current = false;
    }
  }

  // 언제·어디서 고치기 (만든 사람만). 날짜가 바뀌면 이미 넣은 일정도 같은 날수만큼 옮겨요.
  async function handleWhenWhere(session: Session, next: WhenWhere) {
    const moveDays = Math.round(
      (startOfDay(next.meetAt).getTime() - startOfDay(session.meetAt).getTime()) / 86_400_000,
    );
    // Date 계산으로 날짜만 옮기면 서머타임 같은 날도 시각이 그대로예요
    const deltaMs = moveDays * 86_400_000;
    setDay(0); // 날짜 수가 바뀔 수 있어서 1일차부터 다시 봐요
    setEarlier({});
    saveAndReload(
      async () => {
        await updateWhenWhere(id, next);
        await moveSlots(slots, deltaMs);
      },
      '만남 정보를 바꾸지 못했어요',
      '\n(개발용: Supabase에 012·013 명령문을 실행했는지 확인해 주세요)',
    );
  }

  // 카카오맵으로 전체 루트 보기: 확정된 장소들을 시간 순서대로 이어요.
  function handleOpenRoute(points: RoutePoint[]) {
    // 모든 구간이 걸어갈 거리면 도보, 하나라도 멀면 대중교통으로 열어요.
    const allWalk = points.slice(1).every((p, i) => estimateTravel(points[i], p).mode === 'walk');
    const mode = allWalk ? 'foot' : 'publictransit';
    if (points.length > 4) {
      showAlert(
        '카카오맵은 4곳까지만 이을 수 있어요',
        '앞의 4곳으로 먼저 열게요. 나머지는 일정 사이의 "길찾기"를 눌러 주세요.',
      );
      openKakaoRoute(points.slice(0, 4), mode);
      return;
    }
    openKakaoRoute(points, mode);
  }

  // 일정 완료 / 다시 편집
  async function handleComplete(done: boolean) {
    const unconfirmed = slots.filter((s) => !s.confirmed).length;
    if (done && unconfirmed > 0) {
      const ok = await askConfirm({
        title: `확정하지 않은 일정이 ${unconfirmed}개 있어요`,
        message: '그래도 완료할까요? 확정하지 않은 일정은 "미정"으로 남아요.',
        okText: '그래도 완료하기',
      });
      if (ok) saveAndReload(() => setCompleted(id, true), '일정을 완료하지 못했어요');
      return;
    }
    saveAndReload(
      () => setCompleted(id, done),
      done ? '일정을 완료하지 못했어요' : '편집 상태로 돌리지 못했어요',
    );
  }

  // 완료된 만남 다시 고치기. 방장은 바로, 초대받은 사람은 모두에게 알리는 확인을 한 번 받아요.
  async function handleReopen() {
    if (isHost) {
      handleComplete(false);
      return;
    }
    const ok = await askConfirm({
      title: '일정을 다시 고칠까요?',
      message: '완료 표시가 풀리고, 모두가 다시 일정을 바꾸거나 다른 곳을 제안할 수 있어요.',
      okText: '다시 고치기',
    });
    if (!ok) return;
    saveAndReload(() => reopenSession(id), '다시 고치는 상태로 바꾸지 못했어요');
  }

  // (웹) 지금 스크롤이 맨 위·맨 아래인지. getScrollableNode(): 웹에서 진짜 스크롤 상자(div)를 꺼내요.
  function scrollNode(): HTMLElement | undefined {
    return scrollRef.current?.getScrollableNode() as HTMLElement | undefined;
  }
  function isAtBottom(): boolean {
    const node = scrollNode();
    if (!node) return false;
    return node.scrollTop + node.clientHeight >= node.scrollHeight - 4;
  }
  function isAtTop(): boolean {
    return (scrollNode()?.scrollTop ?? 1) <= 0;
  }

  // (웹) 끝에서 더 끈 거리를 0~1로 바꿔서 알려 줘요. 위쪽은 새로고침, 아래쪽은 시간 늘리기.
  function setEdgePull(edge: 'top' | 'bottom', distance: number) {
    const amount = Math.max(0, Math.min(1, distance / PULL_DISTANCE));
    if (edge === 'top') setTopPull(amount);
    else setPull(amount);
  }
  // (웹) 손을 뗐을 때(휠은 멈췄을 때): 다 찼으면 실행, 덜 찼으면 취소
  function releaseEdge(edge: 'top' | 'bottom') {
    if (edge === 'top') {
      if (topPull >= 1) handleRefresh();
      setTopPull(0);
    } else if (pull >= 1) {
      extendHours();
    } else {
      setPull(0);
    }
  }

  // ── (웹) 컴퓨터 마우스 휠로도 "끝에서 더 당기기" ──
  // 맨 아래에서 휠을 더 내리면 동그라미가 차고, 맨 위에서 휠을 더 올리면 새로고침이 차요.
  // 휠을 멈추고 0.25초가 지나면 "손을 뗀 것"으로 쳐요.
  const wheelEdge = useRef<{ edge: 'top' | 'bottom'; distance: number } | null>(null);
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // useEffectEvent: 휠 감시는 한 번만 붙이고, 그 안에서는 늘 최신 값(topPull, pull 등)을 써요
  const onWheel = useEffectEvent((deltaY: number) => {
    if (completed || extending || refreshing) return;
    const edge = deltaY > 0 && isAtBottom() ? 'bottom' : deltaY < 0 && isAtTop() ? 'top' : null;
    if (!edge) return;
    const prev = wheelEdge.current?.edge === edge ? wheelEdge.current.distance : 0;
    const distance = prev + Math.abs(deltaY) / 3; // 휠 한 칸에 너무 빨리 차지 않게
    wheelEdge.current = { edge, distance };
    setEdgePull(edge, distance);
    if (wheelTimer.current) clearTimeout(wheelTimer.current);
    wheelTimer.current = setTimeout(() => {
      wheelEdge.current = null;
      onWheelEnd(edge);
    }, 250);
  });
  const onWheelEnd = useEffectEvent((edge: 'top' | 'bottom') => releaseEdge(edge));
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = scrollRef.current?.getScrollableNode() as HTMLElement | undefined;
    if (!node) return;
    const listener = (event: WheelEvent) => onWheel(event.deltaY);
    node.addEventListener('wheel', listener, { passive: true });
    return () => node.removeEventListener('wheel', listener);
  }, [state]); // 화면 내용이 처음 그려진 뒤(state가 바뀐 뒤) 스크롤 상자에 붙여요

  // 시간 4시간 늘리기: 잠깐 빙글빙글 돈 뒤 늘려요 (당기기 또는 동그라미 누르기)
  function extendHours() {
    if (completed || extending) return;
    setExtending(true);
    setTimeout(() => {
      setExtraHours((h) => Math.min(h + EXTRA_HOURS, 24 * 3)); // 최대 3일치까지
      setExtending(false);
      setPull(0);
    }, 600);
  }

  // 만남 제목 바꾸기 (만든 사람만). 비우고 저장하면 자동 제목으로 돌아가요.
  async function handleRename(session: Session) {
    const next = await askText(`만남 제목 (${TITLE_MAX}자까지, 비우면 자동 제목)`, session.title);
    if (next === null) return; // 취소
    saveAndReload(() => updateTitle(id, next.slice(0, TITLE_MAX)), '제목을 바꾸지 못했어요');
  }

  // "친구 초대하기": 참여 화면 링크를 만들어서 아이폰 공유 창을 띄워요.
  async function handleInvite(session: Session) {
    const url = Linking.createURL(`/join/${session.id}`);
    // 초대 문구는 utils/share-link의 inviteMessage가 만들어요. (여러 화면에서 같은 문구를 쓰려고요)
    // 아이폰은 공유 창, 웹은 공유 창 또는 링크 복사
    // 초대하는 사람 이름은 "지금 링크를 보내는 나"로 넣어요. (만든 사람이 아닌 친구가 보내도 맞게)
    const me = participants.find((p) => p.id === myId)?.nickname;
    await shareText(inviteMessage({ ...session, hostNickname: me ?? session.hostNickname }, url));
  }

  if (state === 'notJoined') return <Redirect href={`/join/${id}`} />;

  if (state === 'loading') {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator size="large" color={theme.accent} />
        <ThemedText type="small" themeColor="textSecondary">
          만남을 불러오고 있어요
        </ThemedText>
      </ThemedView>
    );
  }

  if (state === 'error' || state === 'notFound') {
    return (
      <ThemedView style={styles.center}>
        {state === 'error' ? (
          <EmptyState
            emoji="📡"
            title="만남을 불러오지 못했어요"
            body="인터넷 연결을 확인하고 다시 불러와 주세요."
            action={<Button size="md" label="다시 불러오기" onPress={handleRetry} />}
          />
        ) : (
          <EmptyState
            emoji="🔍"
            title="만남을 찾을 수 없어요"
            body="지워진 만남이거나 링크가 잘못됐어요. 홈에서 다른 만남을 열어 보세요."
            action={
              <Button
                size="md"
                variant="soft"
                label="홈으로 가기"
                onPress={() => router.dismissTo('/home')}
              />
            }
          />
        )}
      </ThemedView>
    );
  }

  const session = state;
  const completed = session.completedAt !== null;
  // 확정·완료·만남 정보는 만든 사람만 (내 참여자 닉네임이 만든 사람과 같은지). 일정 고치기는 참여자 누구나
  // 닉네임이 아니라 로그인 이름표 id로 비교해요. (닉네임이 우연히 겹쳐도 다른 사람이 방장처럼 보이지 않게)
  const isHost =
    session.hostUserId !== null &&
    participants.find((p) => p.id === myId)?.userId === session.hostUserId;
  // 확정되고 좌표가 있는 장소들 (시간 순서). 2곳 이상이면 "전체 루트" 버튼이 보여요.
  const routePoints: RoutePoint[] = slots.flatMap((s) =>
    s.confirmed?.coords ? [{ name: s.confirmed.name, ...s.confirmed.coords }] : [],
  );
  const confirmedCount = slots.filter((s) => s.confirmed).length; // 확정된 일정 수
  const allConfirmed = slots.length > 0 && confirmedCount === slots.length;
  const alone = participants.length <= 1; // 아직 나 혼자인지
  const canComplete = isHost && !planError && slots.length > 0; // 완료 버튼을 보여 줄지 (만든 사람만)
  const showShare = confirmedCount > 0; // 확정된 일정이 하나라도 있으면 공유 버튼
  const showRoute = routePoints.length >= 2;

  // 이 화면의 주인공 버튼(primary)은 상황마다 딱 하나만 골라요.
  //  - 아직 혼자면 → 친구 초대하기
  //  - (만든 사람) 모든 일정을 확정했으면 → 일정 완료하기
  //  - 일정을 완료했으면 → 확정 일정 공유하기
  const main: 'invite' | 'complete' | 'share' | null =
    !completed && alone
      ? 'invite'
      : !completed && canComplete && allConfirmed
        ? 'complete'
        : completed && showShare
          ? 'share'
          : null;

  const hint = planHint({
    completed,
    slots,
    picks,
    myId,
    isHost,
    hostNickname: session.hostNickname,
  });
  const dday = dDay(session.meetAt, session.endDate);
  const tasteLines = formatTasteLines(session.tastes);

  // "일정 완료하기"는 다 확정됐을 때만 주인공(primary), 아니면 테두리 버튼으로 조용히 맨 아래에
  const completeButton = (
    <Button
      variant={main === 'complete' ? 'primary' : 'outline'}
      size={main === 'complete' ? 'lg' : 'md'}
      icon="✅"
      label="일정 완료하기"
      onPress={() => handleComplete(true)}
    />
  );

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.accent} // 아이폰 빙글빙글 색
            colors={[theme.accent]} // 안드로이드 빙글빙글 색
          />
        }
        // 맨 아래에서 더 당긴 거리만큼 동그라미가 차요. 다 찬 상태로 손을 떼면 시간이 늘어나요. (완료 전에만)
        onScroll={(event) => {
          if (completed || extending) return;
          const { layoutMeasurement, contentOffset, contentSize, contentInset } = event.nativeEvent;
          // 바닥을 넘어서 더 당긴 거리 (아이폰은 끝에서 고무줄처럼 늘어나요)
          // 끝까지 내렸을 때의 위치(maxOffset)보다 더 내려간 만큼. (내용이 화면보다 짧으면 maxOffset = 0)
          const maxOffset = Math.max(
            0,
            // contentInset은 아이폰에만 있어요. 웹에는 없어서 ?? 0 으로 대신해요.
            contentSize.height + (contentInset?.bottom ?? 0) - layoutMeasurement.height,
          );
          const over = contentOffset.y - maxOffset;
          // 0~1 사이로 맞춰요. 다시 올리면 over가 줄어서 자동으로 취소돼요.
          setPull(Math.max(0, Math.min(1, over / PULL_DISTANCE)));
        }}
        onScrollEndDrag={() => {
          // 손을 뗐을 때 동그라미가 다 차 있으면 → 잠깐 빙글빙글 돈 뒤 4시간 늘려요
          if (pull >= 1) extendHours();
        }}
        scrollEventThrottle={32} // 0.03초마다 확인 (동그라미가 부드럽게 차오르게)
        ref={scrollRef}
        // ── 웹 전용 "끝에서 더 끌기" (안드로이드·아이폰 브라우저) ──
        // 웹은 화면 끝에서 고무줄처럼 더 늘어나지 않아서 onScroll·당겨서 새로고침이 안 돼요.
        // 대신 손가락을 끝에서 더 민 거리를 직접 재요.
        //  - 맨 위에서 아래로 끌기 → 새로고침 (아이폰의 당겨서 새로고침과 같아요)
        //  - 맨 아래에서 위로 밀기 → 시간 4시간 더 보기 (아이폰과 같아요)
        onTouchStart={(event) => {
          if (Platform.OS !== 'web' || completed || extending || refreshing) return;
          const top = isAtTop();
          const bottom = isAtBottom();
          touchFrom.current = top || bottom ? { y: touchY(event), top, bottom } : null;
        }}
        onTouchMove={(event) => {
          const from = touchFrom.current;
          if (!from) return;
          const moved = touchY(event) - from.y; // 아래로 끌면 +, 위로 밀면 -
          // 움직인 방향으로 어느 쪽인지 정해요 (맨 위에서 아래로 = 새로고침, 맨 아래에서 위로 = 시간 늘리기)
          setEdgePull('top', from.top && moved > 0 ? moved : 0);
          setEdgePull('bottom', from.bottom && moved < 0 ? -moved : 0);
        }}
        onTouchEnd={() => {
          if (!touchFrom.current) return;
          touchFrom.current = null;
          releaseEdge(topPull > 0 ? 'top' : 'bottom');
        }}>
        {/* (웹) 맨 위에서 끌어내리는 동안 / 새로고침하는 동안 보이는 안내 (아이폰은 기본 빙글빙글이 대신해요) */}
        {Platform.OS === 'web' && (topPull > 0 || refreshing) && (
          <View style={styles.pullDown}>
            {refreshing ? (
              <ActivityIndicator color={theme.accent} />
            ) : (
              <ThemedText
                type="caption"
                style={{ color: topPull >= 1 ? theme.accentText : theme.textSecondary }}>
                {topPull >= 1 ? '↻ 놓으면 새로고침' : '↓ 더 당기면 새로고침'}
              </ThemedText>
            )}
          </View>
        )}
        {/* ── 1. 머리: 뱃지 + 제목 + 언제·어디서·누구랑 ──
            화면이 열릴 때 아래에서 살짝 떠오르며 나타나요. (등장 애니메이션은 이 화면에서 여기 한 번만) */}
        <FadeIn style={styles.header}>
          <View style={styles.badges}>
            <Badge label={dday.label} tone={dday.past ? 'muted' : 'accent'} />
            {completed && <Badge label="✅ 일정 완료" tone="success" />}
          </View>

          {/* 만남 제목. 만든 사람은 제목이나 ✏️를 눌러서 바꿀 수 있어요 */}
          <Pressable
            disabled={!isHost}
            onPress={() => handleRename(session)}
            accessibilityRole={isHost ? 'button' : 'header'}
            accessibilityLabel={isHost ? `만남 제목 ${session.title}, 눌러서 바꾸기` : undefined}
            style={({ pressed }) => [styles.titleRow, pressed && styles.pressed]}>
            <ThemedText type="title" style={styles.flex}>
              {session.title}
            </ThemedText>
            {isHost && (
              <View style={[styles.editIcon, { backgroundColor: theme.backgroundElement }]}>
                <ThemedText style={styles.editEmoji}>✏️</ThemedText>
              </View>
            )}
          </Pressable>

          {/* 한눈에 보는 만남 정보: 언제 / 어디서 / 누구랑 */}
          <Card style={styles.facts}>
            <Fact
              icon="📅"
              label={
                session.endDate
                  ? `언제 · ${formatTripLength(session.meetAt, session.endDate)}`
                  : '언제'
              }>
              <ThemedText style={styles.factValue}>
                {session.endDate
                  ? `${formatTripRange(session.meetAt, session.endDate)}\n첫날 ${formatClock(session.meetAt)}`
                  : formatMeetAt(session.meetAt)}
              </ThemedText>
            </Fact>
            <Fact icon="📍" label="어디서">
              <ThemedText style={styles.factValue}>{session.area}</ThemedText>
            </Fact>
            {/* 만든 사람만: 언제·어디서 고치기 */}
            {isHost && !completed && (
              <Button
                size="sm"
                variant="outline"
                icon="✏️"
                label="만남 정보 고치기"
                onPress={() => setEditingWhen(true)}
                style={styles.selfStart}
              />
            )}
            <Fact icon="👥" label={`누구랑 (${participants.length}명)`}>
              <View style={styles.people}>
                {participants.map((p) => (
                  <PersonChip
                    key={p.id}
                    nickname={p.nickname}
                    isMe={p.id === myId}
                    isHost={p.userId === session.hostUserId}
                  />
                ))}
                {/* 친구가 이미 들어왔으면 초대 버튼은 작고 조용하게 */}
                {!completed && !alone && (
                  <Button
                    size="sm"
                    variant="soft"
                    icon="💌"
                    label="친구 초대하기"
                    onPress={() => handleInvite(session)}
                  />
                )}
              </View>
            </Fact>

            {/* 아직 나 혼자면 초대 버튼을 크게 (이 화면의 주인공 버튼) */}
            {main === 'invite' && (
              <View style={styles.invite}>
                <Button icon="💌" label="친구 초대하기" onPress={() => handleInvite(session)} />
                <ThemedText type="caption" themeColor="textSecondary" style={styles.centerText}>
                  링크를 받은 친구가 들어오면 같이 장소를 골라요
                </ThemedText>
              </View>
            )}

            {/* 만들 때 고른 취향 (장소 추천에 써요) */}
            {tasteLines.length > 0 && (
              <View style={[styles.tastes, { borderTopColor: theme.border }]}>
                {tasteLines.map((line) => (
                  <View
                    key={line}
                    style={[styles.tasteChip, { backgroundColor: theme.background }]}>
                    <ThemedText type="caption" themeColor="textSecondary">
                      {line}
                    </ThemedText>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </FadeIn>

        {/* ── 2. 일정 짜기: 지금 할 일 한 줄 + 타임라인 ── */}
        <View style={styles.section}>
          <SectionHeader
            title={completed ? '확정된 일정' : '일정 짜기'}
            hint={slots.length > 0 ? `${slots.length}개 중 ${confirmedCount}개 확정` : undefined}
            right={completed ? null : <LiveBadge />}
          />
          {!planError && (
            <View
              style={[styles.hint, { backgroundColor: theme.accentSoft }]}
              accessibilityLiveRegion="polite" // 안내가 바뀌면 화면 읽기 기능이 새로 읽어 줘요 (안드로이드)
            >
              <ThemedText style={styles.hintIcon}>{hint.icon}</ThemedText>
              <ThemedText type="smallBold" style={styles.flex}>
                {hint.text}
              </ThemedText>
            </View>
          )}
        </View>

        {planError ? (
          <Card tone="outline">
            <ThemedText type="smallBold">일정을 불러오지 못했어요</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {`인터넷 연결을 확인하고 다시 불러와 주세요.${
                __DEV__ ? '\n(개발용: Supabase에 004 명령문을 실행했는지 확인해 주세요)' : ''
              }`}
            </ThemedText>
            <Button
              size="sm"
              variant="soft"
              label="다시 불러오기"
              loading={refreshing}
              onPress={handleRefresh}
              style={styles.selfStart}
            />
          </Card>
        ) : (
          (() => {
            // 하루치 타임라인을 그려요. 당일치기면 하루만, 몇 박 며칠이면 일차 카드마다 하나씩.
            const days = tripDays(session.meetAt, session.endDate);
            const renderDay = (d: TripDay) => {
              const daySlots = slotsOfDay(session.meetAt, slots, d.index, days.length);
              const origin = dayOrigin(session.meetAt, d, daySlots, earlier[d.index] ?? 0);
              // 2일차부터: 아침 9시보다 더 이른 시간도 볼 수 있게 (새벽 5시까지)
              const canEarlier = d.index > 0 && !completed && origin.getHours() > EARLIEST_HOUR;
              return (
                <View style={styles.dayBody}>
                  {canEarlier && (
                    <Button
                      size="sm"
                      variant="ghost"
                      label="↑ 더 이른 시간 보기"
                      onPress={() =>
                        setEarlier((prev) => ({ ...prev, [d.index]: (prev[d.index] ?? 0) + 2 }))
                      }
                      style={styles.selfStart}
                    />
                  )}
                  <Timeline
                    meetAt={origin}
                    area={session.area}
                    tastes={session.tastes}
                    slots={daySlots}
                    picks={picks}
                    participants={participants}
                    myId={myId}
                    isHost={isHost}
                    completed={completed}
                    extraHours={extraHours}
                    onAddAt={(index) => setEditingAt(pointTime(origin, index))}
                    onPick={handlePick}
                    onConfirm={handleConfirm}
                    onDelete={handleDelete}
                    onResize={handleResize}
                    onEditTime={setResizing}
                    maxStepsFor={maxStepsFor}
                    startLabel={d.index === 0 ? undefined : null}
                  />
                </View>
              );
            };
            if (days.length === 1) return renderDay(days[0]);
            const current = Math.min(day, days.length - 1);
            return (
              <DayPager
                days={days}
                current={current}
                onChange={setDay}
                counts={days.map(
                  (d) =>
                    slots.filter(
                      (s) => dayIndexOf(session.meetAt, s.startAt, days.length) === d.index,
                    ).length,
                )}
                renderDay={renderDay}
              />
            );
          })()
        )}

        {/* ── 3. 아래 버튼: 주인공 버튼(primary)이 맨 위, 보조 버튼은 그 아래 ── */}
        {(showShare || showRoute || canComplete) && (
          <View style={styles.actions}>
            {main === 'complete' && completeButton}
            {/* 확정된 일정을 한 번에 공유하기 (모두에게 보여요) */}
            {showShare && (
              <Button
                variant={main === 'share' ? 'primary' : 'soft'}
                size={main === 'share' ? 'lg' : 'md'}
                icon="📋"
                label="확정 일정 공유하기"
                onPress={() => handleShareSummary(session)}
              />
            )}
            {/* 확정된 장소들을 카카오맵 길찾기로 잇기 (모두에게 보여요) */}
            {showRoute && (
              <Button
                variant="outline"
                size="md"
                icon="🗺️"
                label="카카오맵으로 전체 루트 보기"
                onPress={() => handleOpenRoute(routePoints)}
              />
            )}
            {canComplete && !completed && main !== 'complete' && completeButton}
            {/* 완료한 뒤 고칠 게 생기면: 만든 사람도, 초대받은 사람도 다시 고칠 수 있어요 */}
            {completed && !planError && (
              <Button
                variant="ghost"
                size="md"
                icon="✏️"
                label="다시 고치기"
                onPress={handleReopen}
              />
            )}
          </View>
        )}

        {/* ── 4. 맨 아래: 더 당기면 시간이 늘어나는 동그라미 (완료 전에만) ── */}
        {!completed && !planError && (
          // 웹은 화면 끝에서 더 당겨지지 않아서, 동그라미를 눌러도 늘어나게 했어요.
          <PullRing progress={pull} loading={extending} hours={EXTRA_HOURS} onPress={extendHours} />
        )}

        {/* ── 5. 만남 나가기 (만든 사람은 나갈 수 없어서 참여자에게만 보여요). 실수로 누르지 않게 맨 아래에 작게 ── */}
        {!isHost && myId && (
          <Button
            variant="ghost"
            size="sm"
            label="이 만남에서 나가기"
            onPress={handleLeave}
            style={styles.leave}
          />
        )}
      </ScrollView>

      {/* 일정 넣기 창 */}
      <SlotEditor
        startAt={editingAt}
        maxSteps={editingAt === null ? 1 : maxStepsFrom(editingAt, slots, 0)}
        onSubmit={handleAddSlot}
        onClose={() => setEditingAt(null)}
      />
      {/* 길이 바꾸기 창 (일정 시간 글자를 눌렀을 때) */}
      <SlotEditor
        startAt={resizing ? resizing.startAt : null}
        maxSteps={resizing ? maxStepsFor(resizing) : 1}
        fixedKind={resizing?.kind}
        initialSteps={resizing ? slotSteps(resizing) : undefined}
        onSubmit={(_kind, steps) => resizing && handleResize(resizing, steps)}
        onClose={() => setResizing(null)}
      />
      {/* 언제·어디서 고치기 창 (만든 사람만) */}
      <WhenWhereSheet
        value={
          editingWhen
            ? {
                meetAt: session.meetAt,
                endDate: session.endDate,
                area: session.area,
                tastes: session.tastes,
              }
            : null
        }
        onSubmit={(next) => handleWhenWhere(session, next)}
        onClose={() => setEditingWhen(false)}
      />
    </ThemedView>
  );
}

// ── 작은 부품들 (이 화면에서만 써요) ──

// 제목 위의 작은 뱃지. tone: accent(D-day) / success(완료) / muted(지난 만남)
function Badge({ label, tone }: { label: string; tone: 'accent' | 'success' | 'muted' }) {
  const theme = useTheme();
  const look = {
    accent: { backgroundColor: theme.accentSoft, color: theme.accentText },
    // 초록 글자는 작은 글씨에서 대비가 부족할 수 있어서, 바탕만 연한 초록 + 글자는 기본색
    success: { backgroundColor: alpha(theme.success, 0.16), color: theme.text },
    muted: { backgroundColor: theme.backgroundSelected, color: theme.text },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: look.backgroundColor }]}>
      <ThemedText type="caption" style={[styles.badgeText, { color: look.color }]}>
        {label}
      </ThemedText>
    </View>
  );
}

// 정보 한 줄: [그림] 작은 이름표(언제/어디서/누구랑) + 내용
function Fact({ icon, label, children }: { icon: string; label: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      <View style={[styles.factIcon, { backgroundColor: theme.background }]}>
        <ThemedText style={styles.factEmoji}>{icon}</ThemedText>
      </View>
      <View style={styles.factBody}>
        <ThemedText type="caption" themeColor="textSecondary">
          {label}
        </ThemedText>
        {children}
      </View>
    </View>
  );
}

// 함께하는 사람 한 명: 이름 첫 글자 동그라미 + 이름 + (나 / 만든 사람)
function PersonChip({
  nickname,
  isMe,
  isHost,
}: {
  nickname: string;
  isMe: boolean;
  isHost: boolean;
}) {
  const theme = useTheme();
  // Array.from: 이모지처럼 두 칸짜리 글자도 한 글자로 잘 잘라요
  const initial = Array.from(nickname)[0] ?? '?';
  return (
    <View
      accessible
      accessibilityLabel={`${nickname}${isMe ? ', 나' : ''}${isHost ? ', 만든 사람' : ''}`}
      style={[
        styles.person,
        {
          backgroundColor: theme.background,
          borderColor: isMe ? theme.accent : theme.border,
        },
      ]}>
      <View style={[styles.avatar, { backgroundColor: isMe ? theme.accent : theme.accentSoft }]}>
        <ThemedText type="smallBold" style={{ color: isMe ? theme.onAccent : theme.accentText }}>
          {initial}
        </ThemedText>
      </View>
      <ThemedText type="smallBold" numberOfLines={1} style={styles.personName}>
        {nickname}
      </ThemedText>
      {isMe && (
        <ThemedText type="caption" style={{ color: theme.accentText }}>
          나
        </ThemedText>
      )}
      {isHost && (
        <ThemedText type="caption" themeColor="textSecondary">
          만든 사람
        </ThemedText>
      )}
    </View>
  );
}

// "실시간 반영" 표시: 친구가 고르거나 확정하면 이 화면에 바로 보인다는 뜻 (초록 점)
// 계속 깜빡이는 움직임은 앱 전체에 하나(홈 하트)만 두기로 해서, 점은 가만히 있어요.
function LiveBadge() {
  const theme = useTheme();
  return (
    <View style={styles.live}>
      <View style={[styles.liveDot, { backgroundColor: theme.success }]} />
      <ThemedText type="caption" themeColor="textSecondary">
        실시간 반영
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centerText: { textAlign: 'center' },
  selfStart: { alignSelf: 'flex-start' },
  dayBody: { gap: Spacing.two },
  pullDown: { alignItems: 'center', justifyContent: 'center', height: 36 },
  leave: { alignSelf: 'center', marginTop: Spacing.four },
  pressed: { opacity: 0.6 },
  content: { padding: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.five * 2 },

  // 머리
  header: { gap: Spacing.three },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  badge: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  badgeText: { fontWeight: 800 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  editIcon: {
    width: 44, // 손가락으로 누르기 좋은 최소 크기
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editEmoji: { fontSize: 18, lineHeight: 24 },

  // 언제·어디서·누구랑 카드
  facts: { gap: Spacing.three },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  factIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  factEmoji: { fontSize: 18, lineHeight: 24 },
  factBody: { flex: 1, gap: Spacing.half },
  factValue: { fontSize: 17, lineHeight: 24, fontWeight: 700 },
  people: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1.5,
    borderRadius: Radius.pill,
    paddingVertical: Spacing.one,
    paddingLeft: Spacing.one,
    paddingRight: Spacing.three,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personName: { maxWidth: 120 },
  invite: { gap: Spacing.two },
  tastes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tasteChip: {
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },

  // 일정 짜기
  section: { gap: Spacing.two },
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingBottom: Spacing.one,
  },
  liveDot: { width: 8, height: 8, borderRadius: Radius.pill },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  hintIcon: { fontSize: 18, lineHeight: 24 },

  // 아래 버튼
  actions: { gap: Spacing.two },
});

// 손가락의 화면 높이(pageY)를 꺼내요.
// 아이폰 앱은 nativeEvent.pageY에 바로 있지만, 웹 브라우저의 터치 이벤트에는 pageY가 없고
// touches(지금 닿아 있는 손가락들) 목록 안에 들어 있어요. (손을 뗄 때는 changedTouches)
function touchY(event: GestureResponderEvent): number {
  const native = event.nativeEvent as GestureResponderEvent['nativeEvent'] & {
    touches?: ArrayLike<{ pageY: number }>;
    changedTouches?: ArrayLike<{ pageY: number }>;
  };
  return native.pageY ?? native.touches?.[0]?.pageY ?? native.changedTouches?.[0]?.pageY ?? 0;
}
