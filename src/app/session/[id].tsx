// ⭐ 만남 화면 (4~9번 기능이 모두 모이는 곳)
// 파일 이름의 [id] 는 "이 자리에 아무 값이나 올 수 있다"는 뜻이에요. (동적 경로)
// 예: 주소가 /session/3f9c1e2a-... 이면 id = "3f9c1e2a-..." 가 돼요.
//
// 화면 구성 (위에서 아래로)
//  - 최종 확정된 장소 + "지도 앱에서 열기" (9번)
//  - 만남 정보 카드 (4번)
//  - 함께하는 사람 + 친구 초대하기 (6번)
//  - 추천 장소: 👍/👎 투표 (7번), 투표 결과 순서 (8번), "여기로 확정" (9번)
// 아직 참여하지 않은 사람이 이 화면에 오면 참여 화면(/join/id)으로 보내요.
import * as Linking from 'expo-linking';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';

import { PlaceCard } from '@/components/place-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Place } from '@/types/place';
import { formatBudgetLimit, formatMeetAt, formatTasteLines } from '@/utils/format';
import { searchPlaces } from '@/utils/kakao';
import { googleMapUrl, naverMapUrl } from '@/utils/map-links';
import { listParticipants, type Participant } from '@/utils/participants';
import { rankPlaces } from '@/utils/ranking';
import { confirmPlace, getSession, type ConfirmedPlace, type Session } from '@/utils/sessions';
import { loadParticipantId } from '@/utils/storage';
import { castVote, listVotes, type Vote, type VoteValue } from '@/utils/votes';

const BLUE = '#208AEF';

export default function SessionScreen() {
  const theme = useTheme();
  // 주소에서 [id] 자리의 값을 꺼내요.
  const { id } = useLocalSearchParams<{ id: string }>();

  // 'loading' = 불러오는 중, 'error' = 실패, 'notFound' = 없는 만남, 'notJoined' = 아직 참여 안 함
  const [state, setState] = useState<'loading' | 'error' | 'notFound' | 'notJoined' | Session>(
    'loading',
  );
  const [myId, setMyId] = useState<string | null>(null); // 이 만남에서 내 참여자 id
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [votes, setVotes] = useState<Vote[]>([]);
  // 'loading' = 찾는 중, string = 오류 문구, Place[] = 찾은 장소 목록
  const [places, setPlaces] = useState<'loading' | string | Place[]>('loading');
  const [refreshing, setRefreshing] = useState(false); // 화면을 당겨서 새로고침 중인지

  // 만남 정보 + 참여자 + 투표를 불러와요. (장소 검색은 따로, 처음 한 번만)
  // useCallback: 이 함수를 매번 새로 만들지 않고 재사용해요.
  const loadAll = useCallback(async () => {
    const [session, people, allVotes] = await Promise.all([
      getSession(id),
      listParticipants(id),
      // 투표 표를 아직 안 만들었어도(003 명령문 전) 화면은 보이게, 실패하면 빈 목록으로
      listVotes(id).catch((error) => {
        console.warn('투표 불러오기 실패:', error);
        return [] as Vote[];
      }),
    ]);
    setState(session ?? 'notFound');
    setParticipants(people);
    setVotes(allVotes);
    return session;
  }, [id]);

  // 화면이 열리면: 내가 참여했는지 확인 → 전부 불러오기 → 장소 검색
  useEffect(() => {
    (async () => {
      try {
        const me = await loadParticipantId(id);
        if (!me) {
          setState('notJoined');
          return;
        }
        setMyId(me);
        const session = await loadAll();
        if (!session) return;
        try {
          setPlaces(await searchPlaces(session.area, session.tastes));
        } catch (error) {
          console.warn('장소 검색 실패:', error);
          // 개발 중(__DEV__)에는 진짜 오류 내용을 보여 줘서 원인을 찾기 쉽게 해요.
          const detail = __DEV__ && error instanceof Error ? `\n(${error.message})` : '';
          setPlaces(`장소를 불러오지 못했어요.${detail}`);
        }
      } catch (error) {
        console.warn('만남 불러오기 실패:', error);
        setState('error');
      }
    })();
  }, [id, loadAll]);

  // 화면을 아래로 당기면 참여자·투표·확정 상태를 새로 불러와요. (친구가 투표했는지 확인할 때)
  async function handleRefresh() {
    setRefreshing(true);
    try {
      await loadAll();
    } catch (error) {
      console.warn('새로고침 실패:', error);
    }
    setRefreshing(false);
  }

  // 👍/👎 누르기 (7번). 화면을 먼저 바꾸고(빠르게 느껴지게), 그다음 서버에 저장해요.
  async function handleVote(placeId: string, value: VoteValue) {
    if (!myId) return;
    const before = votes; // 실패하면 되돌리려고 기억해 둬요
    // 내 예전 투표(같은 장소)는 빼고, 새 투표를 넣어요 → "마지막 선택으로 덮어쓰기"
    setVotes([
      ...votes.filter((v) => !(v.participantId === myId && v.placeId === placeId)),
      { participantId: myId, placeId, value },
    ]);
    try {
      await castVote(id, placeId, value);
    } catch (error) {
      console.warn('투표 실패:', error);
      setVotes(before);
      const detail =
        __DEV__ && error instanceof Object && 'message' in error
          ? `\n(${String(error.message)})`
          : '';
      Alert.alert('투표하지 못했어요', `잠시 후 다시 눌러 주세요.${detail}`);
    }
  }

  // "여기로 확정" (9번). 한 번 더 물어보고 저장해요.
  function handleConfirm(place: Place) {
    Alert.alert('이 장소로 확정할까요?', `${place.name}\n${place.address}`, [
      { text: '취소', style: 'cancel' },
      {
        text: '확정',
        onPress: async () => {
          try {
            await confirmPlace(id, place);
            await loadAll();
          } catch (error) {
            console.warn('확정 실패:', error);
            const detail =
              __DEV__ && error instanceof Object && 'message' in error
                ? `\n(${String(error.message)})`
                : '';
            Alert.alert('확정하지 못했어요', `잠시 후 다시 눌러 주세요.${detail}`);
          }
        },
      },
    ]);
  }

  // "친구 초대하기" (6번): 참여 화면 링크를 만들어서 아이폰 공유 창을 띄워요.
  async function handleInvite(session: Session) {
    // createURL: 지금 환경에 맞는 링크를 만들어 줘요.
    // Expo Go에서는 exp://PC주소:8081/--/join/id, 나중에 진짜 앱에서는 datemate://join/id
    const url = Linking.createURL(`/join/${session.id}`);
    await Share.share({
      message: `${session.hostNickname}님이 datemate 만남에 초대했어요!\n📅 ${formatMeetAt(session.meetAt)}\n📍 ${session.area}\n\n${url}`,
    });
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

  // 여기까지 오면 state는 Session이에요. (TypeScript도 알아서 알아채요)
  const session = state;
  // 확정은 만남을 만든 사람만 할 수 있어요. (내 참여자 정보의 닉네임이 만든 사람과 같은지)
  const me = participants.find((p) => p.id === myId);
  const isHost = me?.nickname === session.hostNickname;

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        // RefreshControl: 화면을 아래로 당기면 빙글빙글 돌며 새로고침하는 아이폰 기본 기능
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}>
        <ThemedText type="subtitle">{session.area}에서 만나요 🎉</ThemedText>

        {/* 최종 확정된 장소 (9번) */}
        {session.confirmedPlace && <ConfirmedBanner place={session.confirmedPlace} />}

        {/* 만남 정보 카드 */}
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

        {/* 함께하는 사람 + 초대 버튼 (6번) */}
        <View style={styles.section}>
          <ThemedText type="smallBold">함께하는 사람 ({participants.length}명)</ThemedText>
          <ThemedText>{participants.map((p) => p.nickname).join(', ')}</ThemedText>
          <Pressable
            onPress={() => handleInvite(session)}
            style={({ pressed }) => [styles.blueButton, pressed && { opacity: 0.7 }]}>
            <ThemedText style={styles.whiteText}>💌 친구 초대하기</ThemedText>
          </Pressable>
          <ThemedText type="small" themeColor="textSecondary">
            친구가 들어왔거나 투표했는지 보려면 화면을 아래로 당겨 주세요.
          </ThemedText>
        </View>

        {/* 추천 장소 + 투표 (5·7·8·9번) */}
        <ThemedText type="smallBold" style={styles.sectionTitle}>
          추천 장소
        </ThemedText>
        {places === 'loading' ? (
          <ActivityIndicator />
        ) : typeof places === 'string' ? (
          // typeof 값 === 'string' : 글자인지 확인. 글자면 오류 문구예요.
          <ThemedText themeColor="textSecondary">{places}</ThemedText>
        ) : places.length === 0 ? (
          <ThemedText themeColor="textSecondary">
            이 지역에서 맞는 장소를 찾지 못했어요. 지역 이름을 바꿔서 다시 만들어 보세요.
          </ThemedText>
        ) : (
          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary">
              모두 👍한 곳이 맨 위, 그다음은 👍 많은 순이에요. 투표 전에는 카카오 정확도순이에요.
              {isHost ? '\n마음에 드는 곳을 "여기로 확정"해 주세요.' : ''}
            </ThemedText>
            {/* rankPlaces: 투표 결과로 순서를 다시 정해요 (8번) */}
            {rankPlaces(places, votes, participants.length, myId).map((item, index) => (
              <PlaceCard
                key={item.place.id}
                item={item}
                rank={index + 1}
                isConfirmed={session.confirmedPlace?.id === item.place.id}
                canConfirm={isHost}
                onVote={(value) => handleVote(item.place.id, value)}
                onConfirm={() => handleConfirm(item.place)}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

// 최종 확정된 장소를 보여 주는 띠 (9번). "지도 앱에서 열기"를 누르면 어느 지도로 열지 물어봐요.
function ConfirmedBanner({ place }: { place: ConfirmedPlace }) {
  function openMap() {
    // 지도 주소를 만들 때 Place 모양이 필요해서, 필요한 칸만 채워서 넘겨요.
    const asPlace = { name: place.name, address: place.address } as Place;
    Alert.alert('어느 지도에서 열까요?', place.name, [
      { text: '카카오맵', onPress: () => Linking.openURL(place.url) },
      { text: '네이버지도', onPress: () => Linking.openURL(naverMapUrl(asPlace)) },
      { text: '구글지도', onPress: () => Linking.openURL(googleMapUrl(asPlace)) },
      { text: '취소', style: 'cancel' },
    ]);
  }

  return (
    <View style={styles.confirmed}>
      <ThemedText type="small" style={styles.whiteText}>
        ✅ 여기서 만나요
      </ThemedText>
      <ThemedText style={[styles.whiteText, styles.confirmedName]}>{place.name}</ThemedText>
      <ThemedText type="small" style={styles.whiteSoft}>
        {place.address}
      </ThemedText>
      <Pressable
        onPress={openMap}
        style={({ pressed }) => [styles.whiteButton, pressed && { opacity: 0.7 }]}>
        <ThemedText style={styles.blueText}>🗺️ 지도 앱에서 열기</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  content: { padding: Spacing.four, gap: Spacing.three },
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  host: { marginTop: Spacing.two },
  section: { gap: Spacing.two },
  sectionTitle: { marginTop: Spacing.two },
  blueButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteText: { color: '#ffffff', fontWeight: 700 },
  whiteSoft: { color: '#ffffffcc' }, // cc = 약간 투명하게
  blueText: { color: BLUE, fontWeight: 700 },
  confirmed: { backgroundColor: BLUE, borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  confirmedName: { fontSize: 20 },
  whiteButton: {
    marginTop: Spacing.two,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
