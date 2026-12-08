// 추천 장소 하나를 보여 주는 카드 부품이에요.
// 이름, 분류, 주소, 그리고 지도 앱 3곳에서 리뷰를 볼 수 있는 버튼이 있어요.
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Place } from '@/types/place';
import { googleMapUrl, kakaoMapUrl, naverMapUrl } from '@/utils/map-links';

type PlaceCardProps = {
  place: Place;
  rank: number; // 몇 번째 후보인지 (1, 2, 3...)
};

export function PlaceCard({ place, rank }: PlaceCardProps) {
  const theme = useTheme();

  // 지도 버튼 세 개의 정보. 배열로 만들어 두고 map으로 그리면 코드가 짧아져요.
  const links = [
    { label: '카카오맵', url: kakaoMapUrl(place) },
    { label: '네이버지도', url: naverMapUrl(place) },
    { label: '구글지도', url: googleMapUrl(place) },
  ];

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold">
        {rank}. {place.name}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {place.category} · {place.address}
      </ThemedText>

      {/* 지도 버튼 줄. Linking.openURL: 주소를 열어요 (지도 앱이나 사파리로) */}
      <View style={styles.links}>
        {links.map((link) => (
          <Pressable
            key={link.label}
            onPress={() => Linking.openURL(link.url)}
            style={({ pressed }) => [
              styles.linkButton,
              { borderColor: theme.textSecondary },
              pressed && { opacity: 0.5 },
            ]}>
            <ThemedText type="small">{link.label}</ThemedText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  links: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.two },
  linkButton: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
});
