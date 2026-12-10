// 🪟 웹용 알림창·확인창을 그리는 곳이에요. (_layout.tsx에서 앱 맨 위에 한 번만 놓아요)
// dialog-store의 줄 맨 앞에 있는 부탁을 앱 디자인에 맞는 창으로 보여 줘요.
// - alert: 안내 + [알겠어요]
// - confirm: 질문 + [취소] [확인 버튼]
// - choose: 선택지 버튼 여러 개 + [취소]
// - text: 입력칸 + [취소] [저장]
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, softShadow } from '@/components/ui-kit';
import { Motion, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  currentDialog,
  popDialog,
  subscribeDialogs,
  type DialogRequest,
} from '@/utils/dialog-store';

export function DialogHost() {
  // 줄 맨 앞의 부탁. 없으면 null (창이 닫혀 있어요)
  const entry = useSyncExternalStore(subscribeDialogs, currentDialog, currentDialog);
  if (!entry) return null;
  // key: 창이 바뀔 때마다 새로 만들어서 입력칸·애니메이션이 처음부터 시작해요
  return <DialogCard key={entry.id} request={entry.request} />;
}

function DialogCard({ request }: { request: DialogRequest }) {
  const theme = useTheme();
  const [text, setText] = useState(request.kind === 'text' ? request.initial : '');

  // 열릴 때: 살짝 작은 크기에서 커지며 나타나요 (240ms)
  const [appear] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(appear, {
      toValue: 1,
      duration: Motion.base,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // 웹 전용 창이라 네이티브 드라이버를 안 써요
    }).start();
  }, [appear]);
  const scale = appear.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  // 창을 닫고 답을 돌려줘요. (닫기 → 다음 창이 있으면 그 창이 떠요)
  function close(answer: 'ok' | 'cancel', value?: string) {
    popDialog();
    if (request.kind === 'alert') request.resolve();
    if (request.kind === 'confirm') request.resolve(answer === 'ok');
    if (request.kind === 'choose') request.resolve();
    if (request.kind === 'text') request.resolve(answer === 'ok' ? (value ?? '') : null);
  }

  // 바깥(어두운 막)을 누르거나 Esc를 누르면 "취소"로 닫아요
  const cancel = () => close('cancel');

  return (
    <Modal visible transparent animationType="none" onRequestClose={cancel}>
      <Animated.View style={[styles.backdrop, { backgroundColor: theme.scrim, opacity: appear }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={cancel} accessibilityLabel="닫기" />
        <Animated.View
          accessibilityRole="alert"
          style={[
            styles.card,
            { backgroundColor: theme.background, transform: [{ scale }] },
            softShadow(theme.shadow, 2),
          ]}>
          <ThemedText type="heading">{request.title}</ThemedText>
          {(request.kind === 'alert' || request.kind === 'confirm') && request.message ? (
            <ThemedText type="small" themeColor="textSecondary">
              {request.message}
            </ThemedText>
          ) : null}

          {/* 글자 입력칸: 엔터를 누르면 바로 저장돼요 */}
          {request.kind === 'text' && (
            <TextInput
              value={text}
              onChangeText={setText}
              autoFocus
              selectTextOnFocus
              onSubmitEditing={() => close('ok', text)}
              placeholderTextColor={theme.textSecondary}
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.backgroundElement,
                  borderColor: theme.accent,
                },
              ]}
            />
          )}

          {/* 선택지: 번호를 입력하는 대신 버튼을 바로 눌러요 */}
          {request.kind === 'choose' && (
            <View style={styles.choices}>
              {request.choices.map((choice) => (
                <Button
                  key={choice.text}
                  label={choice.text}
                  variant="soft"
                  size="md"
                  onPress={() => {
                    close('ok');
                    choice.onPress();
                  }}
                />
              ))}
            </View>
          )}

          {/* 아래 버튼 줄 */}
          <View style={styles.actions}>
            {request.kind === 'alert' ? (
              <Button label="알겠어요" size="md" style={styles.flex} onPress={() => close('ok')} />
            ) : (
              <>
                <Button
                  label="취소"
                  variant="ghost"
                  size="md"
                  style={styles.flex}
                  onPress={cancel}
                />
                {request.kind === 'confirm' && (
                  <Button
                    label={request.okText}
                    variant={request.destructive ? 'danger' : 'primary'}
                    size="md"
                    style={styles.flex}
                    onPress={() => close('ok')}
                  />
                )}
                {request.kind === 'text' && (
                  <Button
                    label="저장"
                    size="md"
                    style={styles.flex}
                    onPress={() => close('ok', text)}
                  />
                )}
              </>
            )}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: Radius.xl,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  input: {
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  choices: { gap: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two },
});
