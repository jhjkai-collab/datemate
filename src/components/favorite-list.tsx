// ❤️ 저장한 장소 목록 (마이 탭)
// 위에는 묶음 고르기(전체 / 밥 / 카페·술 / 놀거리, 옆으로 미는 한 줄), 아래에는 장소 줄들.
// - 묶음 고르기는 저장한 장소가 두 묶음 이상일 때만 보여요. (하나뿐이면 고를 필요가 없어서)
// - 줄을 누르면 카카오맵이 열리고, ❤️ 를 누르면 저장을 취소해요. (줄이 접히며 사라져요)
// - 처음에는 5곳만 보여 주고, "더 보기"로 전부 펼쳐요.
import { useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, EmptyState, PressableScale } from '@/components/ui-kit';
import { Motion, Radius, Spacing } from '@/constants/theme';
import { TASTE_GROUPS } from '@/constants/session-options';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import type { Favorite } from '@/utils/favorites';
import { openSafeUrl } from '@/utils/safe-url';

type Props = {
  favorites: Favorite[];
  onRemove: (favorite: Favorite) => void;
};

const PREVIEW = 5; // 처음에 보여 줄 장소 수

// 이 장소가 어느 묶음(밥 / 카페·술 / 놀거리)인지 찾아요. 못 찾으면 null
function groupOf(tasteId: string): string | null {
  const group = TASTE_GROUPS.find((g) => g.options.some((option) => option.id === tasteId));
  return group?.title ?? null;
}

// 묶음 제목 앞의 그림 글자만 꺼내요. '🍽️ 밥' → '🍽️' (못 찾으면 📍)
function groupEmoji(tasteId: string): string {
  return groupOf(tasteId)?.split(' ')[0] ?? '📍';
}

export function FavoriteList({ favorites, onRemove }: Props) {
  const [filter, setFilter] = useState<string | null>(null); // null = 전체
  const [expanded, setExpanded] = useState(false); // "더 보기"로 전부 펼쳤는지

  // 빈 화면: 어디서 저장하는지 알려 줘요
  if (favorites.length === 0) {
    return (
      <Card tone="outline">
        <EmptyState
          emoji="♡"
          title="아직 저장한 장소가 없어요"
          body="만남 화면의 장소 카드에서 ♡를 눌러 모아 보세요."
        />
      </Card>
    );
  }

  // 묶음마다 몇 곳인지 세요. 예: { '🍽️ 밥': 3, '☕ 카페·술': 1 }
  const counts: Record<string, number> = {};
  for (const favorite of favorites) {
    const group = groupOf(favorite.tasteId);
    if (group) counts[group] = (counts[group] ?? 0) + 1;
  }
  const groups = TASTE_GROUPS.filter((group) => counts[group.title]); // 저장한 장소가 있는 묶음만
  // 고른 묶음의 장소를 모두 지웠으면 저절로 "전체"로 돌아가요
  const active = filter && counts[filter] ? filter : null;
  const filtered = active ? favorites.filter((f) => groupOf(f.tasteId) === active) : favorites;
  const shown = expanded ? filtered : filtered.slice(0, PREVIEW);
  const moreCount = filtered.length - shown.length; // 접혀 있는 장소 수

  return (
    <View>
      {/* 묶음 고르기 (숫자 = 저장한 장소 수). 좁은 폰에서도 줄바꿈 없이 옆으로 밀어서 봐요 */}
      {groups.length >= 2 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipScroll}
          contentContainerStyle={styles.chips}>
          <Chip
            label={`전체 ${favorites.length}`}
            selected={active === null}
            onPress={() => setFilter(null)}
          />
          {groups.map((group) => (
            <Chip
              key={group.title}
              label={`${group.title} ${counts[group.title]}`}
              selected={active === group.title}
              onPress={() => setFilter(group.title)}
            />
          ))}
        </ScrollView>
      )}

      {shown.map((favorite) => (
        <FavoriteRow key={favorite.placeId} favorite={favorite} onRemove={onRemove} />
      ))}

      {/* 더 보기 / 접기 */}
      {moreCount > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          label={`${moreCount}곳 더 보기`}
          onPress={() => setExpanded(true)}
          style={styles.center}
        />
      ) : expanded && filtered.length > PREVIEW ? (
        <Button
          variant="ghost"
          size="sm"
          label="접기"
          onPress={() => setExpanded(false)}
          style={styles.center}
        />
      ) : null}
    </View>
  );
}

// 장소 한 줄: [묶음 그림] 이름 / 분류 · 주소 ............ [❤️]
function FavoriteRow({
  favorite,
  onRemove,
}: {
  favorite: Favorite;
  onRemove: (favorite: Favorite) => void;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  // 지울 때 줄이 위로 접히며 흐려지는 애니메이션 (1 = 보임 → 0 = 사라짐)
  const [leave] = useState(() => new Animated.Value(1));
  const [collapseFrom, setCollapseFrom] = useState<number | null>(null); // 접히기 시작한 높이 (null = 그대로)
  const heightRef = useRef(0); // 지금 줄 높이. 화면 그리기에는 안 쓰고, 지울 때만 읽어요
  const removing = collapseFrom !== null;

  function remove() {
    if (removing) return; // 이미 지우는 중
    if (reduced || heightRef.current === 0) {
      onRemove(favorite); // 동작 줄이기: 바로 지워요
      return;
    }
    setCollapseFrom(heightRef.current);
    Animated.timing(leave, {
      toValue: 0,
      duration: Motion.base,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // 높이(height)는 네이티브 드라이버로 못 움직여요
    }).start(() => onRemove(favorite)); // 다 접히면 목록에서 빼요
  }

  // 분류 · 주소 (없는 칸은 빼요)
  const detail = [favorite.category, favorite.address].filter(Boolean).join(' · ');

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
      <View style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
        {/* 누르면 카카오맵에서 열려요 (리뷰 보기) */}
        <PressableScale
          onPress={() => openSafeUrl(favorite.kakaoUrl)}
          scaleTo={0.98}
          accessibilityRole="link"
          accessibilityLabel={detail ? `${favorite.name}, ${detail}` : favorite.name}
          accessibilityHint="카카오맵에서 열어요"
          style={styles.info}>
          <View style={[styles.emojiTile, { backgroundColor: theme.background }]}>
            <ThemedText style={styles.emoji}>{groupEmoji(favorite.tasteId)}</ThemedText>
          </View>
          <View style={styles.texts}>
            <ThemedText type="smallBold" numberOfLines={1}>
              {favorite.name}
            </ThemedText>
            {detail ? (
              <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                {detail}
              </ThemedText>
            ) : null}
          </View>
        </PressableScale>
        {/* ❤️ 를 누르면 저장 취소 (장소 카드의 하트와 같은 약속). 누르는 순간 🤍 로 바뀌어요 */}
        <PressableScale
          onPress={remove}
          accessibilityRole="button"
          accessibilityLabel={`${favorite.name} 저장 취소`}
          style={styles.heartButton}>
          <ThemedText style={styles.heart}>{removing ? '🤍' : '❤️'}</ThemedText>
        </PressableScale>
      </View>
      {/* 줄 사이 간격. 줄과 함께 접혀서, 지운 뒤에 아래 줄이 툭 튀어오르지 않아요 */}
      <View style={styles.gap} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  chipScroll: { flexGrow: 0, marginBottom: Spacing.three },
  chips: { flexDirection: 'row', gap: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    paddingLeft: Spacing.two,
    paddingRight: Spacing.one,
    paddingVertical: Spacing.two,
  },
  info: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  emojiTile: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 18, lineHeight: 22 },
  texts: { flex: 1, gap: Spacing.half },
  heartButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heart: { fontSize: 18, lineHeight: 22 },
  gap: { height: Spacing.two },
  center: { alignSelf: 'center' },
});
