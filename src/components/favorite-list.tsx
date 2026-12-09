// ❤️ 저장한 장소 목록 (마이 탭)
// 위에는 전체 / 밥 / 카페·술 / 놀거리 버튼, 아래에는 장소 줄들.
// 줄을 누르면 카카오맵이 열리고, ✕ 를 누르면 저장을 취소해요.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { TASTE_GROUPS } from '@/constants/session-options';
import { useTheme } from '@/hooks/use-theme';
import type { Favorite } from '@/utils/favorites';
import { openSafeUrl } from '@/utils/safe-url';

type Props = {
  favorites: Favorite[];
  onRemove: (favorite: Favorite) => void;
};

// 이 장소가 어느 묶음(밥 / 카페·술 / 놀거리)인지 찾아요. 못 찾으면 null
function groupOf(tasteId: string): string | null {
  const group = TASTE_GROUPS.find((g) => g.options.some((option) => option.id === tasteId));
  return group?.title ?? null;
}

export function FavoriteList({ favorites, onRemove }: Props) {
  const theme = useTheme();
  const [filter, setFilter] = useState<string | null>(null); // null = 전체

  if (favorites.length === 0) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        아직 저장한 장소가 없어요.{'\n'}만남 화면의 장소 카드에서 🤍 를 눌러 보세요.
      </ThemedText>
    );
  }

  const shown = filter ? favorites.filter((f) => groupOf(f.tasteId) === filter) : favorites;

  return (
    <View style={styles.wrap}>
      {/* 묶음 고르기 버튼 */}
      <View style={styles.chips}>
        <Chip label="전체" selected={filter === null} onPress={() => setFilter(null)} />
        {TASTE_GROUPS.map((group) => (
          <Chip
            key={group.title}
            label={group.title}
            selected={filter === group.title}
            onPress={() => setFilter(group.title)}
          />
        ))}
      </View>

      {shown.length === 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          이 묶음에 저장한 장소가 없어요.
        </ThemedText>
      )}

      {shown.map((favorite) => (
        <View
          key={favorite.placeId}
          style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
          {/* 누르면 카카오맵에서 열려요 (리뷰 보기) */}
          <Pressable
            onPress={() => openSafeUrl(favorite.kakaoUrl)}
            style={({ pressed }) => [styles.info, pressed && { opacity: 0.6 }]}>
            <ThemedText type="smallBold" numberOfLines={1}>
              ❤️ {favorite.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {favorite.category}
              {favorite.address ? ` · ${favorite.address}` : ''}
            </ThemedText>
          </Pressable>
          <Pressable
            onPress={() => onRemove(favorite)}
            hitSlop={10}
            style={({ pressed }) => pressed && { opacity: 0.5 }}>
            <ThemedText themeColor="textSecondary">✕</ThemedText>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 14,
    padding: Spacing.three,
  },
  info: { flex: 1, gap: Spacing.half },
});
