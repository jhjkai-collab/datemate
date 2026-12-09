// ⭐ 기록 화면 (10번 기능)
// 내가 참여했던 만남을 최근 날짜부터 보여 줘요. 누르면 그 만남 화면으로 가요.
// 지난 만남을 다시 열어 본 적이 있는 사람에게만 "가입하면 기록이 남아요" 배너를 보여 줘요.
// 가입은 강요하지 않아요. "나중에"를 누르면 다시 안 보여요.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SwipeRow } from '@/components/swipe-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { askConfirm, showAlert } from '@/utils/dialog';
import { formatMeetAt } from '@/utils/format';
import type { Slot } from '@/types/plan';
import { listSlotsForSessions } from '@/utils/plan';
import { listSessionsByIds, type Session } from '@/utils/sessions';
import { formatClock } from '@/utils/timeline';
import {
  addHistoryRevisit,
  dismissSignupBanner,
  hideSession,
  listJoinedSessionIds,
  shouldShowSignupBanner,
} from '@/utils/storage';

export default function HistoryScreen() {
  const theme = useTheme();
  // 'loading' = 불러오는 중, 'error' = 실패, Session[] = 내 만남 목록
  const [sessions, setSessions] = useState<'loading' | 'error' | Session[]>('loading');
  const [slotsBySession, setSlotsBySession] = useState<Record<string, Slot[]>>({}); // 만남별 일정 칸
  const [showBanner, setShowBanner] = useState(false);

  // useFocusEffect: 이 탭이 "화면에 보일 때마다" 실행돼요.
  // (useEffect는 처음 한 번뿐이라, 새 만남을 만들고 돌아왔을 때 목록이 안 바뀌어요)
  useFocusEffect(
    useCallback(() => {
      (async () => {
        try {
          const ids = await listJoinedSessionIds();
          setSessions(await listSessionsByIds(ids));
          // 일정 칸은 못 불러와도(004 명령문 전) 목록은 보이게 해요
          setSlotsBySession(await listSlotsForSessions(ids).catch(() => ({})));
          setShowBanner(await shouldShowSignupBanner());
        } catch (error) {
          console.warn('기록 불러오기 실패:', error);
          setSessions('error');
        }
      })();
    }, []),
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

  function handleSignupInfo() {
    // 아직 가입 기능은 없어요. 안내만 하고, 지금처럼 가입 없이 계속 쓸 수 있다고 알려 줘요.
    showAlert(
      '가입 기능은 준비 중이에요',
      '지금처럼 가입 없이 계속 쓸 수 있어요.\n가입하면 폰을 바꿔도 기록이 남게 될 거예요.',
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">기록</ThemedText>

          {/* 가입 안내 배너: 지난 만남을 다시 본 사람에게만, 닫으면 다시 안 보여요 */}
          {showBanner && (
            <View style={[styles.banner, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="smallBold">💾 가입하면 기록이 기기 변경 후에도 남아요</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                지금 기록은 이 폰에만 저장돼 있어요. 가입은 선택이에요.
              </ThemedText>
              <View style={styles.bannerButtons}>
                <Pressable
                  onPress={handleDismiss}
                  style={({ pressed }) => pressed && { opacity: 0.5 }}>
                  <ThemedText type="small" themeColor="textSecondary">
                    나중에
                  </ThemedText>
                </Pressable>
                <Pressable
                  onPress={handleSignupInfo}
                  style={({ pressed }) => pressed && { opacity: 0.5 }}>
                  <ThemedText type="linkPrimary">알아보기</ThemedText>
                </Pressable>
              </View>
            </View>
          )}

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

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
  banner: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  bannerButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.four,
    marginTop: Spacing.two,
  },
  row: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
});
