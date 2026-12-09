// 추천 장소 하나를 보여 주는 카드 부품이에요.
// 이름, 분류, 주소, 지도 앱 3곳에서 리뷰를 볼 수 있는 버튼 (5번)
// 👍/🤔/👎 투표 버튼과 투표 수 (7·8번), "여기로 확정·변경" 버튼 (9번)이 있어요.
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { RankedPlace } from '@/utils/ranking';
import { googleMapUrl, kakaoMapUrl, naverMapUrl } from '@/utils/map-links';
import type { VoteValue } from '@/utils/votes';

type PlaceCardProps = {
  item: RankedPlace; // 장소 + 투표 수 + 내 투표
  rank: number; // 몇 번째인지 (1, 2, 3...)
  isConfirmed: boolean; // 이미 최종 확정된 장소인지
  canConfirm: boolean; // 내가 확정 버튼을 누를 수 있는 사람인지 (만든 사람만)
  hasConfirmed: boolean; // 다른 장소가 이미 확정돼 있는지 (그럼 버튼이 "여기로 변경"이 돼요)
  onVote: (value: VoteValue) => void; // 👍/🤔/👎를 눌렀을 때
  onConfirm: () => void; // "여기로 확정"을 눌렀을 때
};

const BLUE = '#208AEF';

export function PlaceCard({
  item,
  rank,
  isConfirmed,
  canConfirm,
  hasConfirmed,
  onVote,
  onConfirm,
}: PlaceCardProps) {
  const theme = useTheme();
  const { place, up, down, meh, everyoneLiked, myVote } = item;

  // 지도 버튼 세 개의 정보. 배열로 만들어 두고 map으로 그리면 코드가 짧아져요.
  const links = [
    { label: '카카오맵', url: kakaoMapUrl(place) },
    { label: '네이버지도', url: naverMapUrl(place) },
    { label: '구글지도', url: googleMapUrl(place) },
  ];

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement },
        // 확정된 장소는 파란 테두리로 눈에 띄게
        isConfirmed && { borderColor: BLUE, borderWidth: 2 },
      ]}>
      {/* 배지: 확정됨 / 모두 좋아요 */}
      {isConfirmed && (
        <ThemedText type="smallBold" style={styles.badgeBlue}>
          ✅ 최종 확정
        </ThemedText>
      )}
      {!isConfirmed && everyoneLiked && (
        <ThemedText type="smallBold" style={styles.badgePink}>
          💕 모두 좋아요
        </ThemedText>
      )}

      <ThemedText type="smallBold">
        {rank}. {place.name}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {place.category} · {place.address}
      </ThemedText>

      {/* 지도 버튼 줄. Linking.openURL: 주소를 열어요 (지도 앱이나 사파리로) */}
      <View style={styles.row}>
        {links.map((link) => (
          <Pressable
            key={link.label}
            onPress={() => Linking.openURL(link.url)}
            style={({ pressed }) => [
              styles.pill,
              { borderColor: theme.textSecondary },
              pressed && { opacity: 0.5 },
            ]}>
            <ThemedText type="small">{link.label}</ThemedText>
          </Pressable>
        ))}
      </View>

      {/* 투표 줄: 내가 누른 쪽은 파랗게 칠해져요. 다시 다른 쪽을 누르면 마지막 선택으로 바뀌어요. */}
      <View style={styles.row}>
        <VoteButton label={`👍 ${up}`} selected={myVote === 1} onPress={() => onVote(1)} />
        <VoteButton label={`🤔 ${meh}`} selected={myVote === 0} onPress={() => onVote(0)} />
        <VoteButton label={`👎 ${down}`} selected={myVote === -1} onPress={() => onVote(-1)} />
        {/* flex: 1 짜리 빈 상자로 오른쪽 끝까지 밀어내요 */}
        <View style={styles.spacer} />
        {canConfirm && !isConfirmed && (
          <Pressable
            onPress={onConfirm}
            style={({ pressed }) => [
              styles.pill,
              styles.confirmButton,
              pressed && { opacity: 0.7 },
            ]}>
            <ThemedText type="small" style={styles.whiteText}>
              {hasConfirmed ? '여기로 변경' : '여기로 확정'}
            </ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// 👍/👎 버튼 하나. 카드 안에서만 쓰는 작은 부품이라 같은 파일에 뒀어요.
function VoteButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.pill,
        selected
          ? { backgroundColor: BLUE, borderColor: BLUE }
          : { borderColor: theme.textSecondary },
        pressed && { opacity: 0.6 },
      ]}>
      <ThemedText type="small" style={selected ? styles.whiteText : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  // flexWrap: 버튼이 한 줄에 다 안 들어가면 다음 줄로 넘겨요
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  spacer: { flex: 1 },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  confirmButton: { backgroundColor: BLUE, borderColor: BLUE },
  whiteText: { color: '#ffffff', fontWeight: 700 },
  badgeBlue: { color: BLUE },
  badgePink: { color: '#E5487D' },
});
