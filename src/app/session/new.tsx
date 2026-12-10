// ⭐ 새 만남 만들기 화면 (3·4번 기능)
// 파일 위치가 src/app/session/new.tsx 라서 이 화면의 주소는 "/session/new"예요.
// ① 언제 ② 어디서 ③ 뭐 할지 차례로 정하고(제목은 선택), 아래 "만남 만들기"를 누르면 Supabase에 저장해요.
// 빠르게 끝내기: 꼭 필요한 것만 위에서부터 묻고, 다 채운 단계는 숫자가 ✓로 바뀌어요.
// "만남 만들기" 버튼은 화면 아래에 늘 붙어 있어서, 내려 찾지 않아도 돼요.
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip } from '@/components/chip';
import { TripDateField } from '@/components/trip-date-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui-kit';
import { AREA_MIN_LENGTH, TASTE_GROUPS } from '@/constants/session-options';
import { NATIVE_DRIVER, Radius, Spacing, KEYBOARD_DISMISS_MODE } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { SessionDraft, TasteId } from '@/types/session';
import { askText, showAlert } from '@/utils/dialog';
import { autoTitle, formatMeetAt, TITLE_MAX } from '@/utils/format';
import { formatTripLength, formatTripRange } from '@/utils/trip-days';
import { createSession } from '@/utils/sessions';
import { validateNickname } from '@/utils/nickname';
import { loadNickname, saveNickname } from '@/utils/storage';

// 처음에 보여 줄 날짜·시간: 오늘 저녁 7시. 이미 7시가 지났으면 내일 저녁 7시.
function defaultMeetAt(): Date {
  const date = new Date();
  if (date.getHours() >= 19) {
    date.setDate(date.getDate() + 1); // 하루 더하기
  }
  date.setHours(19, 0, 0, 0); // 19시 0분 0초로 맞추기
  return date;
}

// 입력칸 이름. 지금 누르고 있는 칸의 테두리를 주인공 색으로 칠할 때 써요.
type Field = 'area' | 'title';

export default function NewSessionScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets(); // 아이폰 아래쪽 홈 막대만큼 버튼 아래를 비워 두려고요

  // 화면이 기억하는 입력값들. <...> 안은 TypeScript에게 "이 칸에는 이런 값만 들어가"라고 알려 주는 부분이에요.
  const [meetAt, setMeetAt] = useState<Date>(defaultMeetAt);
  const [endDate, setEndDate] = useState<Date | null>(null); // 몇 박 며칠이면 마지막 날, 당일치기면 null
  const [title, setTitle] = useState(''); // 만남 제목 (선택)
  const [area, setArea] = useState('');
  const [tastes, setTastes] = useState<TasteId[]>([]); // 처음엔 빈 목록
  const [isSaving, setIsSaving] = useState(false); // 저장하는 중인지
  const [focused, setFocused] = useState<Field | null>(null); // 지금 누르고 있는 입력칸
  const [areaTouched, setAreaTouched] = useState(false); // 지역 칸을 한 번이라도 떠났는지

  // 취향 칩을 눌렀을 때: 이미 골랐으면 빼고, 안 골랐으면 넣어요. (켜고 끄기)
  function toggleTaste(id: TasteId) {
    setTastes((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  }

  // 꼭 필요한 칸이 채워졌는지 확인해요. 하나라도 비면 "만남 만들기" 버튼이 눌리지 않아요.
  const trimmedArea = area.trim(); // 앞뒤 빈칸 없애기
  const isAreaOk = trimmedArea.length >= AREA_MIN_LENGTH;
  const canSubmit = isAreaOk && tastes.length > 0;
  // 지역을 1글자만 쓰고 칸을 떠났을 때만 빨갛게 알려 줘요. (쓰는 도중에 혼나면 불편하니까요)
  const showAreaError = areaTouched && focused !== 'area' && trimmedArea.length > 0 && !isAreaOk;

  // 버튼 바로 위 한 줄: 아직 남은 것을 알려 주고, 다 채우면 만들 만남을 요약해서 보여 줘요.
  let status: string;
  if (trimmedArea.length === 0 && tastes.length === 0) {
    status = '어디서 만날지 쓰고, 뭐 할지 골라 주세요.';
  } else if (trimmedArea.length === 0) {
    status = '어디서 만날지 써 주세요.';
  } else if (!isAreaOk) {
    status = `지역은 ${AREA_MIN_LENGTH}글자 이상 써 주세요.`;
  } else if (tastes.length === 0) {
    status = '뭐 할지 하나 이상 골라 주세요.';
  } else {
    // 몇 박 며칠이면 "12/20 (토) ~ 12/22 (월) · 2박 3일", 당일치기면 날짜·시각
    status = endDate
      ? `✅ ${formatTripRange(meetAt, endDate)} · ${formatTripLength(meetAt, endDate)} · ${trimmedArea}`
      : `✅ ${formatMeetAt(meetAt)} · ${trimmedArea}`;
  }

  // 입력칸 테두리 색: 오류면 빨강, 누르고 있으면 주인공 색, 아니면 얇은 기본 테두리
  function borderFor(field: Field, hasError = false): string {
    if (hasError) return theme.danger;
    return focused === field ? theme.accent : theme.border;
  }

  // 칸을 떠날 때: 다른 칸으로 바로 옮겨 간 경우엔 그 칸 표시를 지우지 않아요.
  function blur(field: Field) {
    setFocused((now) => (now === field ? null : now));
  }

  // "만남 만들기"를 누르면: Supabase에 저장 → 성공하면 저장된 만남 화면으로 이동
  async function handleSubmit() {
    if (!canSubmit || isSaving) return; // 저장 중에 또 누르면 두 번 저장되니까 막아요

    // .env에 Supabase 주소·키를 아직 안 넣었으면 안내만 해요. (개발할 때만 보이는 안내)
    if (!isSupabaseConfigured) {
      showAlert('Supabase 연결이 필요해요', '.env 파일에 Supabase 주소와 키를 넣어 주세요.');
      return;
    }

    // 입력값을 설계도(SessionDraft) 모양으로 묶어요.
    const draft: SessionDraft = {
      title,
      meetAt,
      endDate,
      area: trimmedArea,
      tastes,
    };

    setIsSaving(true);
    try {
      // 닉네임이 없을 수 있어요: 카카오톡 안 브라우저는 사파리와 저장소가 따로라서,
      // 사파리에서 정한 닉네임이 카톡에서는 없어요. 예전엔 빈 닉네임으로 저장하다 실패했어요.
      const nickname = (await loadNickname()) ?? (await askNewNickname());
      if (!nickname) {
        setIsSaving(false);
        return; // 취소했으면 아무것도 안 해요 (입력한 내용은 그대로 남아요)
      }
      const saved = await createSession(draft, nickname);
      // 저장된 만남 화면으로 "바꿔치기". 그 화면에서 뒤로 가면 입력 화면이 아니라 홈으로 가요.
      router.replace(`/session/${saved.id}`);
    } catch (error) {
      // 인터넷이 끊겼거나, 권한이 없거나 등등. 개발자용 기록을 남기고 사용자에게 알려 줘요.
      console.warn('만남 저장 실패:', error);
      // __DEV__: 개발 중(Expo Go)일 때만 true. 개발 중에는 진짜 오류 내용을 같이 보여 줘서 원인을 찾기 쉽게 해요.
      const detail =
        __DEV__ && error instanceof Object && 'message' in error
          ? `\n\n(${String(error.message)})`
          : '';
      // 횟수 제한에 걸린 경우엔 데이터베이스가 보낸 안내 글을 그대로 보여 줘요
      const message = error instanceof Object && 'message' in error ? String(error.message) : '';
      if (message.includes('너무 많이')) showAlert('오늘은 더 만들 수 없어요', message);
      // 데이터베이스가 "규칙에 안 맞아요"라고 한 경우 (예: 닉네임·지역 글자) → 그 안내를 그대로 보여 줘요
      else if (/쓸 수|고를 수/.test(message)) showAlert('만남을 만들지 못했어요', message);
      else showAlert('만남을 만들지 못했어요', `인터넷 연결을 확인하고 다시 눌러 주세요.${detail}`);
      setIsSaving(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      {/* ScrollView: 내용이 화면보다 길면 위아래로 밀어서 볼 수 있게 해요.
          keyboardShouldPersistTaps: 키보드가 떠 있어도 칩·버튼을 한 번에 누를 수 있게 해요.
          automaticallyAdjustKeyboardInsets: (아이폰) 키보드가 입력칸을 가리지 않게 알아서 올려 줘요. */}
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={KEYBOARD_DISMISS_MODE}
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic">
        {/* ① 날짜·시간: 처음부터 "저녁 7시"가 들어 있어서 바로 ✓예요. 바꾸고 싶을 때만 눌러요 */}
        <Step number={1} done title="언제 만나요?">
          {/* 당일치기는 날짜·시간 하나, 1박 이상은 가는 날·오는 날 달력 (components/trip-date-field) */}
          <TripDateField
            meetAt={meetAt}
            endDate={endDate}
            onChange={(nextMeetAt, nextEnd) => {
              setMeetAt(nextMeetAt);
              setEndDate(nextEnd);
            }}
          />
        </Step>

        {/* ② 지역 */}
        <Step number={2} done={isAreaOk} title="어디서 만나요?">
          <TextInput
            value={area}
            onChangeText={setArea}
            placeholder="예: 강남역, 성수동, 홍대"
            placeholderTextColor={theme.textSecondary}
            maxLength={20}
            autoCorrect={false}
            returnKeyType="done"
            clearButtonMode="while-editing"
            accessibilityLabel="만날 지역"
            onFocus={() => setFocused('area')}
            onBlur={() => {
              blur('area');
              setAreaTouched(true);
            }}
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.backgroundElement,
                borderColor: borderFor('area', showAreaError),
              },
            ]}
          />
          {showAreaError && (
            <ThemedText type="small" themeColor="danger">
              지역은 {AREA_MIN_LENGTH}글자 이상 써 주세요.
            </ThemedText>
          )}
        </Step>

        {/* ③ 취향: 밥·카페·놀거리 묶음마다 여러 개 고를 수 있고, 안 고르는 묶음이 있어도 돼요 */}
        <Step
          number={3}
          done={tastes.length > 0}
          title="뭐 할까요?"
          hint="필요한 것만, 여러 개 골라도 돼요."
          right={
            tastes.length > 0 ? (
              <ThemedText type="caption" themeColor="accentText">
                {tastes.length}개 골랐어요
              </ThemedText>
            ) : null
          }>
          {/* 바깥 map: 묶음(밥·카페·놀거리) 하나마다 제목 + 칩 줄을 그려요 */}
          {TASTE_GROUPS.map((group) => (
            <View key={group.title} style={styles.group}>
              <ThemedText type="smallBold">{group.title}</ThemedText>
              <View style={styles.chips}>
                {/* 안쪽 map: 묶음 안의 선택지 하나하나를 칩 하나씩으로 그려요.
                    key: React가 각 칩을 구별하려고 쓰는 이름표 */}
                {group.options.map((option) => (
                  <Chip
                    key={option.id}
                    label={option.label}
                    selected={tastes.includes(option.id)}
                    onPress={() => toggleTaste(option.id)}
                  />
                ))}
              </View>
            </View>
          ))}
        </Step>

        {/* 만남 제목 (선택): 꼭 필요한 건 아니라서 맨 아래에 둬요. 비워 두면 날짜·지역으로 자동 제목이 붙어요 */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <ThemedText type="heading" style={styles.flex}>
              만남 제목
            </ThemedText>
            <View style={[styles.optionalTag, { backgroundColor: theme.backgroundSelected }]}>
              <ThemedText type="caption" themeColor="textSecondary">
                선택
              </ThemedText>
            </View>
          </View>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={autoTitle(meetAt, area)} // 비워 두면 이 제목이 쓰여요
            placeholderTextColor={theme.textSecondary}
            maxLength={TITLE_MAX}
            returnKeyType="done"
            clearButtonMode="while-editing"
            accessibilityLabel="만남 제목 (선택)"
            onFocus={() => setFocused('title')}
            onBlur={() => blur('title')}
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.backgroundElement,
                borderColor: borderFor('title'),
              },
            ]}
          />
          <View style={styles.helperRow}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
              비워 두면 날짜와 지역으로 이름을 지어요.
            </ThemedText>
            {/* 몇 글자 썼는지 / 최대 몇 글자인지 */}
            <ThemedText type="caption" themeColor="textSecondary">
              {title.length}/{TITLE_MAX}
            </ThemedText>
          </View>
        </View>
      </ScrollView>

      {/* 아래에 늘 붙어 있는 줄: 남은 것 안내(또는 요약) + 만남 만들기 버튼 */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, Spacing.three),
          },
        ]}>
        <ThemedText
          type={canSubmit ? 'smallBold' : 'small'}
          themeColor={canSubmit ? 'accentText' : 'textSecondary'}
          numberOfLines={1}
          style={styles.status}>
          {status}
        </ThemedText>
        <Button
          label="만남 만들기"
          onPress={handleSubmit}
          disabled={!canSubmit}
          loading={isSaving}
          accessibilityHint="만들고 나면 친구를 초대할 수 있어요"
        />
      </View>
    </ThemedView>
  );
}

// ── 단계 묶음 ──
// [①] 제목            (오른쪽 작은 글자)
// 한 줄 설명 (있을 때만)
// 입력 부품들
function Step({
  number,
  done,
  title,
  hint,
  right,
  children,
}: {
  number: number;
  done: boolean; // 이 단계를 다 채웠는지
  title: string;
  hint?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <StepBadge number={number} done={done} />
        <ThemedText type="heading" style={styles.flex}>
          {title}
        </ThemedText>
        {right}
      </View>
      {hint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

// ── 단계 동그라미 ──
// 아직이면 숫자(①②③), 다 채우면 주인공 색 바탕에 ✓. 어디까지 했는지 한눈에 보여요.
function StepBadge({ number, done }: { number: number; done: boolean }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1)); // 동그라미 크기 (1 = 원래 크기)
  const isFirstRun = useRef(true); // 화면이 처음 열릴 때인지 (useEffect 안에서만 읽고 써요)

  // 사람이 입력·선택해서 "다 채움"이 되는 순간에만 ✓가 톡 튀어나와요. 처음 열릴 때는 가만히 있어요.
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    if (!done || reduced) return;
    scale.setValue(0.5);
    Animated.spring(scale, {
      toValue: 1,
      speed: 18,
      bounciness: 12,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [done, reduced, scale]);

  return (
    // 꾸밈용이라 화면 읽기 기능에서는 건너뛰어요 (제목과 입력값으로 충분히 알 수 있어요)
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.badge,
        done
          ? { backgroundColor: theme.accent, borderColor: theme.accent }
          : { backgroundColor: theme.background, borderColor: theme.border },
        { transform: [{ scale }] },
      ]}>
      <ThemedText type="smallBold" themeColor={done ? 'onAccent' : 'textSecondary'}>
        {done ? '✓' : number}
      </ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.four, // 단계(묶음) 사이 24
  },
  section: { gap: Spacing.two },
  // 동그라미 + 제목 + 오른쪽 글자를 한 줄로
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionalTag: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.sm,
  },
  input: {
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  group: { gap: Spacing.two, marginTop: Spacing.two },
  // flexWrap: 'wrap' → 칩이 한 줄에 다 안 들어가면 다음 줄로 넘어가요
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  helperRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  footer: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.two,
    borderTopWidth: 1,
  },
  status: { textAlign: 'center' },
});

// 닉네임이 없을 때 물어보고 저장해요. 규칙(한글·영문·숫자 2~10자)에 안 맞으면 다시 물어봐요.
// 취소하면 null을 돌려줘요.
async function askNewNickname(): Promise<string | null> {
  let title = '만날 때 부를 닉네임을 정해 주세요';
  for (;;) {
    const input = await askText(title, '');
    if (input === null) return null;
    const name = input.trim();
    const check = validateNickname(name);
    if (check.ok) {
      await saveNickname(name);
      return name;
    }
    title = check.message; // 예: "2자 이상 적어 주세요."
  }
}
