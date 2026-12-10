// ⭐ 마이 화면
// 위에서부터: 내 정보 카드(닉네임·카카오 상태·한눈 통계) → 가입 안내(조건부)
//   → 📅 다가오는 만남 → 🗓️ 지난 만남 → ❤️ 저장한 장소 → 🎨 테마 → 👤 계정
// 자주 보는 것(내 만남)은 위에, 가끔 바꾸는 설정(테마·계정)은 아래에 뒀어요.
// 만남을 누르면 그 만남 화면으로 가요. 아이폰은 왼쪽으로 밀어서, 웹은 ✕를 눌러 목록에서 지워요.
// 지난 만남을 다시 열어 본 적이 있는 사람에게만 "가입하면 기록이 남아요" 안내를 보여 줘요.
// 가입은 강요하지 않아요. "다시 보지 않기"를 누르면 다시 안 보여요.
// 가입 = 카카오 계정 붙이기 (lib/kakao-login.ts). 기기를 바꾸면 맨 아래 "카카오로 로그인"으로 기록을 되찾아요.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FavoriteList } from '@/components/favorite-list';
import { SwipeRow } from '@/components/swipe-row';
import { ThemePicker } from '@/components/theme-picker';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  Button,
  Card,
  EmptyState,
  FadeIn,
  PressableScale,
  SectionHeader,
} from '@/components/ui-kit';
import { SLOT_KINDS } from '@/constants/slot-kinds';
import { Motion, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import {
  AlreadyLinkedError,
  connectKakao,
  finishPendingLogin,
  getAccount,
  loginWithKakao,
  changeNickname,
  logoutKakao,
  type Account,
} from '@/lib/kakao-login';
import type { Slot } from '@/types/plan';
import { askConfirm, askText, showAlert } from '@/utils/dialog';
import { listFavorites, removeFavorite, type Favorite } from '@/utils/favorites';
import { daysFrom, formatDday, formatMeetAt, formatWeekday } from '@/utils/format';
import { formatTripLength, formatTripRange } from '@/utils/trip-days';
import { validateNickname } from '@/utils/nickname';
import { syncMyParticipations } from '@/utils/participants';
import { listSlotsForSessions } from '@/utils/plan';
import { listSessionsByIds, type Session } from '@/utils/sessions';
import {
  addHistoryRevisit,
  dismissSignupBanner,
  hideSession,
  listJoinedSessionIds,
  loadNickname,
  shouldShowSignupBanner,
} from '@/utils/storage';
import { formatClock } from '@/utils/timeline';

const PAST_PREVIEW = 5; // 지난 만남은 처음에 5개만 보여 줘요 (나머지는 "더 보기")
const DATE_TILE = 52; // 만남 카드 왼쪽 날짜 상자의 너비
// 웹은 카드 오른쪽 위에 ✕ 버튼이 겹쳐요. 제목이 그 밑으로 들어가지 않게 자리를 비워 둬요
const WEB_CLOSE_SPACE = Platform.OS === 'web' ? Spacing.five : 0;

export default function MyScreen() {
  const theme = useTheme();
  // 'loading' = 불러오는 중, 'error' = 실패, Session[] = 내 만남 목록
  const [sessions, setSessions] = useState<'loading' | 'error' | Session[]>('loading');
  const [slotsBySession, setSlotsBySession] = useState<Record<string, Slot[]>>({}); // 만남별 일정
  const [showBanner, setShowBanner] = useState(false);
  const [account, setAccount] = useState<Account | null>(null); // 카카오 연결 상태
  const [nickname, setNickname] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Favorite[]>([]); // ❤️ 저장한 장소
  const [now, setNow] = useState<Date | null>(null); // 목록을 불러온 시각 (다가오는/지난 만남을 나누는 기준)
  const [showAllPast, setShowAllPast] = useState(false); // 지난 만남을 전부 펼쳤는지

  // useFocusEffect: 이 탭이 "화면에 보일 때마다" 실행돼요.
  // (useEffect는 처음 한 번뿐이라, 새 만남을 만들고 돌아왔을 때 목록이 안 바뀌어요)
  const load = useCallback(async () => {
    try {
      // 데이터베이스에 있는 "내 참여 기록"을 먼저 폰에 받아 와요 (폰을 바꿨을 때 기록 되찾기)
      await syncMyParticipations().catch((error) => console.warn('기록 동기화 실패:', error));
      setNow(new Date()); // "오늘"을 다시 재요 (자정을 넘겨 다시 열어도 맞게)
      setAccount(await getAccount());
      setNickname(await loadNickname());
      // 저장한 장소는 010 명령문 전이면 실패해요. 그래도 나머지는 보이게 해요
      setFavorites(await listFavorites().catch(() => []));
      const ids = await listJoinedSessionIds();
      setSessions(await listSessionsByIds(ids));
      // 일정은 못 불러와도(004 명령문 전) 목록은 보이게 해요
      setSlotsBySession(await listSlotsForSessions(ids).catch(() => ({})));
      setShowBanner(await shouldShowSignupBanner());
    } catch (error) {
      console.warn('기록 불러오기 실패:', error);
      setSessions('error');
    }
  }, []);

  // 화면이 보일 때마다: 카카오에서 막 돌아왔으면 결과를 알려 주고, 목록을 불러와요.
  // (웹은 카카오에 다녀오면 페이지가 새로 열려서, 여기서 결과를 처리해요)
  useFocusEffect(
    useCallback(() => {
      (async () => reportKakao(await finishPendingLogin(), load))();
    }, [load]),
  );

  // 만남을 누르면: "다시 봤다"고 기억해 두고 → 그 만남 화면으로 이동
  async function openSession(sessionId: string) {
    await addHistoryRevisit();
    router.push(`/session/${sessionId}`);
  }

  // 오류가 났을 때 "다시 불러오기"
  function retry() {
    setSessions('loading');
    load();
  }

  // 목록에서 지우기: 한 번 묻고, 이 기기의 목록에서만 빼요 (친구 화면은 그대로)
  // 지웠으면 true. 화면 목록에서 빼는 건 줄이 접히는 애니메이션이 끝난 뒤(dropSession)예요.
  async function handleHide(session: Session): Promise<boolean> {
    const ok = await askConfirm({
      title: '이 만남을 목록에서 지울까요?',
      message: `${session.title}\n내 목록에서만 사라지고, 친구들 화면에는 그대로 남아요.`,
      okText: '지우기',
      destructive: true,
    });
    if (!ok) return false;
    await hideSession(session.id);
    return true;
  }

  // 화면 목록에서 빼기
  function dropSession(sessionId: string) {
    setSessions((prev) => (Array.isArray(prev) ? prev.filter((x) => x.id !== sessionId) : prev));
  }

  async function handleDismiss() {
    await dismissSignupBanner();
    setShowBanner(false);
  }

  // 닉네임 바꾸기: 새 닉네임을 묻고, 규칙에 맞으면 바꿔요 (참여한 만남들의 닉네임도 같이)
  async function handleRename() {
    const input = await askText('새 닉네임 (한글·영문·숫자 2~10자)', nickname ?? '');
    if (input === null) return; // 취소
    const name = input.trim();
    const check = validateNickname(name);
    if (!check.ok) {
      showAlert('닉네임을 바꾸지 못했어요', check.message);
      return;
    }
    await changeNickname(name);
    await load();
  }

  // 저장한 장소 지우기 (화면에서 먼저 빼고, 실패하면 다시 불러와요)
  async function handleRemoveFavorite(favorite: Favorite) {
    setFavorites((prev) => prev.filter((f) => f.placeId !== favorite.placeId));
    try {
      await removeFavorite(favorite.placeId);
    } catch (error) {
      console.warn('저장 취소 실패:', error);
      showAlert('저장을 취소하지 못했어요', '인터넷 연결을 확인하고 다시 눌러 주세요.');
      await load();
    }
  }

  async function handleLogout() {
    const ok = await askConfirm({
      title: '로그아웃할까요?',
      message:
        '이 기기에서는 만남과 저장한 장소가 보이지 않게 돼요. 카카오 계정에는 그대로 남아서, 다시 로그인하면 돌아와요.',
      okText: '로그아웃',
    });
    if (!ok) return;
    await logoutKakao();
    await load();
  }

  // ── 만남 목록 나누기 ──
  // 오늘 이후(오늘 포함) = 다가오는 만남 (가까운 날부터) / 어제까지 = 지난 만남 (최근부터)
  const list = Array.isArray(sessions) ? sessions : [];
  const upcoming = now
    ? list
        .filter((s) => daysFrom(now, s.endDate ?? s.meetAt) >= 0) // 몇 박 며칠은 마지막 날까지 "다가오는"
        .sort((a, b) => a.meetAt.getTime() - b.meetAt.getTime())
    : [];
  const past = now ? list.filter((s) => daysFrom(now, s.endDate ?? s.meetAt) < 0) : list;
  const shownPast = showAllPast ? past : past.slice(0, PAST_PREVIEW);
  // 밀어서 지우기는 눈에 안 보이는 기능이라 한 줄로 알려 줘요 (웹은 ✕가 보여서 필요 없어요)
  const swipeHint = Platform.OS === 'web' ? undefined : '왼쪽으로 밀면 목록에서 지울 수 있어요';

  function renderMeeting(session: Session, isUpcoming: boolean) {
    return (
      <MeetingRow
        key={session.id}
        session={session}
        slots={slotsBySession[session.id] ?? []}
        dday={isUpcoming && now ? formatDday(session.meetAt, now) : null}
        onOpen={() => openSession(session.id)}
        onHide={() => handleHide(session)}
        onGone={() => dropSession(session.id)}
      />
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* 화면 등장 애니메이션은 여기 한 번만 */}
          <FadeIn style={styles.stack}>
            <ThemedText type="title">마이</ThemedText>

            {/* 1) 내 정보 카드 */}
            <ProfileCard
              nickname={nickname}
              account={account}
              sessions={list}
              favoriteCount={favorites.length}
              onRename={handleRename}
            />

            {/* 2) 가입 안내: 지난 만남을 다시 본 사람에게만, 닫으면 다시 안 보여요. 가입한 사람은 안 보여요 */}
            {showBanner && account && !account.kakao && (
              <SignupBanner onConnect={() => kakaoConnect(load)} onDismiss={handleDismiss} />
            )}

            {/* 3) 내 만남 */}
            {list.length === 0 ? (
              <View>
                <SectionHeader title="🗓️ 내 만남" />
                {sessions === 'loading' ? (
                  <ActivityIndicator color={theme.accent} style={styles.loading} />
                ) : sessions === 'error' ? (
                  <Card tone="outline">
                    <ThemedText type="small" themeColor="textSecondary">
                      만남 목록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 불러와 주세요.
                    </ThemedText>
                    <Button
                      variant="soft"
                      size="sm"
                      label="다시 불러오기"
                      onPress={retry}
                      style={styles.selfStart}
                    />
                  </Card>
                ) : (
                  <Card tone="outline">
                    <EmptyState
                      emoji="🗓️"
                      title="아직 만남이 없어요"
                      body="만남을 만들고 링크로 친구를 초대해 보세요."
                      action={
                        <Button
                          size="md"
                          label="만남 만들기"
                          onPress={() => router.push('/session/new')}
                        />
                      }
                    />
                  </Card>
                )}
              </View>
            ) : (
              <>
                {upcoming.length > 0 && (
                  <View>
                    <SectionHeader title="📅 다가오는 만남" hint={swipeHint} />
                    {upcoming.map((session) => renderMeeting(session, true))}
                  </View>
                )}
                {past.length > 0 && (
                  <View>
                    <SectionHeader
                      title="🗓️ 지난 만남"
                      hint={upcoming.length > 0 ? undefined : swipeHint}
                    />
                    {shownPast.map((session) => renderMeeting(session, false))}
                    {past.length > PAST_PREVIEW && (
                      <Button
                        variant="ghost"
                        size="sm"
                        label={
                          showAllPast ? '접기' : `지난 만남 ${past.length - PAST_PREVIEW}개 더 보기`
                        }
                        onPress={() => setShowAllPast(!showAllPast)}
                        style={styles.selfCenter}
                      />
                    )}
                  </View>
                )}
              </>
            )}

            {/* 4) 저장한 장소 */}
            <View>
              <SectionHeader
                title="❤️ 저장한 장소"
                hint={favorites.length > 0 ? '누르면 카카오맵에서 열려요' : undefined}
              />
              <FavoriteList favorites={favorites} onRemove={handleRemoveFavorite} />
            </View>

            {/* 5) 테마: 누르면 앱 전체 색이 바로 바뀌어요 */}
            <View>
              <SectionHeader title="🎨 테마" />
              <ThemePicker />
            </View>

            {/* 6) 계정: 로그인·로그아웃은 조용히 맨 아래에 */}
            {account && (
              <View>
                <SectionHeader title="👤 계정" />
                <AccountCard
                  account={account}
                  onLogin={() => kakaoLogin(load)}
                  onLogout={handleLogout}
                />
              </View>
            )}
          </FadeIn>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

// ── 내 정보 카드 ──
// [프로필 동그라미] 닉네임 ✏️ (누르면 바꾸기)
//                  [✅ 카카오 연결됨]
// [만남 12번] [저장한 장소 5곳] [자주 만난 곳 강남역]
function ProfileCard({
  nickname,
  account,
  sessions,
  favoriteCount,
  onRename,
}: {
  nickname: string | null;
  account: Account | null;
  sessions: Session[];
  favoriteCount: number;
  onRename: () => void;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.profileCard}>
      <View style={styles.profileRow}>
        {/* 닉네임 첫 글자로 만든 동그란 프로필 */}
        <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
          <ThemedText style={[styles.avatarText, { color: theme.onAccent }]}>
            {nickname ? nickname.slice(0, 1).toUpperCase() : '🙂'}
          </ThemedText>
        </View>
        <View style={styles.profileInfo}>
          {/* 닉네임을 누르면 바꿀 수 있어요 (✏️ 가 그 표시예요) */}
          <PressableScale
            onPress={onRename}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`닉네임 바꾸기. 지금 닉네임 ${nickname ?? ''}`}
            style={styles.nameButton}>
            <ThemedText type="subtitle" numberOfLines={1} style={styles.shrink}>
              {nickname ?? ''}
            </ThemedText>
            <View style={[styles.editIcon, { backgroundColor: theme.background }]}>
              <ThemedText style={styles.editEmoji}>✏️</ThemedText>
            </View>
          </PressableScale>
          {account && <Badge label={account.kakao ? '✅ 카카오 연결됨' : '로그인 없이 쓰는 중'} />}
        </View>
      </View>

      {/* 한눈 통계 (만남이 하나라도 있을 때만) */}
      {sessions.length > 0 && (
        <View style={styles.stats}>
          <Stat value={`${sessions.length}번`} label="만남" />
          <Stat value={`${favoriteCount}곳`} label="저장한 장소" />
          <Stat value={mostVisitedArea(sessions)} label="자주 만난 곳" />
        </View>
      )}
    </Card>
  );
}

// 통계 칸 하나: 큰 숫자 + 작은 이름
function Stat({ value, label }: { value: string; label: string }) {
  const theme = useTheme();
  return (
    <View
      accessible // 화면 읽기 기능이 "만남 12번"처럼 한 번에 읽어요
      accessibilityLabel={`${label} ${value}`}
      style={[styles.stat, { backgroundColor: theme.background }]}>
      <ThemedText type="heading" numberOfLines={1}>
        {value}
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
        {label}
      </ThemedText>
    </View>
  );
}

// 작은 상태 표시 (예: ✅ 카카오 연결됨, D-3). highlight면 주인공 색 테두리로 눈에 띄게
function Badge({ label, highlight = false }: { label: string; highlight?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: theme.background,
          borderColor: highlight ? theme.accent : theme.border,
        },
      ]}>
      <ThemedText
        type="caption"
        style={{ color: highlight ? theme.accentText : theme.textSecondary }}>
        {label}
      </ThemedText>
    </View>
  );
}

// ── 가입 안내 ──
// 부담 없이: 좋은 점 한 줄 + "안 해도 괜찮아요" 한 줄 + 카카오 버튼 + 다시 보지 않기
function SignupBanner({ onConnect, onDismiss }: { onConnect: () => void; onDismiss: () => void }) {
  return (
    <Card tone="accent" style={styles.banner}>
      <ThemedText type="default" style={styles.bold}>
        가입하면 기기를 바꿔도 기록이 남아요
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        지금은 이 기기에만 저장돼 있어요. 가입하지 않아도 지금처럼 쓸 수 있어요.
      </ThemedText>
      <KakaoButton label="카카오로 가입하기" onPress={onConnect} />
      {/* 조용한 글자 버튼. 누르면 이 안내는 다시 안 보여요 */}
      <PressableScale onPress={onDismiss} accessibilityRole="button" style={styles.dismissButton}>
        <ThemedText type="small" themeColor="textSecondary">
          다시 보지 않기
        </ThemedText>
      </PressableScale>
    </Card>
  );
}

// 카카오 공식 색: 노란 바탕(#FEE500) + 검은 글자(#191919).
// 카카오 브랜드 규칙이라, 이 버튼만 테마 색 대신 이 색을 그대로 써요.
function KakaoButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" style={styles.kakaoButton}>
      <ThemedText style={styles.kakaoText}>{label}</ThemedText>
    </PressableScale>
  );
}

// ── 계정 (맨 아래) ──
// 가입한 사람: 카카오 계정 이름 + 로그아웃 / 안 한 사람: 이미 가입했다면 로그인
function AccountCard({
  account,
  onLogin,
  onLogout,
}: {
  account: Account;
  onLogin: () => void;
  onLogout: () => void;
}) {
  return (
    <Card tone="outline" style={styles.accountCard}>
      <View style={styles.flex}>
        <ThemedText type="smallBold">
          {account.kakao && account.name ? `${account.name}님의 카카오 계정` : '카카오 계정'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {account.kakao
            ? '기기를 바꿔도 로그인하면 기록이 이어져요'
            : '이미 가입했다면 로그인해서 기록을 불러올 수 있어요'}
        </ThemedText>
      </View>
      {account.kakao ? (
        <Button variant="ghost" size="sm" label="로그아웃" onPress={onLogout} />
      ) : (
        <Button variant="outline" size="sm" label="카카오로 로그인" onPress={onLogin} />
      )}
    </Card>
  );
}

// ── 만남 카드 한 줄 ──
// [12월]  제목
// [ 8 ]   [D-3] (월) 19:00 · 📍 강남역
//         ✅ 일정 완료 · 만든 사람 준
//         ──────────
//         12:00  🍽️ OO식당   ← 확정된 장소 (시간순)
function MeetingRow({
  session,
  slots,
  dday,
  onOpen,
  onHide,
  onGone,
}: {
  session: Session;
  slots: Slot[];
  dday: string | null; // 다가오는 만남이면 "오늘"·"내일"·"D-3", 지난 만남이면 null
  onOpen: () => void;
  onHide: () => Promise<boolean>; // 확인 창을 띄우고, 지웠으면 true
  onGone: () => void; // 접히는 애니메이션이 끝나면 목록에서 빼요
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  // 지울 때 줄이 위로 접히며 흐려지는 애니메이션 (1 = 보임 → 0 = 사라짐)
  const [leave] = useState(() => new Animated.Value(1));
  const [collapseFrom, setCollapseFrom] = useState<number | null>(null); // 접히기 시작한 높이 (null = 그대로)
  const heightRef = useRef(0); // 지금 줄 높이. 화면 그리기에는 안 쓰고, 지울 때만 읽어요
  const removing = collapseFrom !== null;
  const upcoming = dday !== null;
  const confirmed = slots.filter((slot) => slot.confirmed); // 확정된 일정만
  // 지난 만남인데 완료 전이면 상태 글자는 빼요 ("일정 짜는 중"은 다가오는 만남에만)
  const status = session.completedAt ? '✅ 일정 완료' : upcoming ? '일정 짜는 중' : null;

  // 지우기: 확인 창에서 "지우기"를 고르면 → 줄이 접히며 사라진 뒤 → 목록에서 빠져요
  async function hide(): Promise<boolean> {
    const removed = await onHide();
    if (!removed) return false;
    if (reduced || heightRef.current === 0) {
      onGone(); // 동작 줄이기: 바로 빼요
      return true;
    }
    setCollapseFrom(heightRef.current);
    Animated.timing(leave, {
      toValue: 0,
      duration: Motion.base,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // 높이(height)는 네이티브 드라이버로 못 움직여요
    }).start(() => onGone());
    return true;
  }

  return (
    <Animated.View
      onLayout={(event) => {
        heightRef.current = event.nativeEvent.layout.height;
      }}
      style={
        removing && {
          height: leave.interpolate({ inputRange: [0, 1], outputRange: [0, collapseFrom] }),
          opacity: leave,
          overflow: 'hidden',
        }
      }>
      <SwipeRow onDelete={hide}>
        <PressableScale
          onPress={onOpen}
          disabled={removing}
          scaleTo={0.98} // 큰 카드는 살짝만 작아져요
          accessibilityRole="button"
          accessibilityLabel={`${session.title}, ${session.endDate ? formatTripRange(session.meetAt, session.endDate) : formatMeetAt(session.meetAt)}, ${session.area}`}
          accessibilityHint="만남 화면을 열어요"
          // 화면 읽기 기능을 쓰는 사람은 밀기 대신 "동작" 메뉴로 지울 수 있어요
          accessibilityActions={[{ name: 'delete', label: '목록에서 지우기' }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'delete') hide();
          }}
          style={[styles.meetingCard, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.meetingTop}>
            <DateTile date={session.meetAt} highlight={upcoming} />
            <View style={styles.meetingInfo}>
              <ThemedText type="default" numberOfLines={1} style={styles.meetingTitle}>
                {session.title}
              </ThemedText>
              <View style={styles.metaRow}>
                {dday && <Badge label={dday} highlight />}
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  numberOfLines={1}
                  style={styles.shrink}>
                  {session.endDate
                    ? `${formatTripLength(session.meetAt, session.endDate)} · ~${session.endDate.getMonth() + 1}/${session.endDate.getDate()}`
                    : `(${formatWeekday(session.meetAt)}) ${formatClock(session.meetAt)}`}{' '}
                  · 📍 {session.area}
                </ThemedText>
              </View>
              <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                {status ? `${status} · ` : ''}만든 사람 {session.hostNickname}
              </ThemedText>
            </View>
          </View>

          {/* 확정된 장소만 시간순으로 한 줄씩. 예: "12:00  🍽️ OO식당" */}
          {confirmed.length > 0 && (
            <View style={[styles.placeList, { borderTopColor: theme.border }]}>
              {confirmed.map((slot) => (
                <View key={slot.id} style={styles.placeLine}>
                  <ThemedText type="caption" themeColor="textSecondary" style={styles.placeTime}>
                    {formatClock(slot.startAt)}
                  </ThemedText>
                  <ThemedText type="small" numberOfLines={1} style={styles.shrink}>
                    {SLOT_KINDS[slot.kind]?.emoji ?? ''} {slot.confirmed?.name}
                  </ThemedText>
                </View>
              ))}
            </View>
          )}
        </PressableScale>
      </SwipeRow>
      {/* 카드 사이 간격. 카드와 함께 접혀서, 지운 뒤에 아래 카드가 툭 튀어오르지 않아요 */}
      <View style={styles.rowGap} />
    </Animated.View>
  );
}

// 달력처럼 보이는 날짜 상자. 다가오는 만남은 주인공 색 테두리로 눈에 띄게
function DateTile({ date, highlight }: { date: Date; highlight: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.dateTile,
        { backgroundColor: theme.background, borderColor: highlight ? theme.accent : theme.border },
      ]}>
      <ThemedText
        type="caption"
        style={{ color: highlight ? theme.accentText : theme.textSecondary }}>
        {date.getMonth() + 1}월
      </ThemedText>
      <ThemedText style={[styles.dateDay, { color: highlight ? theme.accentText : theme.text }]}>
        {date.getDate()}
      </ThemedText>
    </View>
  );
}

// 가장 자주 만난 지역 (횟수가 같으면 먼저 나온 것 = 최근 것)
function mostVisitedArea(sessions: Session[]): string {
  // 지역별로 몇 번 만났는지 세요. 예: { 강남역: 3, 홍대: 1 }
  const counts: Record<string, number> = {};
  for (const session of sessions) counts[session.area] = (counts[session.area] ?? 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

// ── 카카오 가입/로그인 버튼이 하는 일 (lib/kakao-login.ts 를 불러요) ──

// 카카오에 다녀온 결과를 알려 주고 목록을 다시 불러와요. result가 null이면 그냥 불러오기만 해요.
async function reportKakao(
  result: Awaited<ReturnType<typeof finishPendingLogin>>,
  reload: () => Promise<void>,
) {
  await reload();
  if (result === 'linked') {
    showAlert('가입했어요', '이제 기기를 바꿔도 카카오로 로그인하면 기록이 그대로 이어져요.');
  } else if (result === 'switched') {
    showAlert('로그인했어요', '카카오 계정의 만남과 저장한 장소를 불러왔어요.');
  } else if (result === 'alreadyLinked') {
    await offerLogin(reload);
  } else if (result === 'failed') {
    showAlert(
      '카카오 연결을 마치지 못했어요',
      '잠시 뒤 다시 눌러 주세요. 지금 기록은 그대로 있어요.',
    );
  }
}

// 가입: 지금 이름표에 카카오를 붙여요 (지금 기록이 그대로 이어져요)
async function kakaoConnect(reload: () => Promise<void>) {
  try {
    const ok = await connectKakao(); // 웹은 여기서 카카오 페이지로 넘어가요
    if (ok && Platform.OS !== 'web') await reportKakao(await finishPendingLogin(), reload);
  } catch (error) {
    if (error instanceof AlreadyLinkedError) await offerLogin(reload);
    else {
      console.warn('카카오 연결 실패:', error);
      showAlert(
        '카카오 연결을 마치지 못했어요',
        '잠시 뒤 다시 눌러 주세요. 지금 기록은 그대로 있어요.',
      );
    }
  }
}

// 로그인: 다른 기기에서 이미 가입한 사람
async function kakaoLogin(reload: () => Promise<void>) {
  try {
    const ok = await loginWithKakao();
    if (ok && Platform.OS !== 'web') await reportKakao(await finishPendingLogin(), reload);
  } catch (error) {
    console.warn('카카오 로그인 실패:', error);
    showAlert(
      '카카오 로그인을 마치지 못했어요',
      '잠시 뒤 다시 눌러 주세요. 지금 기록은 그대로 있어요.',
    );
  }
}

// 이미 가입된 카카오 계정이면: 그 계정으로 로그인할지 물어봐요
// (로그인하면 이 기기에서 로그인 없이 만든 만남·저장한 장소도 그 계정으로 합쳐져요. lib/kakao-login.ts 의 합치기)
async function offerLogin(reload: () => Promise<void>) {
  const ok = await askConfirm({
    title: '이미 가입한 카카오 계정이에요',
    message: '이 계정으로 로그인할까요? 지금 이 기기의 만남과 저장한 장소도 함께 옮겨져요.',
    okText: '로그인',
  });
  if (ok) await kakaoLogin(reload);
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six, // 아래 탭 바에 마지막 줄이 가리지 않게 넉넉히
  },
  stack: { gap: Spacing.four }, // 묶음 사이 24
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  bold: { fontWeight: 700 },
  selfStart: { alignSelf: 'flex-start' },
  selfCenter: { alignSelf: 'center' },
  loading: { paddingVertical: Spacing.four },

  // 내 정보 카드
  profileCard: { gap: Spacing.three },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, lineHeight: 28, fontWeight: 800 },
  profileInfo: { flex: 1, gap: Spacing.one, alignItems: 'flex-start' },
  nameButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    maxWidth: '100%',
  },
  editIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editEmoji: { fontSize: 13, lineHeight: 16 },
  stats: { flexDirection: 'row', gap: Spacing.two },
  stat: {
    flex: 1,
    borderRadius: Radius.md,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
  },
  badge: {
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },

  // 가입 안내
  banner: { gap: Spacing.two },
  kakaoButton: {
    height: 48,
    marginTop: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: '#FEE500', // 카카오 브랜드 색 (예외)
    alignItems: 'center',
    justifyContent: 'center',
  },
  kakaoText: { color: '#191919', fontSize: 16, lineHeight: 22, fontWeight: 700 }, // 카카오 브랜드 색 (예외)
  dismissButton: {
    alignSelf: 'center',
    minHeight: 44, // 손가락으로 누르기 좋은 최소 크기
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
  },

  // 계정
  accountCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },

  // 만남 카드
  meetingCard: { borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.three },
  meetingTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  meetingInfo: { flex: 1, gap: Spacing.half },
  meetingTitle: { fontWeight: 700, paddingRight: WEB_CLOSE_SPACE },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dateTile: {
    width: DATE_TILE,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  dateDay: { fontSize: 22, lineHeight: 26, fontWeight: 800 },
  placeList: {
    marginLeft: DATE_TILE + Spacing.three, // 제목과 같은 줄에서 시작해요
    borderTopWidth: 1,
    paddingTop: Spacing.two,
    gap: Spacing.one,
  },
  placeLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  placeTime: { width: 40, fontVariant: ['tabular-nums'] }, // 숫자 폭을 같게 해서 시간이 줄 맞춰 보여요
  rowGap: { height: Spacing.two },
});
