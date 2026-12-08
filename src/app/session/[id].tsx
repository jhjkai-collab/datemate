// ⭐ 저장된 만남 화면 (4번 기능)
// 파일 이름의 [id] 는 "이 자리에 아무 값이나 올 수 있다"는 뜻이에요. (동적 경로)
// 예: 주소가 /session/3f9c1e2a-... 이면 id = "3f9c1e2a-..." 가 돼요.
// 파일 하나로 만남마다 다른 화면을 보여 줄 수 있어요.
// 위에는 만남 정보, 아래에는 카카오에서 찾은 추천 장소 10개를 보여 줘요. (5번 기능)
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { PlaceCard } from '@/components/place-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Place } from '@/types/place';
import { formatBudgetLimit, formatMeetAt, formatTasteLines } from '@/utils/format';
import { searchPlaces } from '@/utils/kakao';
import { getSession, type Session } from '@/utils/sessions';

export default function SessionScreen() {
  const theme = useTheme();
  // 주소에서 [id] 자리의 값을 꺼내요.
  const { id } = useLocalSearchParams<{ id: string }>();

  // 'loading' | 'error' | Session : 지금 상태가 "불러오는 중", "실패", 또는 "불러온 만남" 중 하나예요.
  const [state, setState] = useState<'loading' | 'error' | 'notFound' | Session>('loading');

  // 화면이 열리면 Supabase에서 이 만남을 다시 불러와요. (제대로 저장됐는지 확인하는 효과도 있어요)
  useEffect(() => {
    getSession(id)
      .then((session) => setState(session ?? 'notFound'))
      .catch((error) => {
        console.warn('만남 불러오기 실패:', error);
        setState('error');
      });
  }, [id]); // id가 바뀌면 다시 불러와요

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
          {state === 'error' ? '만남을 불러오지 못했어요. 인터넷을 확인해 주세요.' : '없는 만남이에요.'}
        </ThemedText>
      </ThemedView>
    );
  }

  // 여기까지 오면 state는 Session이에요. (TypeScript도 알아서 알아채요)
  const session = state;

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <ThemedText type="subtitle">만남이 만들어졌어요 🎉</ThemedText>

        {/* 입력한 내용을 카드 모양으로 보여 줘요 */}
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText>📅 {formatMeetAt(session.meetAt)}</ThemedText>
          <ThemedText>📍 {session.area}</ThemedText>
          <ThemedText>💰 1인 {formatBudgetLimit(session.budgetPerPerson)}</ThemedText>
          {formatTasteLines(session.tastes).map((line) => (
            <ThemedText key={line}>{line}</ThemedText>
          ))}
          <ThemedText type="small" themeColor="textSecondary" style={styles.host}>
            만든 사람: {session.hostNickname}
          </ThemedText>
        </View>

        {/* 추천 장소 목록 (5번 기능) */}
        <ThemedText type="smallBold" style={styles.sectionTitle}>
          추천 장소
        </ThemedText>
        <PlaceList session={session} />
      </ScrollView>
    </ThemedView>
  );
}

// 추천 장소 목록 부분만 따로 떼어 낸 작은 부품이에요.
// 만남 정보(session)를 받아서 카카오에서 장소를 찾고, 카드로 보여 줘요.
function PlaceList({ session }: { session: Session }) {
  // 'loading' = 찾는 중, string = 오류 문구, Place[] = 찾은 장소 목록
  const [places, setPlaces] = useState<'loading' | string | Place[]>('loading');

  useEffect(() => {
    searchPlaces(session.area, session.tastes)
      .then(setPlaces)
      .catch((error) => {
        console.warn('장소 검색 실패:', error);
        // 개발 중(__DEV__)에는 진짜 오류 내용을 보여 줘서 원인을 찾기 쉽게 해요.
        const detail = __DEV__ && error instanceof Error ? `\n(${error.message})` : '';
        setPlaces(`장소를 불러오지 못했어요.${detail}`);
      });
  }, [session.area, session.tastes]);

  if (places === 'loading') return <ActivityIndicator />;
  // typeof 값 === 'string' : 글자인지 확인. 글자면 오류 문구예요.
  if (typeof places === 'string') {
    return <ThemedText themeColor="textSecondary">{places}</ThemedText>;
  }
  if (places.length === 0) {
    return (
      <ThemedText themeColor="textSecondary">
        이 지역에서 맞는 장소를 찾지 못했어요. 지역 이름을 바꿔서 다시 만들어 보세요.
      </ThemedText>
    );
  }

  return (
    <View style={styles.list}>
      <ThemedText type="small" themeColor="textSecondary">
        카카오 검색 정확도순이에요. 지도 버튼을 눌러 리뷰를 확인해 보세요.
      </ThemedText>
      {/* map의 두 번째 값 index는 0부터 세는 순서예요. 그래서 +1 해서 1등부터 보여 줘요 */}
      {places.map((place, index) => (
        <PlaceCard key={place.id} place={place} rank={index + 1} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { marginTop: Spacing.two },
  list: { gap: Spacing.two },
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  content: { padding: Spacing.four, gap: Spacing.three },
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  host: { marginTop: Spacing.two },
});
