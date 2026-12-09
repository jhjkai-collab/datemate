// 좌우로 쓱쓱 넘기면서 장소를 고르는 카드 줄이에요.
// 카드마다: 이름(+ ❤️ 저장 버튼), 분류·주소, 누가 골랐는지, 지도 버튼 3개, "이걸로 고르기" 버튼 (만든 사람에겐 "확정"도)
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Place } from '@/types/place';
import { showAlert } from '@/utils/dialog';
import { toggleFavorite, useFavoriteIds } from '@/utils/favorites';
import { googleMapUrl, kakaoMapUrl, naverMapUrl } from '@/utils/map-links';
import { openSafeUrl } from '@/utils/safe-url';

const BLUE = '#208AEF';
const CARD_WIDTH = 250; // 카드 한 장의 너비
const GAP = Spacing.two; // 카드 사이 간격

type Props = {
  places: Place[];
  myPickId: string | null; // 내가 고른 장소 id
  pickers: Record<string, string[]>; // 장소 id → 그 장소를 고른 사람 닉네임들
  confirmedId: string | null; // 확정된 장소 id
  canConfirm: boolean; // 확정 버튼을 보여 줄지 (만든 사람만)
  onPick: (place: Place) => void;
  onConfirm: (place: Place) => void;
};

export function PlaceCarousel({
  places,
  myPickId,
  pickers,
  confirmedId,
  canConfirm,
  onPick,
  onConfirm,
}: Props) {
  const theme = useTheme();
  const favoriteIds = useFavoriteIds(); // 내가 ❤️ 저장한 장소들

  // 하트 누르기: 저장 ↔ 취소
  async function handleHeart(place: Place) {
    try {
      await toggleFavorite(place);
    } catch (error) {
      const message = error instanceof Object && 'message' in error ? String(error.message) : '';
      showAlert(
        '저장하지 못했어요',
        message.includes('너무 많아요') ? message : '잠시 후 다시 해 주세요.',
      );
    }
  }

  return (
    // horizontal: 가로로 스크롤. snapToInterval: 손을 떼면 카드 한 장 단위로 딱 멈춰요.
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={CARD_WIDTH + GAP}
      decelerationRate="fast"
      contentContainerStyle={styles.row}>
      {places.map((place) => {
        const mine = place.id === myPickId;
        const confirmed = place.id === confirmedId;
        const who = pickers[place.id] ?? [];
        return (
          <View
            key={place.id}
            style={[
              styles.card,
              { backgroundColor: theme.backgroundElement },
              (mine || confirmed) && { borderColor: BLUE, borderWidth: 2 },
            ]}>
            {/* 이름 + 하트. 직접 적은 항목(지도 주소 없음)은 저장할 수 없어서 하트를 숨겨요 */}
            <View style={styles.titleRow}>
              <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
                {place.name}
              </ThemedText>
              {place.kakaoUrl !== '' && (
                <Pressable
                  onPress={() => handleHeart(place)}
                  hitSlop={10} // 손가락이 조금 빗나가도 눌리게
                  style={({ pressed }) => pressed && { opacity: 0.5 }}>
                  <ThemedText>{favoriteIds.has(place.id) ? '❤️' : '🤍'}</ThemedText>
                </Pressable>
              )}
            </View>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
              {/* 직접 적은 항목은 주소가 없어서 분류만 보여 줘요 */}
              {place.address ? `${place.category} · ${place.address}` : place.category}
            </ThemedText>
            {/* 누가 골랐는지 */}
            <ThemedText type="small" style={styles.who} numberOfLines={1}>
              {confirmed ? '✅ 확정 ' : ''}
              {who.length > 0 ? `🙋 ${who.join(', ')}` : ' '}
            </ThemedText>

            {/* 지도 버튼: 리뷰 확인용. 직접 적은 항목(지도 주소 없음)은 숨겨요 */}
            {place.kakaoUrl !== '' && (
              <View style={styles.links}>
                {[
                  { label: '카카오', url: kakaoMapUrl(place) },
                  { label: '네이버', url: naverMapUrl(place) },
                  { label: '구글', url: googleMapUrl(place) },
                ].map((link) => (
                  <Pressable
                    key={link.label}
                    onPress={() => openSafeUrl(link.url)}
                    style={({ pressed }) => [
                      styles.pill,
                      { borderColor: theme.textSecondary },
                      pressed && { opacity: 0.5 },
                    ]}>
                    <ThemedText type="small">{link.label}</ThemedText>
                  </Pressable>
                ))}
              </View>
            )}

            {/* 고르기 / 확정 버튼 */}
            <View style={styles.links}>
              <Pressable
                onPress={() => onPick(place)}
                style={({ pressed }) => [
                  styles.action,
                  mine ? styles.filled : { borderColor: BLUE },
                  pressed && { opacity: 0.6 },
                ]}>
                <ThemedText type="small" style={mine ? styles.white : styles.blue}>
                  {mine ? '✓ 내 선택' : '이걸로 고르기'}
                </ThemedText>
              </Pressable>
              {canConfirm && !confirmed && (
                <Pressable
                  onPress={() => onConfirm(place)}
                  style={({ pressed }) => [
                    styles.action,
                    styles.filled,
                    pressed && { opacity: 0.6 },
                  ]}>
                  <ThemedText type="small" style={styles.white}>
                    확정
                  </ThemedText>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: GAP, paddingRight: Spacing.three },
  card: { width: CARD_WIDTH, borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  title: { flex: 1 },
  who: { color: BLUE },
  links: { flexDirection: 'row', gap: Spacing.one, marginTop: Spacing.one },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
  },
  action: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: Spacing.one,
    alignItems: 'center',
  },
  filled: { backgroundColor: BLUE, borderColor: BLUE },
  white: { color: '#ffffff', fontWeight: 700 },
  blue: { color: BLUE, fontWeight: 700 },
});
