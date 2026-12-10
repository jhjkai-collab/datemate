// 웹용 알림창·확인창의 "대기 줄"이에요.
// showAlert / askConfirm 같은 함수가 부탁(request)을 줄에 넣으면,
// 화면 맨 위에 있는 DialogHost(components/dialog-host.web.tsx)가 맨 앞 부탁부터 창으로 보여 줘요.
// (아이폰은 운영체제 기본 알림창을 그대로 써서 이 파일을 쓰지 않아요)

export type DialogRequest =
  | { kind: 'alert'; title: string; message?: string; resolve: () => void }
  | {
      kind: 'confirm';
      title: string;
      message?: string;
      okText: string;
      destructive?: boolean;
      resolve: (ok: boolean) => void;
    }
  | {
      kind: 'choose';
      title: string;
      choices: { text: string; onPress: () => void }[];
      resolve: () => void;
    }
  | { kind: 'text'; title: string; initial: string; resolve: (value: string | null) => void };

// 줄에 서 있는 창 하나. id는 창마다 다른 번호예요 (같은 제목이 연달아 와도 새 창으로 그리려고요)
export type DialogEntry = { id: number; request: DialogRequest };

let queue: DialogEntry[] = []; // 기다리는 창들 (맨 앞이 지금 보이는 창)
let nextId = 1;
const listeners = new Set<() => void>(); // 줄이 바뀌면 알려 줄 화면들

function emit() {
  listeners.forEach((listener) => listener());
}

// 줄 맨 뒤에 새 창을 넣어요
export function pushDialog(request: DialogRequest) {
  queue = [...queue, { id: nextId++, request }];
  emit();
}

// 지금 보이는 창을 닫고 다음 창으로 넘어가요
export function popDialog() {
  queue = queue.slice(1);
  emit();
}

// useSyncExternalStore(리액트가 바깥 저장소를 지켜보는 방법)에 넘겨줄 두 함수
export function subscribeDialogs(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function currentDialog(): DialogEntry | null {
  return queue[0] ?? null;
}
