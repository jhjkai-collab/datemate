// 웹용 알림창·확인창이에요. 브라우저에 기본으로 있는 alert / confirm / prompt 를 써요.
// (모양은 단순하지만 어디서나 동작해요. 예쁜 모양은 디자인 단계에서 바꿀 수 있어요)

export function showAlert(title: string, message?: string): void {
  window.alert(message ? `${title}\n\n${message}` : title);
}

export function askConfirm(options: {
  title: string;
  message?: string;
  okText: string;
  destructive?: boolean;
}): Promise<boolean> {
  const text = options.message ? `${options.title}\n\n${options.message}` : options.title;
  return Promise.resolve(window.confirm(text)); // 확인 = true, 취소 = false
}

// 웹에서는 번호를 입력받아요. 예: "1. 카카오맵 / 2. 네이버지도 / 3. 구글지도"
export function chooseOne(title: string, choices: { text: string; onPress: () => void }[]): void {
  const list = choices.map((c, i) => `${i + 1}. ${c.text}`).join('\n');
  const answer = window.prompt(`${title}\n\n${list}\n\n번호를 입력하세요`, '1');
  const index = Number(answer) - 1;
  choices[index]?.onPress(); // ?. : 잘못된 번호면 아무것도 안 해요
}

// 글자 입력받기. 브라우저 기본 입력창(prompt). 취소하면 null.
export function askText(title: string, initial: string): Promise<string | null> {
  return Promise.resolve(window.prompt(title, initial));
}
