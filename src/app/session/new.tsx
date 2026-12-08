// ⭐ 새 만남 만들기 화면 (3번 기능)
// 파일 위치가 src/app/session/new.tsx 라서 이 화면의 주소는 "/session/new"예요.
// 날짜·시간, 지역, 예산(1인 기준), 취향을 입력받아요.
// 입력한 내용을 Supabase에 저장하는 건 4번 기능에서 만들어요. 지금은 확인 창으로 보여 주기만 해요.
import { DatePicker, Host } from '@expo/ui/swift-ui';
import { datePickerStyle, environment } from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AREA_MIN_LENGTH, BUDGET_OPTIONS, TASTE_OPTIONS } from '@/constants/session-options';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { BudgetId, SessionDraft, TasteId } from '@/types/session';

// 처음에 보여 줄 날짜·시간: 오늘 저녁 7시. 이미 7시가 지났으면 내일 저녁 7시.
function defaultMeetAt(): Date {
  const date = new Date();
  if (date.getHours() >= 19) {
    date.setDate(date.getDate() + 1); // 하루 더하기
  }
  date.setHours(19, 0, 0, 0); // 19시 0분 0초로 맞추기
  return date;
}

// Date를 "12월 8일 (월) 19:00" 같은 글자로 바꿔요.
function formatMeetAt(date: Date): string {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  // padStart(2, '0'): 한 자리 숫자 앞에 0을 붙여요. (5 → "05")
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${days[date.getDay()]}) ${hh}:${mm}`;
}

export default function NewSessionScreen() {
  const theme = useTheme();

  // 화면이 기억하는 입력값들. <...> 안은 TypeScript에게 "이 칸에는 이런 값만 들어가"라고 알려 주는 부분이에요.
  const [meetAt, setMeetAt] = useState<Date>(defaultMeetAt);
  const [area, setArea] = useState('');
  const [budget, setBudget] = useState<BudgetId | null>(null); // 아직 안 골랐으면 null
  const [tastes, setTastes] = useState<TasteId[]>([]); // 처음엔 빈 목록

  // 취향 칩을 눌렀을 때: 이미 골랐으면 빼고, 안 골랐으면 넣어요. (켜고 끄기)
  function toggleTaste(id: TasteId) {
    setTastes((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id],
    );
  }

  // 모든 칸이 채워졌는지 확인해요. 하나라도 비면 "다음" 버튼이 눌리지 않아요.
  const trimmedArea = area.trim(); // 앞뒤 빈칸 없애기
  const isAreaOk = trimmedArea.length >= AREA_MIN_LENGTH;
  const canSubmit = isAreaOk && budget !== null && tastes.length > 0;

  function handleSubmit() {
    if (!canSubmit || budget === null) return;

    // 입력값을 설계도(SessionDraft) 모양으로 묶어요. 4번 기능에서 이걸 그대로 저장할 거예요.
    const draft: SessionDraft = { meetAt, area: trimmedArea, budget, tastes };

    // id → 사람이 읽는 글자로 바꿔서 보여 줘요. find: 목록에서 조건에 맞는 첫 번째 항목 찾기
    const budgetLabel = BUDGET_OPTIONS.find((o) => o.id === draft.budget)?.label;
    const tasteLabels = TASTE_OPTIONS.filter((o) => draft.tastes.includes(o.id))
      .map((o) => o.label)
      .join(', ');

    Alert.alert(
      '이렇게 만들까요?',
      `📅 ${formatMeetAt(draft.meetAt)}\n📍 ${draft.area}\n💰 1인 ${budgetLabel}\n😋 ${tasteLabels}\n\n(저장은 다음 단계에서 연결해요)`,
    );
  }

  return (
    <ThemedView style={styles.container}>
      {/* ScrollView: 내용이 화면보다 길면 위아래로 밀어서 볼 수 있게 해요.
          keyboardShouldPersistTaps: 키보드가 떠 있어도 버튼을 한 번에 누를 수 있게 해요. */}
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic">
        {/* 1. 날짜·시간 */}
        <View style={styles.section}>
          <ThemedText type="smallBold">언제 만나요?</ThemedText>
          {/* Host: 아이폰 기본 부품(SwiftUI)을 React Native 화면 안에 넣어 주는 상자.
              matchContents: 상자 높이를 안의 내용에 딱 맞춰요. */}
          <Host matchContents={{ vertical: true }} style={styles.pickerHost}>
            <DatePicker
              title="날짜·시간"
              selection={meetAt}
              displayedComponents={['date', 'hourAndMinute']}
              range={{ start: new Date() }} // 지금보다 이전 날짜는 못 고르게 막아요
              onDateChange={setMeetAt}
              modifiers={[
                datePickerStyle('compact'), // 작게 접혀 있다가 누르면 달력이 펼쳐지는 모양
                environment('locale', 'ko_KR'), // 날짜를 한국어로 표시
              ]}
            />
          </Host>
        </View>

        {/* 2. 지역 */}
        <View style={styles.section}>
          <ThemedText type="smallBold">어디서 만나요?</ThemedText>
          <TextInput
            value={area}
            onChangeText={setArea}
            placeholder="예: 강남역, 성수동, 홍대"
            placeholderTextColor={theme.textSecondary}
            maxLength={20}
            autoCorrect={false}
            returnKeyType="done"
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
          />
        </View>

        {/* 3. 예산: 하나만 고를 수 있어요 */}
        <View style={styles.section}>
          <ThemedText type="smallBold">1인 예산은요?</ThemedText>
          <View style={styles.chips}>
            {/* map: 목록의 항목 하나하나를 칩 하나씩으로 바꿔서 그려요.
                key: React가 각 칩을 구별하려고 쓰는 이름표 */}
            {BUDGET_OPTIONS.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                selected={budget === option.id}
                onPress={() => setBudget(option.id)}
              />
            ))}
          </View>
        </View>

        {/* 4. 취향: 여러 개 고를 수 있어요 */}
        <View style={styles.section}>
          <ThemedText type="smallBold">뭐 먹고 싶어요? (여러 개 가능)</ThemedText>
          <View style={styles.chips}>
            {TASTE_OPTIONS.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                selected={tastes.includes(option.id)}
                onPress={() => toggleTaste(option.id)}
              />
            ))}
          </View>
        </View>

        {/* 다음 버튼 */}
        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.button,
            !canSubmit && styles.buttonDisabled,
            pressed && styles.buttonPressed,
          ]}>
          <ThemedText style={styles.buttonText}>다음</ThemedText>
        </Pressable>
        {!canSubmit && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
            지역, 예산, 취향을 모두 골라 주세요.
          </ThemedText>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four },
  section: { gap: Spacing.two },
  pickerHost: { width: '100%' },
  input: {
    height: 52,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    fontSize: 17,
  },
  // flexWrap: 'wrap' → 칩이 한 줄에 다 안 들어가면 다음 줄로 넘어가요
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  button: {
    height: 52,
    borderRadius: 12,
    backgroundColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonPressed: { opacity: 0.7 },
  buttonText: { color: '#ffffff', fontWeight: 700 },
  hint: { textAlign: 'center' },
});
