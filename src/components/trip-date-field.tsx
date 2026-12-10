// 📅 언제 만나요? — 당일치기 / 1박 이상을 고르고 날짜를 정하는 칸이에요.
// - 당일치기: 달력에서 날짜 하나를 눌러요.
// - 1박 이상: 항공권 예매처럼 달력에서 "가는 날" → "오는 날"을 차례로 눌러요.
// 만나는 시각은 둘 다 아래 ➖ ➕ 로 30분씩 바꿔요.
// 아이폰·안드로이드·컴퓨터 모두 똑같이 보이도록, 기기 기본 날짜 고르기 대신
// React Native 부품만으로 직접 그렸어요. (예전에는 아이폰은 아이폰 달력, 웹은 브라우저 입력칸이라 달랐어요)
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui-kit';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatWeekday } from '@/utils/format';
import { formatTripLength, MAX_NIGHTS, startOfDay } from '@/utils/trip-days';

type Props = {
  meetAt: Date; // 만나는 날짜·시간 (1박 이상이면 첫날 만나는 시각)
  endDate: Date | null; // 마지막 날 (당일치기면 null)
  onChange: (meetAt: Date, endDate: Date | null) => void;
};

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const STEP_MIN = 30; // 시각을 30분씩 바꿔요

export function TripDateField({ meetAt, endDate, onChange }: Props) {
  const theme = useTheme();
  const isTrip = endDate !== null; // 1박 이상인지

  // 달력에서 "가는 날만 고르고 오는 날은 아직"인 중간 상태 (이때는 endDate를 아직 안 정해요)
  const [picking, setPicking] = useState(false);

  // 당일치기 ↔ 1박 이상 바꾸기
  function setMode(trip: boolean) {
    if (trip === isTrip) return;
    if (trip) {
      // 1박 이상으로: 우선 "1박 2일"로 시작해요 (다음 날을 마지막 날로)
      const first = startOfDay(meetAt);
      onChange(meetAt, new Date(first.getFullYear(), first.getMonth(), first.getDate() + 1));
    } else {
      setPicking(false);
      onChange(meetAt, null);
    }
  }

  // 달력에서 날짜 하나를 눌렀을 때
  function handleDay(day: Date) {
    const withTime = new Date(day);
    withTime.setHours(meetAt.getHours(), meetAt.getMinutes(), 0, 0); // 시각은 그대로
    if (!isTrip) {
      // 당일치기: 그날로 바로 정해요. 오늘인데 시각이 이미 지났으면 다음 30분 칸으로 미뤄요.
      onChange(withTime < new Date() ? nextSlot() : withTime, null);
      return;
    }
    if (!picking) {
      // 첫 번째 누름 = 가는 날. 오는 날을 고를 때까지 기다려요.
      setPicking(true);
      onChange(withTime, addDays(day, 1)); // 오는 날을 안 고르고 끝내도 1박 2일로 맞춰져요
      return;
    }
    // 두 번째 누름 = 오는 날. 가는 날보다 앞이거나 같으면 그날을 새 가는 날로 쳐요.
    if (day <= startOfDay(meetAt)) {
      onChange(withTime, endDate);
      return;
    }
    setPicking(false);
    onChange(meetAt, day);
  }

  // 첫날 만나는 시각을 30분 당기거나 늦추기
  function shiftTime(minutes: number) {
    const next = new Date(meetAt.getTime() + minutes * 60_000);
    if (startOfDay(next).getTime() !== startOfDay(meetAt).getTime()) return; // 날짜는 안 바뀌게
    if (next < new Date()) return; // 지난 시각은 안 돼요
    onChange(next, endDate);
  }

  const hh = String(meetAt.getHours()).padStart(2, '0');
  const mm = String(meetAt.getMinutes()).padStart(2, '0');

  return (
    <View style={styles.wrap}>
      {/* 당일치기 / 1박 이상 (둘 중 하나만 고르는 버튼 묶음) */}
      <View
        accessibilityRole="radiogroup"
        style={[
          styles.segment,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        {[
          { trip: false, label: '당일치기' },
          { trip: true, label: '1박 이상' },
        ].map((option) => {
          const on = option.trip === isTrip;
          return (
            <PressableScale
              key={option.label}
              onPress={() => setMode(option.trip)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[styles.segmentItem, on && { backgroundColor: theme.accent }]}>
              <ThemedText
                type="smallBold"
                style={{ color: on ? theme.onAccent : theme.textSecondary }}>
                {option.label}
              </ThemedText>
            </PressableScale>
          );
        })}
      </View>

      {isTrip && (
        <>
          {/* 고른 기간 요약: "12/20 (토) → 12/22 (월) · 2박 3일" */}
          <View style={[styles.summary, { borderColor: theme.accent }]}>
            <RangeEnd label="가는 날" date={meetAt} active={!picking} />
            <ThemedText style={{ color: theme.textSecondary }}>→</ThemedText>
            <RangeEnd label="오는 날" date={picking ? null : endDate} active={picking} />
            <View style={[styles.lengthBadge, { backgroundColor: theme.accentSoft }]}>
              <ThemedText type="caption" style={{ color: theme.accentText }}>
                {picking ? '오는 날을 골라요' : formatTripLength(meetAt, endDate)}
              </ThemedText>
            </View>
          </View>
        </>
      )}

      {/* 달력 (당일치기는 하루만, 1박 이상은 가는 날~오는 날을 칠해요) */}
      <MonthCalendar
        start={startOfDay(meetAt)}
        end={!isTrip || picking || !endDate ? null : endDate}
        maxEnd={isTrip && picking ? addDays(startOfDay(meetAt), MAX_NIGHTS) : null}
        onPick={handleDay}
      />

      {/* 만나는 시각 (1박 이상이면 첫날) */}
      <View
        style={[
          styles.timeRow,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        <ThemedText type="smallBold">{isTrip ? '첫날 만나는 시간' : '만나는 시간'}</ThemedText>
        <View style={styles.timeControls}>
          <PressableScale
            onPress={() => shiftTime(-STEP_MIN)}
            accessibilityLabel="30분 일찍"
            style={[styles.timeButton, { backgroundColor: theme.accentSoft }]}>
            <ThemedText type="heading" style={{ color: theme.accentText }}>
              －
            </ThemedText>
          </PressableScale>
          <ThemedText type="heading" style={styles.time}>
            {hh}:{mm}
          </ThemedText>
          <PressableScale
            onPress={() => shiftTime(STEP_MIN)}
            accessibilityLabel="30분 늦게"
            style={[styles.timeButton, { backgroundColor: theme.accentSoft }]}>
            <ThemedText type="heading" style={{ color: theme.accentText }}>
              ＋
            </ThemedText>
          </PressableScale>
        </View>
      </View>
    </View>
  );
}

// 지금 이후 가장 가까운 30분 칸 (예: 14:10 → 14:30)
function nextSlot(): Date {
  const next = new Date();
  next.setSeconds(0, 0);
  next.setMinutes(Math.ceil((next.getMinutes() + 1) / STEP_MIN) * STEP_MIN);
  return next;
}

// 요약 줄의 "가는 날 / 오는 날" 한쪽
function RangeEnd({ label, date, active }: { label: string; date: Date | null; active: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.rangeEnd}>
      <ThemedText type="caption" style={{ color: active ? theme.accentText : theme.textSecondary }}>
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={!date && { color: theme.textSecondary }}>
        {date ? `${date.getMonth() + 1}/${date.getDate()} (${formatWeekday(date)})` : '고르는 중'}
      </ThemedText>
    </View>
  );
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

// 한 달 달력. 가는 날~오는 날 사이를 연하게 칠해요.
function MonthCalendar({
  start,
  end,
  maxEnd,
  onPick,
}: {
  start: Date; // 가는 날 (0시)
  end: Date | null; // 오는 날 (아직 안 골랐으면 null)
  maxEnd: Date | null; // 오는 날을 고르는 중일 때 고를 수 있는 마지막 날
  onPick: (day: Date) => void;
}) {
  const theme = useTheme();
  const today = startOfDay(new Date());
  // 보여 줄 달 (처음엔 가는 날이 있는 달)
  const [month, setMonth] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1));

  // 달력 칸: 첫 주 앞쪽 빈칸 + 그 달의 날짜들
  const firstWeekday = month.getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1),
    ),
  ];
  while (cells.length % 7 !== 0) cells.push(null); // 마지막 주를 7칸으로 채워요

  const canGoBack = month > new Date(today.getFullYear(), today.getMonth(), 1);

  return (
    <View
      style={[
        styles.calendar,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}>
      {/* 달 바꾸기 */}
      <View style={styles.monthRow}>
        <PressableScale
          onPress={() =>
            canGoBack && setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
          }
          disabled={!canGoBack}
          accessibilityLabel="이전 달"
          style={[styles.monthButton, !canGoBack && { opacity: 0.3 }]}>
          <ThemedText type="heading" style={{ color: theme.accentText }}>
            ‹
          </ThemedText>
        </PressableScale>
        <ThemedText type="heading">
          {month.getFullYear()}년 {month.getMonth() + 1}월
        </ThemedText>
        <PressableScale
          onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          accessibilityLabel="다음 달"
          style={styles.monthButton}>
          <ThemedText type="heading" style={{ color: theme.accentText }}>
            ›
          </ThemedText>
        </PressableScale>
      </View>

      {/* 요일 줄 */}
      <View style={styles.week}>
        {WEEK.map((w, i) => (
          <ThemedText
            key={w}
            type="caption"
            style={[styles.weekCell, { color: i === 0 ? theme.danger : theme.textSecondary }]}>
            {w}
          </ThemedText>
        ))}
      </View>

      {/* 날짜 칸 */}
      <View style={styles.grid}>
        {cells.map((day, i) => {
          if (!day) return <View key={`empty-${i}`} style={styles.cell} />;
          const time = day.getTime();
          const isStart = time === start.getTime();
          const isEnd = end !== null && time === end.getTime();
          const inRange = end !== null && time > start.getTime() && time < end.getTime();
          const disabled = day < today || (maxEnd !== null && day > maxEnd);
          const edge = isStart || isEnd;
          return (
            <View
              key={time}
              style={[
                styles.cell,
                // 기간 띠: 사이 날짜는 전부, 가는 날은 오른쪽 반, 오는 날은 왼쪽 반만 칠해요
                (inRange || (isStart && end) || isEnd) && {
                  backgroundColor: theme.accentSoft,
                },
                isStart && end && styles.bandStart,
                isEnd && styles.bandEnd,
              ]}>
              <PressableScale
                onPress={() => onPick(day)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={`${day.getMonth() + 1}월 ${day.getDate()}일`}
                accessibilityState={{ selected: edge, disabled }}
                style={[styles.dayButton, edge && { backgroundColor: theme.accent }]}>
                <ThemedText
                  type={edge ? 'smallBold' : 'small'}
                  style={{
                    color: edge
                      ? theme.onAccent
                      : disabled
                        ? theme.border
                        : day.getDay() === 0
                          ? theme.danger
                          : theme.text,
                  }}>
                  {day.getDate()}
                </ThemedText>
              </PressableScale>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const CELL = 44; // 손가락으로 누르기 좋은 크기

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  segment: {
    flexDirection: 'row',
    borderRadius: Radius.pill,
    borderWidth: 1,
    padding: 4,
  },
  segmentItem: {
    flex: 1,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  rangeEnd: { gap: 2 },
  lengthBadge: {
    marginLeft: 'auto',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
  },
  calendar: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.two },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.one,
  },
  monthButton: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekCell: { flex: 1, textAlign: 'center', paddingVertical: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    height: CELL,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  bandStart: { borderTopLeftRadius: CELL / 2, borderBottomLeftRadius: CELL / 2 },
  bandEnd: { borderTopRightRadius: CELL / 2, borderBottomRightRadius: CELL / 2 },
  dayButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
    height: 60,
  },
  timeControls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  timeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  time: { minWidth: 64, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
