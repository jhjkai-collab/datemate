// ⭐ 만남 화면: 만남 정보 + 함께하는 사람 + 점선 타임라인 일정
// 파일 이름의 [id] 는 "이 자리에 아무 값이나 올 수 있다"는 뜻이에요. (동적 경로)
// 예: 주소가 /session/3f9c1e2a-... 이면 id = "3f9c1e2a-..." 가 돼요.
//
// 타임라인 사용법
//  1) 만나는 시간부터 1시간 간격 점이 아래로 이어져요. 끝은 없고, "일정 완료" 전까지 계속 늘어나요.
//  2) 점의 "＋ 일정 넣기" → 밥 / 카페·술 / 놀거리 + 몇 시간
//  3) 칸마다 장소 카드를 좌우로 넘기며 각자 하나씩 골라요. 누가 뭘 골랐는지 서로 보여요.
//  4) 확정은 따로: 만든 사람이 칸마다 "확정"을 눌러요. 다 정했으면 "일정 완료하기".
// 아직 참여하지 않은 사람이 이 화면에 오면 참여 화면(/join/id)으로 보내요.
import * as Linking from 'expo-linking';
import { Redirect, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';

import { PullRing } from '@/components/pull-ring';
import { SlotEditor } from '@/components/slot-editor';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Timeline } from '@/components/timeline';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Pick, PlaceSummary, Slot, SlotKind } from '@/types/plan';
import type { Place } from '@/types/place';
import { formatMeetAt, formatTasteLines, TITLE_MAX } from '@/utils/format';
import { findMyParticipantId, listParticipants, type Participant } from '@/utils/participants';
import {
  addSlot,
  confirmSlot,
  deleteSlot,
  resizeSlot,
  listPicks,
  listSlots,
  pickPlace,
  setCompleted,
  summarize,
} from '@/utils/plan';
import { getSession, updateTitle, type Session } from '@/utils/sessions';
import type { RoutePoint } from '@/utils/map-links';
import { openKakaoRoute } from '@/utils/open-route';
import { askConfirm, askText, showAlert } from '@/utils/dialog';
import { shareText } from '@/utils/share-link';

import { estimateTravel } from '@/utils/travel';
import {
  EXTRA_HOURS,
  formatClock,
  maxStepsFrom,
  overlaps,
  pointIndex,
  pointTime,
  slotSteps,
} from '@/utils/timeline';
import { supabase } from '@/lib/supabase';

const PULL_DISTANCE = 90; // 이만큼(픽셀) 더 당겨야 동그라미가 다 차요

// 개발 중에만 진짜 오류 내용을 붙여서 보여 줘요. (원인 찾기용)
function errorDetail(error: unknown): string {
  return __DEV__ && error instanceof Object && 'message' in error
    ? `\n(${String(error.message)})`
    : '';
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
  const [editingIndex, setEditingIndex] = useState<number | null>(null); // 일정 넣기 창을 연 칸 번호
  const [resizing, setResizing] = useState<Slot | null>(null); // 길이 바꾸기 창을 연 일정
  const [refreshing, setRefreshing] = useState(false);
  // 마지막 일정 뒤로 보여 줄 빈 시간 수. 처음엔 4시간, 화면 끝까지 내리면 4시간씩 늘어나요.
  const [extraHours, setExtraHours] = useState(EXTRA_HOURS);
  const [pull, setPull] = useState(0); // 맨 아래에서 얼마나 더 당겼는지 (0~1)
  const [extending, setExtending] = useState(false); // 시간을 늘리는 중인지
  // useRef: 화면을 다시 그리지 않고 값만 기억하는 상자. "지금 저장 중인지" 표시에 써요.
  const busy = useRef(false);
  // 웹에서 "밑으로 끌기"를 계산할 때 쓰는 상자들
  const scrollRef = useRef<ScrollViewInstance>(null); // 스크롤 화면 자체
  const touchStartY = useRef<number | null>(null); // 맨 아래에서 손가락을 댄 높이 (아니면 null)

  // 만남 + 참여자 + 일정 칸 + 각자 고른 장소를 불러와요.
  const loadAll = useCallback(async () => {
    const [session, people] = await Promise.all([getSession(id), listParticipants(id)]);
    setState(session ?? 'notFound');
    setParticipants(people);
    try {
      const nextSlots = await listSlots(id);
      setSlots(nextSlots);
      setPicks(await listPicks(nextSlots.map((s) => s.id))); // 고른 장소는 칸 id가 있어야 찾을 수 있어요
      setPlanError(false);
    } catch (error) {
      console.warn('일정 불러오기 실패:', error);
      setPlanError(true);
    }
  }, [id]);

  // 화면이 열리면: 내가 참여했는지 확인 → 전부 불러오기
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
  }, [id, loadAll]);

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

  // 저장 작업 공통 도우미: 저장 → 새로 불러오기, 실패하면 안내
  async function saveAndReload(action: () => Promise<void>, failTitle: string) {
    busy.current = true;
    try {
      await action();
      await loadAll();
    } catch (error) {
      console.warn(failTitle, error);
      showAlert(failTitle, `잠시 후 다시 해 주세요.${errorDetail(error)}`);
    } finally {
      busy.current = false;
    }
  }

  // 일정 넣기 창에서 "일정 넣기"를 눌렀을 때
  function handleAddSlot(session: Session, kind: SlotKind, steps: number) {
    if (editingIndex === null) return;
    if (overlaps(session.meetAt, slots, editingIndex, steps)) {
      showAlert('다른 일정과 겹쳐요', '시간을 줄이거나 다른 시간에 넣어 주세요.');
      return;
    }
    const startAt = pointTime(session.meetAt, editingIndex);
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
      showAlert('고르지 못했어요', `잠시 후 다시 눌러 주세요.${errorDetail(error)}`);
    } finally {
      busy.current = false;
    }
  }

  // 확정 / 변경 / 취소 (만든 사람만). place가 null이면 취소예요.
  async function handleConfirm(slot: Slot, place: PlaceSummary | null) {
    // 확정·변경은 묻지 않고 바로 저장해요.
    if (place) {
      saveAndReload(() => confirmSlot(slot.id, place), '저장하지 못했어요');
      return;
    }
    // 확정 취소만 한 번 물어봐요. (실수로 눌러서 지워지지 않게)
    const ok = await askConfirm({
      title: '확정을 취소할까요?',
      message: slot.confirmed?.name,
      okText: '확정 취소',
      destructive: true,
    });
    if (ok) saveAndReload(() => confirmSlot(slot.id, null), '저장하지 못했어요');
  }

  // 일정 길이 바꾸기 (손잡이를 끌거나, 길이 바꾸기 창에서). steps = 새 길이(30분 칸 수)
  function handleResize(slot: Slot, steps: number) {
    if (steps === slotSteps(slot)) return; // 그대로면 저장할 필요 없어요
    // 화면부터 바로 바꾸고(빠르게 느껴지게), 서버에 저장해요. 실패하면 다시 불러와서 되돌려요.
    const endAt = pointTime(slot.startAt, steps);
    setSlots(slots.map((s) => (s.id === slot.id ? { ...s, endAt } : s)));
    saveAndReload(
      () => resizeSlot(slot.id, endAt),
      '시간을 바꾸지 못했어요 (Supabase에 011 명령문을 실행했는지 확인해 주세요)',
    );
  }

  // 이 일정이 늘어날 수 있는 최대 칸 수 (자기 자신은 빼고, 다음 일정 전까지)
  function maxStepsFor(meetAt: Date, slot: Slot): number {
    const others = slots.filter((s) => s.id !== slot.id);
    return maxStepsFrom(meetAt, others, pointIndex(meetAt, slot.startAt));
  }

  async function handleDelete(slot: Slot) {
    const ok = await askConfirm({
      title: '이 일정을 지울까요?',
      message: '이 칸에서 각자 고른 장소도 같이 지워져요.',
      okText: '삭제',
      destructive: true,
    });
    if (ok) saveAndReload(() => deleteSlot(slot.id), '지우지 못했어요');
  }

  // 확정된 일정을 한 번에 공유: "19:00 농민백암순대 → 20:00 보드게임" 같은 글을 카톡 등으로 보내요.
  async function handleShareSummary(session: Session) {
    const lines = slots
      .filter((slot) => slot.confirmed)
      .map((slot) => `${formatClock(slot.startAt)} ${slot.confirmed!.name}`);
    const url = Linking.createURL(`/session/${session.id}`);
    await shareText(
      `✨ ${session.title}\n📅 ${formatMeetAt(session.meetAt)}\n\n${lines.join('\n')}\n\n${url}`,
    );
  }

  // 카카오맵으로 전체 루트 보기: 확정된 장소들을 시간 순서대로 이어요.
  function handleOpenRoute(points: RoutePoint[]) {
    // 모든 구간이 걸어갈 거리면 도보, 하나라도 멀면 대중교통으로 열어요.
    const allWalk = points.slice(1).every((p, i) => estimateTravel(points[i], p).mode === 'walk');
    const mode = allWalk ? 'foot' : 'publictransit';
    if (points.length > 4) {
      showAlert(
        '카카오맵은 한 번에 4곳까지만 이을 수 있어요',
        '앞의 4곳을 먼저 열게요. 나머지는 타임라인의 구간별 "길찾기"를 눌러 주세요.',
      );
      openKakaoRoute(points.slice(0, 4), mode);
      return;
    }
    openKakaoRoute(points, mode);
  }

  // 일정 완료 / 다시 편집
  async function handleComplete(done: boolean) {
    if (done && slots.some((s) => !s.confirmed)) {
      const ok = await askConfirm({
        title: '아직 확정 안 된 일정이 있어요',
        message: '그래도 완료할까요? 확정 안 된 칸은 "미정"으로 남아요.',
        okText: '완료',
      });
      if (ok) saveAndReload(() => setCompleted(id, true), '완료하지 못했어요');
      return;
    }
    saveAndReload(() => setCompleted(id, done), done ? '완료하지 못했어요' : '바꾸지 못했어요');
  }

  // (웹) 지금 스크롤이 맨 아래인지. getScrollableNode(): 웹에서 진짜 스크롤 상자(div)를 꺼내요.
  function isAtBottom(): boolean {
    const node = scrollRef.current?.getScrollableNode() as HTMLElement | undefined;
    if (!node) return false;
    return node.scrollTop + node.clientHeight >= node.scrollHeight - 4;
  }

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
    const next = await askText('만남 제목 (비우면 자동 제목)', session.title);
    if (next === null) return; // 취소
    saveAndReload(() => updateTitle(id, next.slice(0, TITLE_MAX)), '제목을 바꾸지 못했어요');
  }

  // "친구 초대하기": 참여 화면 링크를 만들어서 아이폰 공유 창을 띄워요.
  async function handleInvite(session: Session) {
    const url = Linking.createURL(`/join/${session.id}`);
    // 아이폰은 공유 창, 웹은 공유 창 또는 링크 복사 (utils/share-link)
    await shareText(
      `${session.hostNickname}님이 datemate 만남에 초대했어요!\n✨ ${session.title}\n📅 ${formatMeetAt(session.meetAt)}\n📍 ${session.area}\n\n${url}`,
    );
  }

  if (state === 'notJoined') return <Redirect href={`/join/${id}`} />;

  if (state === 'loading') {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  if (state === 'error' || state === 'notFound') {
    return (
      <ThemedView style={styles.center}>
        <ThemedText themeColor="textSecondary">
          {state === 'error'
            ? '만남을 불러오지 못했어요. 인터넷을 확인해 주세요.'
            : '없는 만남이에요.'}
        </ThemedText>
      </ThemedView>
    );
  }

  const session = state;
  const completed = session.completedAt !== null;
  // 확정·삭제·완료는 만남을 만든 사람만 (내 참여자 닉네임이 만든 사람과 같은지)
  const isHost = participants.find((p) => p.id === myId)?.nickname === session.hostNickname;
  // 확정되고 좌표가 있는 장소들 (시간 순서). 2곳 이상이면 "전체 루트" 버튼이 보여요.
  const routePoints: RoutePoint[] = slots.flatMap((s) =>
    s.confirmed?.coords ? [{ name: s.confirmed.name, ...s.confirmed.coords }] : [],
  );

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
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
        // ── 웹 전용 "밑으로 끌기" ──
        // 웹은 화면 끝에서 고무줄처럼 더 내려가지 않아서 onScroll로는 못 재요.
        // 대신 맨 아래에서 손가락을 위로 민 거리(= 화면을 밑으로 끈 거리)를 직접 재요.
        onTouchStart={(event) => {
          if (Platform.OS !== 'web' || completed || extending) return;
          touchStartY.current = isAtBottom() ? event.nativeEvent.pageY : null;
        }}
        onTouchMove={(event) => {
          if (touchStartY.current === null) return;
          const dragged = touchStartY.current - event.nativeEvent.pageY; // 위로 민 거리
          setPull(Math.max(0, Math.min(1, dragged / PULL_DISTANCE)));
        }}
        onTouchEnd={() => {
          if (touchStartY.current === null) return;
          touchStartY.current = null;
          if (pull >= 1) extendHours();
          else setPull(0); // 덜 끌었거나 다시 내렸으면 취소
        }}>
        {/* 만남 제목. 만든 사람은 눌러서 바꿀 수 있어요 */}
        <Pressable
          disabled={!isHost}
          onPress={() => handleRename(session)}
          style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <ThemedText type="subtitle">{session.title}</ThemedText>
          {isHost && (
            <ThemedText type="small" themeColor="textSecondary">
              ✏️ 눌러서 제목 바꾸기
            </ThemedText>
          )}
        </Pressable>

        {/* 만남 정보 카드 */}
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText>📅 {formatMeetAt(session.meetAt)}</ThemedText>
          <ThemedText>📍 {session.area}</ThemedText>
          {formatTasteLines(session.tastes).map((line) => (
            <ThemedText key={line}>{line}</ThemedText>
          ))}
          <ThemedText type="small" themeColor="textSecondary" style={styles.host}>
            만든 사람: {session.hostNickname}
          </ThemedText>
        </View>

        {/* 함께하는 사람 + 초대 */}
        <View style={styles.section}>
          <ThemedText type="smallBold">함께하는 사람 ({participants.length}명)</ThemedText>
          <ThemedText>{participants.map((p) => p.nickname).join(', ')}</ThemedText>
          {!completed && (
            <Pressable
              onPress={() => handleInvite(session)}
              style={({ pressed }) => [
                styles.blueButton,
                { backgroundColor: theme.accent },
                pressed && { opacity: 0.7 },
              ]}>
              <ThemedText style={styles.whiteText}>💌 친구 초대하기</ThemedText>
            </Pressable>
          )}
        </View>

        {/* 타임라인 일정 */}
        <View style={styles.section}>
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            {completed ? '✅ 확정된 일정' : '🗓️ 일정 짜기'}
          </ThemedText>
          {!completed && (
            <ThemedText type="small" themeColor="textSecondary">
              시간 점의 ＋를 눌러 일정을 넣고, 카드를 넘기며 각자 골라 주세요. 친구가 고르면 바로
              반영돼요.{isHost ? '\n정해지면 카드의 "확정"을 눌러 주세요.' : ''}
            </ThemedText>
          )}
        </View>

        {planError ? (
          <ThemedText themeColor="textSecondary">
            일정을 불러오지 못했어요. (Supabase에 004 명령문을 실행했는지 확인해 주세요)
          </ThemedText>
        ) : (
          <Timeline
            meetAt={session.meetAt}
            area={session.area}
            tastes={session.tastes}
            slots={slots}
            picks={picks}
            participants={participants}
            myId={myId}
            isHost={isHost}
            completed={completed}
            extraHours={extraHours}
            onAddAt={setEditingIndex}
            onPick={handlePick}
            onConfirm={handleConfirm}
            onDelete={handleDelete}
            onResize={handleResize}
            onEditTime={setResizing}
            maxStepsFor={(slot) => maxStepsFor(session.meetAt, slot)}
          />
        )}

        {/* 확정된 장소들을 카카오맵 길찾기로 잇기 (모두에게 보여요) */}
        {routePoints.length >= 2 && (
          <Pressable
            onPress={() => handleOpenRoute(routePoints)}
            style={({ pressed }) => [
              styles.outlineButton,
              { borderColor: theme.accent },
              pressed && { opacity: 0.7 },
            ]}>
            <ThemedText style={[styles.blueText, { color: theme.accent }]}>
              🗺️ 카카오맵으로 전체 루트 보기
            </ThemedText>
          </Pressable>
        )}

        {/* 확정된 일정이 하나라도 있으면: 일정 한 번에 공유하기 */}
        {slots.some((slot) => slot.confirmed) && (
          <Pressable
            onPress={() => handleShareSummary(session)}
            style={({ pressed }) => [
              styles.outlineButton,
              { borderColor: theme.accent },
              pressed && { opacity: 0.7 },
            ]}>
            <ThemedText style={[styles.blueText, { color: theme.accent }]}>
              📋 확정 일정 공유하기
            </ThemedText>
          </Pressable>
        )}

        {/* 일정 완료 / 다시 편집 (만든 사람만) */}
        {isHost && !planError && slots.length > 0 && (
          <Pressable
            onPress={() => handleComplete(!completed)}
            style={({ pressed }) => [
              completed ? styles.outlineButton : styles.blueButton,
              completed ? { borderColor: theme.accent } : { backgroundColor: theme.accent },
              pressed && { opacity: 0.7 },
            ]}>
            <ThemedText
              style={completed ? [styles.blueText, { color: theme.accent }] : styles.whiteText}>
              {completed ? '✏️ 다시 편집하기' : '✅ 일정 완료하기'}
            </ThemedText>
          </Pressable>
        )}
        {/* 맨 아래: 더 당기면 시간이 늘어나는 동그라미 (완료 전에만) */}
        {!completed && !planError && (
          // 웹은 화면 끝에서 더 당겨지지 않아서, 동그라미를 눌러도 늘어나게 했어요.
          <PullRing progress={pull} loading={extending} hours={EXTRA_HOURS} onPress={extendHours} />
        )}
      </ScrollView>

      {/* 일정 넣기 창 */}
      <SlotEditor
        startAt={editingIndex === null ? null : pointTime(session.meetAt, editingIndex)}
        maxSteps={editingIndex === null ? 1 : maxStepsFrom(session.meetAt, slots, editingIndex)}
        onSubmit={(kind, steps) => handleAddSlot(session, kind, steps)}
        onClose={() => setEditingIndex(null)}
      />
      {/* 길이 바꾸기 창 (일정 시간 글자를 눌렀을 때) */}
      <SlotEditor
        startAt={resizing ? resizing.startAt : null}
        maxSteps={resizing ? maxStepsFor(session.meetAt, resizing) : 1}
        fixedKind={resizing?.kind}
        initialSteps={resizing ? slotSteps(resizing) : undefined}
        onSubmit={(_kind, steps) => resizing && handleResize(resizing, steps)}
        onClose={() => setResizing(null)}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  content: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.five * 2 },
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  host: { marginTop: Spacing.two },
  section: { gap: Spacing.two },
  sectionTitle: { marginTop: Spacing.two },
  blueButton: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineButton: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteText: { color: '#ffffff', fontWeight: 700 },
  blueText: { fontWeight: 700 }, // 색은 테마 색 (화면 쪽에서)
});
