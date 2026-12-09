// ⭐ 마이 화면 (예전 "기록" 탭)
// 위에서부터: 내 정보(닉네임·카카오) → 한 줄 통계 → 🎨 테마 → ❤️ 저장한 장소 → 지난 만남
// 지난 만남은 최근 날짜부터 보여 줘요. 누르면 그 만남 화면으로 가요.
// 지난 만남을 다시 열어 본 적이 있는 사람에게만 "가입하면 기록이 남아요" 배너를 보여 줘요.
// 가입은 강요하지 않아요. "나중에"를 누르면 다시 안 보여요.
// 가입 = 카카오 계정 붙이기 (lib/kakao-login.ts). 폰을 바꾸면 맨 아래 "카카오로 로그인"으로 기록을 되찾아요.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FavoriteList } from '@/components/favorite-list';
import { SwipeRow } from '@/components/swipe-row';
import { ThemePicker } from '@/components/theme-picker';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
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
import { askConfirm, askText, showAlert } from '@/utils/dialog';
import { listFavorites, removeFavorite, type Favorite } from '@/utils/favorites';
import { validateNickname } from '@/utils/nickname';
import { formatMeetAt } from '@/utils/format';
import type { Slot } from '@/types/plan';
import { syncMyParticipations } from '@/utils/participants';
import { listSlotsForSessions } from '@/utils/plan';
import { listSessionsByIds, type Session } from '@/utils/sessions';
import { formatClock } from '@/utils/timeline';
import {
  addHistoryRevisit,
  dismissSignupBanner,
  hideSession,
  listJoinedSessionIds,
  loadNickname,
  shouldShowSignupBanner,
} from '@/utils/storage';

export default function MyScreen() {
  const theme = useTheme();
  // 'loading' = 불러오는 중, 'error' = 실패, Session[] = 내 만남 목록
  const [sessions, setSessions] = useState<'loading' | 'error' | Session[]>('loading');
  const [slotsBySession, setSlotsBySession] = useState<Record<string, Slot[]>>({}); // 만남별 일정 칸
  const [showBanner, setShowBanner] = useState(false);
  const [account, setAccount] = useState<Account | null>(null); // 카카오 연결 상태
  const [nickname, setNickname] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Favorite[]>([]); // ❤️ 저장한 장소

  // useFocusEffect: 이 탭이 "화면에 보일 때마다" 실행돼요.
  // (useEffect는 처음 한 번뿐이라, 새 만남을 만들고 돌아왔을 때 목록이 안 바뀌어요)
  const load = useCallback(async () => {
    try {
      // 데이터베이스에 있는 "내 참여 기록"을 먼저 폰에 받아 와요 (폰을 바꿨을 때 기록 되찾기)
      await syncMyParticipations().catch((error) => console.warn('기록 동기화 실패:', error));
      setAccount(await getAccount());
      setNickname(await loadNickname());
      // 저장한 장소는 010 명령문 전이면 실패해요. 그래도 나머지는 보이게 해요
      setFavorites(await listFavorites().catch(() => []));
      const ids = await listJoinedSessionIds();
      setSessions(await listSessionsByIds(ids));
      // 일정 칸은 못 불러와도(004 명령문 전) 목록은 보이게 해요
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

  // 기록에서 지우기: 한 번 묻고, 이 폰의 기록 목록에서만 빼요 (친구 화면은 그대로)
  async function handleHide(session: Session) {
    const ok = await askConfirm({
      title: '기록에서 지울까요?',
      message: `${session.title}
내 기록에서만 지워지고, 친구 화면의 만남은 그대로예요.`,
      okText: '삭제',
      destructive: true,
    });
    if (!ok) return;
    await hideSession(session.id);
    // 화면 목록에서도 바로 빼요
    setSessions((prev) => (Array.isArray(prev) ? prev.filter((x) => x.id !== session.id) : prev));
  }

  async function handleDismiss() {
    await dismissSignupBanner();
    setShowBanner(false);
  }

  // 닉네임 바꾸기: 새 닉네임을 묻고, 규칙에 맞으면 바꿔요 (참여한 만남들의 닉네임도 같이)
  async function handleRename() {
    const input = await askText('새 닉네임 (2~10자, 한글·영문·숫자)', nickname ?? '');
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
      showAlert('지우지 못했어요', '잠시 후 다시 해 주세요.');
      await load();
    }
  }

  async function handleLogout() {
    const ok = await askConfirm({
      title: '로그아웃할까요?',
      message: '기록은 카카오 계정에 남아 있어서, 다시 로그인하면 돌아와요.',
      okText: '로그아웃',
    });
    if (!ok) return;
    await logoutKakao();
    await load();
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">마이</ThemedText>

          {/* 1) 내 정보 카드 */}
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.profileRow}>
              <ThemedText type="subtitle" style={styles.flex}>
                {nickname ?? ''}
              </ThemedText>
              <Pressable
                onPress={handleRename}
                style={({ pressed }) => pressed && { opacity: 0.5 }}>
                <ThemedText type="linkPrimary">닉네임 바꾸기</ThemedText>
              </Pressable>
            </View>
            {account &&
              (account.kakao ? (
                <View style={styles.profileRow}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                    ✅ 카카오 계정{account.name ? `(${account.name})` : ''}에 저장돼요
                  </ThemedText>
                  <Pressable
                    onPress={handleLogout}
                    style={({ pressed }) => pressed && { opacity: 0.5 }}>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.underline}>
                      로그아웃
                    </ThemedText>
                  </Pressable>
                </View>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  로그인 없이 쓰는 중이에요 ·{' '}
                  <ThemedText
                    type="small"
                    style={styles.underline}
                    onPress={() => kakaoLogin(load)}>
                    카카오로 로그인
                  </ThemedText>
                </ThemedText>
              ))}
            {/* 2) 한 줄 통계 */}
            {Array.isArray(sessions) && sessions.length > 0 && (
              <ThemedText type="small">{statsLine(sessions, favorites.length)}</ThemedText>
            )}
          </View>

          {/* 가입 안내 배너: 지난 만남을 다시 본 사람에게만, 닫으면 다시 안 보여요. 가입한 사람은 안 보여요 */}
          {showBanner && account && !account.kakao && (
            <View style={[styles.banner, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="smallBold">💾 가입하면 기록이 기기 변경 후에도 남아요</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                지금 기록은 이 폰에만 저장돼 있어요. 가입은 선택이에요.
              </ThemedText>
              {/* 카카오 노란 버튼 */}
              <Pressable
                onPress={() => kakaoConnect(load)}
                style={({ pressed }) => [styles.kakaoButton, pressed && { opacity: 0.7 }]}>
                <ThemedText style={styles.kakaoText}>카카오로 3초 만에 가입</ThemedText>
              </Pressable>
              <View style={styles.bannerButtons}>
                <Pressable
                  onPress={handleDismiss}
                  style={({ pressed }) => pressed && { opacity: 0.5 }}>
                  <ThemedText type="small" themeColor="textSecondary">
                    나중에
                  </ThemedText>
                </Pressable>
              </View>
            </View>
          )}

          {/* 🎨 테마 고르기 */}
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            🎨 테마
          </ThemedText>
          <ThemePicker />

          {/* 3) 저장한 장소 */}
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            ❤️ 저장한 장소
          </ThemedText>
          <FavoriteList favorites={favorites} onRemove={handleRemoveFavorite} />

          {/* 4) 지난 만남 */}
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            🗓️ 지난 만남
          </ThemedText>
          {sessions === 'loading' ? (
            <ActivityIndicator />
          ) : sessions === 'error' ? (
            <ThemedText themeColor="textSecondary">
              기록을 불러오지 못했어요. 인터넷을 확인해 주세요.
            </ThemedText>
          ) : sessions.length === 0 ? (
            <ThemedText themeColor="textSecondary">
              아직 지난 만남이 없어요.{'\n'}홈에서 새 만남을 만들어 보세요.
            </ThemedText>
          ) : (
            sessions.map((session) => (
              // 왼쪽으로 밀면 삭제 (웹은 ✕). 내 기록에서만 지워져요
              <SwipeRow key={session.id} onDelete={() => handleHide(session)}>
                <Pressable
                  onPress={() => openSession(session.id)}
                  style={({ pressed }) => [
                    styles.row,
                    { backgroundColor: theme.backgroundElement },
                    pressed && { opacity: 0.7 },
                  ]}>
                  <ThemedText type="smallBold">{session.title}</ThemedText>
                  <ThemedText type="small">
                    📍 {session.area} · {formatMeetAt(session.meetAt)}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {session.completedAt ? '✅ 일정 완료' : '🗳️ 계획 중'}
                    {'  ·  '}만든 사람 {session.hostNickname}
                  </ThemedText>
                  {/* 확정된 일정만 시간순으로 한 줄씩. 예: "12:00 OO식당" */}
                  {(slotsBySession[session.id] ?? [])
                    .filter((slot) => slot.confirmed)
                    .map((slot) => (
                      <ThemedText key={slot.id} type="small">
                        {formatClock(slot.startAt)} {slot.confirmed?.name}
                      </ThemedText>
                    ))}
                </Pressable>
              </SwipeRow>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

// 한 줄 통계: "만남 12번 · 가장 많이 간 곳 강남역 · 저장한 장소 5곳"
function statsLine(sessions: Session[], favoriteCount: number): string {
  // 지역별로 몇 번 갔는지 세요. 예: { 강남역: 3, 홍대: 1 }
  const counts: Record<string, number> = {};
  for (const session of sessions) counts[session.area] = (counts[session.area] ?? 0) + 1;
  // 가장 많이 간 지역 (같으면 먼저 나온 것)
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const parts = [`📊 만남 ${sessions.length}번`];
  if (top) parts.push(`가장 많이 간 곳 ${top}`);
  if (favoriteCount > 0) parts.push(`저장한 장소 ${favoriteCount}곳`);
  return parts.join(' · ');
}

// ── 카카오 가입/로그인 버튼이 하는 일 (lib/kakao-login.ts 를 불러요) ──

// 카카오에 다녀온 결과를 알려 주고 목록을 다시 불러와요. result가 null이면 그냥 불러오기만 해요.
async function reportKakao(
  result: Awaited<ReturnType<typeof finishPendingLogin>>,
  reload: () => Promise<void>,
) {
  await reload();
  if (result === 'linked') {
    showAlert('가입 완료! 🎉', '이제 폰을 바꿔도 카카오로 로그인하면 기록이 돌아와요.');
  } else if (result === 'switched') {
    showAlert('로그인했어요', '카카오 계정의 기록을 불러왔어요.');
  } else if (result === 'alreadyLinked') {
    await offerLogin(reload);
  } else if (result === 'failed') {
    showAlert('카카오 연결에 실패했어요', '잠시 후 다시 해 주세요.');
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
      showAlert('카카오 연결에 실패했어요', '잠시 후 다시 해 주세요.');
    }
  }
}

// 로그인: 다른 폰에서 이미 가입한 사람
async function kakaoLogin(reload: () => Promise<void>) {
  try {
    const ok = await loginWithKakao();
    if (ok && Platform.OS !== 'web') await reportKakao(await finishPendingLogin(), reload);
  } catch (error) {
    console.warn('카카오 로그인 실패:', error);
    showAlert('카카오 로그인에 실패했어요', '잠시 후 다시 해 주세요.');
  }
}

// 이미 가입된 카카오 계정이면: 그 계정으로 로그인할지 물어봐요
async function offerLogin(reload: () => Promise<void>) {
  const ok = await askConfirm({
    title: '이미 가입된 카카오 계정이에요',
    message:
      '그 계정으로 로그인할까요?\n이 기기에서 로그인 없이 만든 기록은 그 계정으로 옮겨지지 않아요.',
    okText: '로그인',
  });
  if (ok) await kakaoLogin(reload);
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
  banner: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.two },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  sectionTitle: { marginTop: Spacing.two },
  // 카카오 공식 색: 노란 배경(#FEE500) + 검은 글자
  kakaoButton: {
    backgroundColor: '#FEE500',
    borderRadius: 12,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  kakaoText: { color: '#191919', fontWeight: '600' },
  accountRow: { alignItems: 'center', gap: Spacing.one, marginTop: Spacing.three },
  center: { textAlign: 'center', marginTop: Spacing.three },
  underline: { textDecorationLine: 'underline' },
  bannerButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.four,
    marginTop: Spacing.two,
  },
  row: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
});
