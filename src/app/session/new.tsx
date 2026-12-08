// ⭐ 새 만남 만들기 화면 (3·4번 기능)
// 파일 위치가 src/app/session/new.tsx 라서 이 화면의 주소는 "/session/new"예요.
// 날짜·시간, 지역, 예산(1인 기준), 취향을 입력받고, "다음"을 누르면 Supabase에 저장해요.
import { DatePicker, Host, Slider } from '@expo/ui/swift-ui';
import { datePickerStyle, environment } from '@expo/ui/swift-ui/modifiers';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Chip } from '@/components/chip';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  AREA_MIN_LENGTH,
  BUDGET_DEFAULT,
  BUDGET_MAX,
  BUDGET_MIN,
  BUDGET_STEP,
  TASTE_GROUPS,
} from '@/constants/session-options';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { SessionDraft, TasteId } from '@/types/session';
import { formatBudget } from '@/utils/format';
import { createSession } from '@/utils/sessions';
import { loadNickname } from '@/utils/storage';

// 처음에 보여 줄 날짜·시간: 오늘 저녁 7시. 이미 7시가 지났으면 내일 저녁 7시.
function defaultMeetAt(): Date {
  const date = new Date();
  if (date.getHours() >= 19) {
    date.setDate(date.getDate() + 1); // 하루 더하기
  }
  date.setHours(19, 0, 0, 0); // 19시 0분 0초로 맞추기
  return date;
}

export default function NewSessionScreen() {
  const theme = useTheme();

  // 화면이 기억하는 입력값들. <...> 안은 TypeScript에게 "이 칸에는 이런 값만 들어가"라고 알려 주는 부분이에요.
  const [meetAt, setMeetAt] = useState<Date>(defaultMeetAt);
  const [area, setArea] = useState('');
  const [budget, setBudget] = useState<number>(BUDGET_DEFAULT); // 1인 예산 (원)
  const [tastes, setTastes] = useState<TasteId[]>([]); // 처음엔 빈 목록
  const [isSaving, setIsSaving] = useState(false); // 저장하는 중인지

  // 취향 칩을 눌렀을 때: 이미 골랐으면 빼고, 안 골랐으면 넣어요. (켜고 끄기)
  function toggleTaste(id: TasteId) {
    setTastes((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id],
    );
  }

  // 모든 칸이 채워졌는지 확인해요. 하나라도 비면 "다음" 버튼이 눌리지 않아요.
  const trimmedArea = area.trim(); // 앞뒤 빈칸 없애기
  const isAreaOk = trimmedArea.length >= AREA_MIN_LENGTH;
  // 예산은 막대가 항상 어딘가를 가리키고 있어서 따로 검사하지 않아요.
  const canSubmit = isAreaOk && tastes.length > 0;

  // 슬라이더를 끌 때마다 불려요. Math.round로 5천원 단위에 딱 맞춰요. (가끔 34999.99처럼 올 수 있어서)
  function handleBudgetChange(value: number) {
    setBudget(Math.round(value / BUDGET_STEP) * BUDGET_STEP);
  }

  // "다음"을 누르면: Supabase에 저장 → 성공하면 저장된 만남 화면으로 이동
  async function handleSubmit() {
    if (!canSubmit || isSaving) return; // 저장 중에 또 누르면 두 번 저장되니까 막아요

    // .env에 Supabase 주소·키를 아직 안 넣었으면 안내만 해요.
    if (!isSupabaseConfigured) {
      Alert.alert('Supabase 연결 전이에요', '.env 파일에 Supabase 주소와 키를 넣어 주세요.');
      return;
    }

    // 입력값을 설계도(SessionDraft) 모양으로 묶어요.
    const draft: SessionDraft = { meetAt, area: trimmedArea, budgetPerPerson: budget, tastes };

    setIsSaving(true);
    try {
      const nickname = (await loadNickname()) ?? '';
      const saved = await createSession(draft, nickname);
      // 저장된 만남 화면으로 "바꿔치기". 그 화면에서 뒤로 가면 입력 화면이 아니라 홈으로 가요.
      router.replace(`/session/${saved.id}`);
    } catch (error) {
      // 인터넷이 끊겼거나, 권한이 없거나 등등. 개발자용 기록을 남기고 사용자에게 알려 줘요.
      console.warn('만남 저장 실패:', error);
      // __DEV__: 개발 중(Expo Go)일 때만 true. 개발 중에는 진짜 오류 내용을 같이 보여 줘서 원인을 찾기 쉽게 해요.
      const detail = __DEV__ && error instanceof Object && 'message' in error ? `\n\n(${String(error.message)})` : '';
      Alert.alert('저장하지 못했어요', `잠시 후 다시 눌러 주세요.${detail}`);
      setIsSaving(false);
    }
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

        {/* 3. 예산: 드래그 막대(슬라이더)로 0원 ~ 10만원 */}
        <View style={styles.section}>
          <View style={styles.row}>
            <ThemedText type="smallBold">1인 예산은요?</ThemedText>
            {/* 지금 고른 금액을 크게 보여 줘요 */}
            <ThemedText type="smallBold" style={styles.budgetValue}>
              {formatBudget(budget)}
            </ThemedText>
          </View>
          <Host matchContents={{ vertical: true }} style={styles.pickerHost}>
            <Slider
              value={budget}
              min={BUDGET_MIN}
              max={BUDGET_MAX}
              step={BUDGET_STEP}
              onValueChange={handleBudgetChange}
            />
          </Host>
          {/* 막대 양 끝 안내 글자 */}
          <View style={styles.row}>
            <ThemedText type="small" themeColor="textSecondary">0원</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">10만원+</ThemedText>
          </View>
        </View>

        {/* 4. 취향: 밥·카페·놀거리 묶음마다 여러 개 고를 수 있고, 안 고르는 묶음이 있어도 돼요 */}
        <View style={styles.section}>
          <ThemedText type="smallBold">뭐 할까요? (여러 개 가능)</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            필요 없는 건 비워 두세요. 밥만 먹거나 놀기만 해도 괜찮아요.
          </ThemedText>
          {/* 바깥 map: 묶음(밥·카페·놀거리) 하나마다 제목 + 칩 줄을 그려요 */}
          {TASTE_GROUPS.map((group) => (
            <View key={group.title} style={styles.group}>
              <ThemedText type="small">{group.title}</ThemedText>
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
        </View>

        {/* 다음 버튼 */}
        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit || isSaving}
          style={({ pressed }) => [
            styles.button,
            (!canSubmit || isSaving) && styles.buttonDisabled,
            pressed && styles.buttonPressed,
          ]}>
          <ThemedText style={styles.buttonText}>{isSaving ? '저장 중…' : '만남 만들기'}</ThemedText>
        </Pressable>
        {!canSubmit && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
            지역을 쓰고, 하고 싶은 걸 하나 이상 골라 주세요.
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
  group: { gap: Spacing.one, marginTop: Spacing.one },
  pickerHost: { width: '100%' },
  // 왼쪽 글자와 오른쪽 글자를 양 끝으로 벌려 놓는 줄
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  budgetValue: { color: '#208AEF', fontSize: 16 },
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
