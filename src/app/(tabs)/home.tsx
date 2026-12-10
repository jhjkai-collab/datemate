// ⭐ 홈 화면 (2번 기능)
// 하단 탭의 첫 번째 칸이에요. 위에서부터:
// 인사 → 두근거리는 하트 → (처음 온 사람만) "이렇게 써요" 3단계 → "새 만남 만들기" 버튼
// 주인공 버튼은 엄지가 닿기 쉬운 아래쪽에 둬요.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { InstagramLink } from '@/components/instagram-link';
import { KakaoLoginButton } from '@/components/kakao-login-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { alpha, Button, Card, FadeIn } from '@/components/ui-kit';
import { NATIVE_DRIVER, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { getAccount } from '@/lib/kakao-login';
import { kakaoConnect } from '@/utils/kakao-actions';
import { listJoinedSessionIds, loadNickname } from '@/utils/storage';

// 처음 온 사람에게 보여 주는 "이렇게 써요" 3단계
const STEPS = ['조건 고르기', '장소 추천', '같이 고르기'];

// 카카오를 붙였는지 확인해요 (폰에 저장된 로그인 정보만 봐서 빨라요)
async function checkKakao(): Promise<boolean> {
  try {
    return (await getAccount()).kakao;
  } catch {
    return true; // 확인을 못 하면 버튼을 숨겨요 (괜히 가입을 권하지 않게)
  }
}

export default function HomeScreen() {
  const theme = useTheme();
  const reduced = useReducedMotion(); // "동작 줄이기"를 켰으면 하트를 멈춰 둬요
  const { height } = useWindowDimensions();
  const compact = height < 700; // 작은 폰(아이폰 SE 등)에서는 하트를 조금 작게 그려요

  // useState<string | null>: "글자(string) 또는 값 없음(null)"만 담을 수 있다고
  // TypeScript에게 알려 주는 거예요. 다른 종류의 값을 넣으면 실행 전에 미리 빨간 줄로 알려 줘요.
  const [nickname, setNickname] = useState<string | null>(null);
  // 참여한 만남 수. null = 아직 폰에서 읽는 중이에요.
  // 다 읽기 전에는 화면을 그리지 않아서, 닉네임 없이 "님"만 잠깐 보이는 일이 없어요.
  const [meetingCount, setMeetingCount] = useState<number | null>(null);
  // 카카오를 붙였는지. null = 아직 확인 중 (확인 전에는 카카오 버튼을 안 보여 줘요)
  const [hasKakao, setHasKakao] = useState<boolean | null>(null);
  const [kakaoBusy, setKakaoBusy] = useState(false);
  const refreshAccount = useCallback(async () => setHasKakao(await checkKakao()), []);

  // 화면이 보일 때마다 닉네임과 참여한 만남 수를 "폰 저장소"에서 다시 읽어요. (데이터베이스는 안 불러요)
  // 카카오 로그인으로 닉네임이 바뀌거나, 새 만남을 만들고 돌아올 수 있어서 매번 읽어요.
  useFocusEffect(
    useCallback(() => {
      Promise.all([loadNickname(), listJoinedSessionIds()]).then(([name, ids]) => {
        setNickname(name);
        setMeetingCount(ids.length);
      });
      refreshAccount();
    }, [refreshAccount]),
  );

  // 💗 하트가 "두근-두근" 뛰는 애니메이션. 이 탭을 보고 있을 때만 은은하게 반복해요.
  const [beat] = useState(() => new Animated.Value(1)); // 한 번만 만들어서 계속 써요
  useFocusEffect(
    useCallback(() => {
      if (reduced) return; // 동작 줄이기: 멈춘 하트 그대로
      // 크기를 toValue까지 duration(밀리초) 동안 바꾸는 움직임 하나
      const pulse = (toValue: number, duration: number) =>
        Animated.timing(beat, {
          toValue,
          duration,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        });
      const loop = Animated.loop(
        Animated.sequence([
          pulse(1.1, 160), // 두근
          pulse(1, 160),
          pulse(1.06, 140), // 두근 (조금 작게)
          pulse(1, 260),
          Animated.delay(1600), // 잠깐 쉬었다가 다시
        ]),
      );
      loop.start();
      return () => {
        loop.stop(); // 다른 탭으로 가면 멈춰요 (배터리 아끼기)
        beat.setValue(1); // 원래 크기로 돌려놔요
      };
    }, [beat, reduced]),
  );

  // "카카오로 로그인": 지금 기록에 카카오를 붙여요 (기록이 그대로 이어져요).
  // 이미 다른 폰에서 가입한 카카오면 그 계정으로 로그인할지 물어봐요. (utils/kakao-actions.ts)
  // 웹은 카카오에 다녀온 뒤 마이 탭에서 결과를 알려 줘요.
  async function handleKakao() {
    if (kakaoBusy) return;
    setKakaoBusy(true);
    try {
      await kakaoConnect(refreshAccount);
    } finally {
      setKakaoBusy(false);
    }
  }

  // "새 만남 만들기"를 누르면 새 화면으로 이동해요.
  // router.push  = 지금 화면 "위에" 새 화면을 쌓아요. 그래서 뒤로 가기로 홈에 돌아올 수 있어요.
  // router.replace = 지금 화면을 "바꿔치기"해요. 뒤로 가기로 돌아올 수 없어요. (입장 화면에서 썼던 방식)
  function handleNewMeeting() {
    router.push('/session/new');
  }

  const heartSize = compact ? 104 : 136; // 연한 동그라미 지름

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {meetingCount === null ? null : (
          // 화면 등장 애니메이션은 이 한 번만 써요
          <FadeIn style={styles.content}>
            {/* 위쪽: 인사 */}
            <View style={styles.header}>
              <ThemedText type="smallBold" themeColor="accentText" style={styles.brand}>
                datemate
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                {nickname ? `${nickname}님, 반가워요` : '반가워요'}
              </ThemedText>
              <ThemedText type="title">이번엔 어디서{'\n'}만날까요?</ThemedText>
            </View>

            {/* 가운데: 연한 동그라미 안에서 뛰는 하트 (꾸밈이라 화면 읽기 프로그램은 건너뛰어요) */}
            <View style={styles.hero} aria-hidden>
              <View
                style={[
                  styles.heartCircle,
                  {
                    width: heartSize,
                    height: heartSize,
                    borderRadius: heartSize / 2,
                    backgroundColor: theme.accentSoft,
                  },
                ]}>
                <Animated.Text
                  style={[
                    styles.heart,
                    compact && styles.heartSmall,
                    { transform: [{ scale: beat }] },
                  ]}>
                  💗
                </Animated.Text>
              </View>
            </View>

            {/* 아래쪽: (처음 온 사람만) 사용법 3단계 + 이 화면의 주인공 버튼 */}
            <View style={styles.bottom}>
              {meetingCount === 0 ? <HowItWorks /> : null}
              <View style={styles.action}>
                <Button label="새 만남 만들기" icon="＋" onPress={handleNewMeeting} />
                <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                  날짜와 지역, 취향을 정하면 장소를 추천해 드려요.
                </ThemedText>
              </View>
              {/* 카카오를 아직 안 붙인 사람에게만: 작은 카카오 로그인 (가입은 강요하지 않아요) */}
              {hasKakao === false && (
                <View style={styles.kakao}>
                  <KakaoLoginButton onPress={handleKakao} busy={kakaoBusy} />
                </View>
              )}
              {/* 맨 아래 구석: 작은 인스타그램 링크 */}
              <InstagramLink />
            </View>
          </FadeIn>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

// 처음 온 사람을 위한 "이렇게 써요" 3단계.
// 앱의 타임라인처럼 번호를 점으로 이어서, 눈에 덜 띄는 조용한 모양으로 보여 줘요.
function HowItWorks() {
  const theme = useTheme();
  return (
    <Card tone="outline" style={styles.steps}>
      <ThemedText type="caption" themeColor="textSecondary">
        이렇게 써요
      </ThemedText>
      <View style={styles.stepRow}>
        {STEPS.map((step, index) => (
          <View key={step} style={styles.step}>
            {/* 번호 동그라미 + 양옆 점 (첫 단계의 왼쪽, 마지막 단계의 오른쪽은 비워 둬요) */}
            <View style={styles.stepTrack}>
              <Dots visible={index > 0} />
              <View style={[styles.stepNumber, { backgroundColor: theme.accentSoft }]}>
                <ThemedText type="caption" themeColor="accentText">
                  {index + 1}
                </ThemedText>
              </View>
              <Dots visible={index < STEPS.length - 1} />
            </View>
            <ThemedText type="small" style={styles.centerText}>
              {step}
            </ThemedText>
          </View>
        ))}
      </View>
    </Card>
  );
}

// 단계 사이를 잇는 작은 점 3개 (타임라인 점선과 같은 느낌). visible이 false면 자리만 차지해요.
function Dots({ visible }: { visible: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.dots} aria-hidden>
      {visible
        ? [0, 1, 2].map((i) => (
            <View key={i} style={[styles.dot, { backgroundColor: alpha(theme.accent, 0.5) }]} />
          ))
        : null}
    </View>
  );
}

// 화면 꾸미기. flex: 1 은 "남은 공간을 다 차지해"라는 뜻이에요.
const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
  },
  content: { flex: 1 },
  header: { gap: Spacing.one },
  brand: { letterSpacing: 0.5, marginBottom: Spacing.one },
  // 가운데 하트 자리: 남는 공간을 다 쓰고, 그 가운데에 하트를 둬요
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.four },
  heartCircle: { alignItems: 'center', justifyContent: 'center' },
  heart: { fontSize: 60, lineHeight: 72 },
  heartSmall: { fontSize: 46, lineHeight: 56 },
  bottom: { gap: Spacing.three },
  action: { gap: Spacing.two },
  kakao: { paddingTop: Spacing.two },
  centerText: { textAlign: 'center' },
  // "이렇게 써요" 3단계
  steps: { gap: Spacing.three },
  stepRow: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: Spacing.two },
  stepTrack: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  dot: { width: 3, height: 3, borderRadius: 1.5 },
});
