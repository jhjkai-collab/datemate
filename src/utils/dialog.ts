// 아이폰과 웹에서 똑같이 쓰는 알림창·확인창이에요. (이 파일은 아이폰용)
// 웹에서는 React Native의 Alert가 아무것도 안 띄워서, 같은 이름의 dialog.web.ts를 따로 만들었어요.
// 파일 이름 끝이 .web.ts 이면 웹에서는 그 파일이 대신 쓰여요. (Expo가 알아서 골라 줘요)
import { Alert } from 'react-native';

// 버튼 하나짜리 알림
export function showAlert(title: string, message?: string): void {
  Alert.alert(title, message);
}

// "예/아니요" 확인. 사용자가 확인을 누르면 true, 취소하면 false를 돌려줘요.
export function askConfirm(options: {
  title: string;
  message?: string;
  okText: string;
  destructive?: boolean; // true면 확인 버튼이 빨간색
}): Promise<boolean> {
  // Promise: "나중에 답을 줄게"라는 약속. 버튼을 누르는 순간 resolve(답)을 불러서 약속을 지켜요.
  return new Promise((resolve) => {
    Alert.alert(options.title, options.message, [
      { text: '아니요', style: 'cancel', onPress: () => resolve(false) },
      {
        text: options.okText,
        style: options.destructive ? 'destructive' : 'default',
        onPress: () => resolve(true),
      },
    ]);
  });
}

// 여러 선택지 중 하나 고르기 (예: 어느 지도로 열까요?)
export function chooseOne(title: string, choices: { text: string; onPress: () => void }[]): void {
  Alert.alert(title, undefined, [...choices, { text: '취소', style: 'cancel' }]);
}

// 글자 입력받기 (예: 만남 제목 바꾸기). 취소하면 null.
// Alert.prompt 는 아이폰에서만 돼요. (이 앱은 아이폰 우선이라 괜찮아요)
export function askText(title: string, initial: string): Promise<string | null> {
  return new Promise((resolve) => {
    Alert.prompt(
      title,
      undefined,
      [
        { text: '취소', style: 'cancel', onPress: () => resolve(null) },
        { text: '저장', onPress: (value?: string) => resolve(value ?? '') },
      ],
      'plain-text',
      initial,
    );
  });
}
