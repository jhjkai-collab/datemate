// 웹용 알림창·확인창이에요.
// 예전에는 브라우저 기본 창(alert / confirm / prompt)을 썼는데, 모양이 앱과 어울리지 않고
// "번호를 입력하세요"처럼 불편했어요. 이제 앱 디자인에 맞춘 창(components/dialog-host.web.tsx)으로 보여 줘요.
// 함수 이름과 쓰는 방법은 아이폰용(dialog.ts)과 똑같아요.
import { pushDialog } from '@/utils/dialog-store';

export function showAlert(title: string, message?: string): void {
  pushDialog({ kind: 'alert', title, message, resolve: () => {} });
}

export function askConfirm(options: {
  title: string;
  message?: string;
  okText: string;
  destructive?: boolean;
}): Promise<boolean> {
  // Promise: "나중에 답을 줄게"라는 약속. 창에서 버튼을 누르면 resolve(답)으로 약속을 지켜요.
  return new Promise((resolve) => pushDialog({ kind: 'confirm', ...options, resolve }));
}

// 여러 선택지 중 하나 고르기 (예: 어느 지도로 열까요?). 이제 번호 대신 버튼을 눌러요.
export function chooseOne(title: string, choices: { text: string; onPress: () => void }[]): void {
  pushDialog({ kind: 'choose', title, choices, resolve: () => {} });
}

// 글자 입력받기. 취소하면 null.
export function askText(title: string, initial: string): Promise<string | null> {
  return new Promise((resolve) => pushDialog({ kind: 'text', title, initial, resolve }));
}
