// 📅 언제 만나요? — 당일치기 / 1박 이상을 고르고 날짜를 정하는 칸이에요.
// - 당일치기: 달력에서 날짜 하나를 눌러요.
// - 1박 이상: 항공권 예매처럼 달력에서 "가는 날" → "오는 날"을 차례로 눌러요.
// 만나는 시각은 아래 가로로 넘기는 시간 칩(11:00~23:00, 30분 간격)에서 한 번 눌러 골라요.
// (예전 ➖➕ 버튼은 22:00 → 12:00처럼 멀리 옮기려면 수십 번 눌러야 해서 바꿨어요)
// 아이폰·안드로이드·컴퓨터 모두 똑같이 보이도록, 기기 기본 날짜 고르기 대신
// React Native 부품만으로 직접 그렸어요. (예전에는 아이폰은 아이폰 달력, 웹은 브라우저 입력칸이라 달랐어요)
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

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
const STEP_MIN = 30; // 시간 칩 간격 (30분)
const FIRST_HOUR = 11; // 시간 칩 시작 (11:00)
const LAST_HOUR = 23; // 시간 칩 끝 (23:00)

// 시간 칩 목록: 하루 중 몇 분째인지 (11:00 = 660, 11:30 = 690, … 23:00 = 1380)
const CHIP_MINUTES = Array.from(
  { length: ((LAST_HOUR - FIRST_HOUR) * 60) / STEP_MIN + 1 },
  (_, i) => FIRST_HOUR * 60 + i * STEP_MIN,
);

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
      // 당일치기: 그날로 바로 정해요. 오늘인데 시각이 이미 지났으면 아직 안 지난 첫 시간 칩으로 미뤄요.
      onChange(withTime < new Date() ? (firstFutureChip(day) ?? withTime) : withTime, null);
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

  // 시간 칩을 눌렀을 때: 날짜는 그대로, 시각만 바꿔요
  function pickTime(minuteOfDay: number) {
    onChange(atMinute(meetAt, minuteOfDay), endDate);
  }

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

      {/* 만나는 시각 (1박 이상이면 첫날): 가로로 넘기는 시간 칩 */}
      <View style={styles.timeBlock}>
        <ThemedText type="smallBold">{isTrip ? '첫날 만나는 시간' : '만나는 시간'}</ThemedText>
        <TimeChips meetAt={meetAt} onPick={pickTime} />
      </View>
    </View>
  );
}

// 그날의 "하루 중 몇 분째" 시각으로 바꾼 Date (예: 1140 → 19:00)
function atMinute(day: Date, minuteOfDay: number): Date {
  const next = new Date(day);
  next.setHours(Math.floor(minuteOfDay / 60), minuteOfDay % 60, 0, 0);
  return next;
}

// 그날 아직 안 지난 첫 시간 칩 (오늘이고 23:00도 지났으면 null)
function firstFutureChip(day: Date): Date | null {
  const now = new Date();
  for (const minute of CHIP_MINUTES) {
    const time = atMinute(day, minute);
    if (time > now) return time;
  }
  return null;
}

const CHIP_WIDTH = 72; // 칩 하나 너비
const CHIP_GAP = Spacing.two; // 칩 사이 틈

// ⏰ 가로로 넘기는 시간 칩. 고른 시간이 처음에 가운데 오도록 스크롤해 둬요.
// - 오늘이면 이미 지난 시간은 흐리게, 누를 수 없게 해요.
// - 고른 시간이 칩 범위 밖(예: 예전에 10:00으로 만든 만남)이면 그 시간도 칩으로 끼워 보여 줘요.
function TimeChips({ meetAt, onPick }: { meetAt: Date; onPick: (minuteOfDay: number) => void }) {
  const theme = useTheme();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const viewWidth = useRef(0); // 칩 줄이 화면에서 차지하는 너비
  const contentWidth = useRef(0); // 칩 전체를 늘어놓은 너비
  const centered = useRef(false); // 처음 한 번만 가운데로 옮겨요 (그다음엔 손가락이 둔 곳 그대로)

  function centerOnce() {
    if (centered.current || !viewWidth.current || !contentWidth.current) return;
    centered.current = true;
    const x = centerOffset(viewWidth.current);
    const go = () => scrollRef.current?.scrollTo({ x, animated: false });
    go();
    // 웹에서는 화면이 막 나타나는 중이라 첫 번째 옮기기가 무시될 때가 있어서, 그림이 다 그려진 뒤 한 번 더 옮겨요
    requestAnimationFrame(go);
    setTimeout(go, 150);
  }

  const selected = meetAt.getHours() * 60 + meetAt.getMinutes();
  const minutes = CHIP_MINUTES.includes(selected)
    ? CHIP_MINUTES
    : [...CHIP_MINUTES, selected].sort((x, y) => x - y);
  const now = new Date();

  // 고른 칩이 가운데 오는 스크롤 위치
  function centerOffset(width: number): number {
    const index = minutes.indexOf(selected);
    const chipCenter = index * (CHIP_WIDTH + CHIP_GAP) + CHIP_WIDTH / 2;
    return Math.max(0, chipCenter - width / 2);
  }

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
      // 칩 줄의 너비(onLayout)와 칩들이 다 그려진 뒤(onContentSizeChange)를 둘 다 알아야
      // 가운데로 옮길 수 있어요. 웹에서는 칩이 그려지기 전에 옮기면 무시돼서, 둘 다 준비됐을 때 옮겨요.
      onLayout={(event) => {
        viewWidth.current = event.nativeEvent.layout.width;
        centerOnce();
      }}
      onContentSizeChange={(width) => {
        contentWidth.current = width;
        centerOnce();
      }}
      accessibilityLabel="만나는 시간 고르기">
      {minutes.map((minute) => {
        const on = minute === selected;
        const past = atMinute(meetAt, minute) < now; // 오늘의 이미 지난 시각
        const label = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
        return (
          <PressableScale
            key={minute}
            onPress={() => onPick(minute)}
            disabled={past && !on}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled: past && !on }}
            accessibilityLabel={`${label}${on ? ', 고름' : ''}`}
            style={[
              styles.chip,
              {
                backgroundColor: on ? theme.accent : theme.backgroundElement,
                borderColor: on ? theme.accent : theme.border,
              },
              past && !on && styles.chipPast,
            ]}>
            <ThemedText
              type="smallBold"
              style={[styles.chipText, { color: on ? theme.onAccent : theme.text }]}>
              {label}
            </ThemedText>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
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
  timeBlock: { gap: Spacing.two },
  // 화면 양 끝까지 넘겨 볼 수 있게, 바깥 여백만큼 칩 줄 안쪽에도 여백을 둬요
  chipRow: { gap: CHIP_GAP, paddingVertical: Spacing.one },
  chip: {
    width: CHIP_WIDTH,
    height: 44, // 손가락으로 누르기 좋은 최소 크기
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipPast: { opacity: 0.35 },
  chipText: { fontVariant: ['tabular-nums'] },
});
