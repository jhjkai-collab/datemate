// 기기(아이폰)에 닉네임을 저장하고 불러오는 함수들이에요.
// AsyncStorage는 "이름표(key) → 값(value)" 형태로 글자를 폰 안에 저장해 주는 도구예요.
// 앱을 껐다 켜도 지워지지 않아요. (앱을 삭제하면 같이 지워져요.)
import AsyncStorage from '@react-native-async-storage/async-storage';

// 저장할 때 붙이는 이름표. 오타가 나지 않게 상수로 한 번만 정해 둬요.
const NICKNAME_KEY = 'datemate:nickname';

// 저장된 닉네임을 꺼내요. 저장된 게 없으면 null(값 없음)을 돌려줘요.
// async/await: 저장소 읽기는 시간이 조금 걸려서, "끝날 때까지 기다렸다가" 결과를 받는 문법이에요.
export async function loadNickname(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(NICKNAME_KEY);
  } catch (error) {
    // 읽다가 문제가 생겨도 앱이 멈추지 않게, 기록만 남기고 "없음"으로 처리해요.
    console.warn('닉네임을 불러오지 못했어요:', error);
    return null;
  }
}

// 닉네임을 폰에 저장해요.
export async function saveNickname(nickname: string): Promise<void> {
  await AsyncStorage.setItem(NICKNAME_KEY, nickname);
}

// 저장된 닉네임을 지워요. (나중에 "닉네임 바꾸기"나 테스트할 때 사용)
export async function clearNickname(): Promise<void> {
  await AsyncStorage.removeItem(NICKNAME_KEY);
}

// ── 만남별 "나의 참여자 id" (6번 기능) ──
// 만남마다 이름표가 달라요. 예: "datemate:participant:3f9c1e2a-..."
// 백틱(`)으로 감싼 글자 안의 ${...}에는 변수 값이 들어가요.
function participantKey(sessionId: string): string {
  return `datemate:participant:${sessionId}`;
}

// 이 만남에서 내 참여자 id를 기억해요.
export async function saveParticipantId(sessionId: string, participantId: string): Promise<void> {
  await AsyncStorage.setItem(participantKey(sessionId), participantId);
}

// 이 만남에서 내 참여자 id를 꺼내요. 참여한 적이 없으면 null.
export async function loadParticipantId(sessionId: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(participantKey(sessionId));
  } catch (error) {
    console.warn('참여자 id를 불러오지 못했어요:', error);
    return null;
  }
}

// 내가 참여한 모든 만남의 id 목록 (10번 기록 탭)
// 폰에 저장된 이름표 중 "datemate:participant:"로 시작하는 것을 모두 찾아서, 뒷부분(만남 id)만 꺼내요.
const PARTICIPANT_PREFIX = 'datemate:participant:';
export async function listJoinedSessionIds(): Promise<string[]> {
  try {
    const keys = await AsyncStorage.getAllKeys(); // 저장된 모든 이름표
    const hidden = await loadHidden(); // 기록에서 지운 만남은 빼요
    return keys
      .filter((key) => key.startsWith(PARTICIPANT_PREFIX))
      .map((key) => key.slice(PARTICIPANT_PREFIX.length)) // slice: 앞부분을 잘라 내요
      .filter((id) => !hidden.includes(id));
  } catch (error) {
    console.warn('참여한 만남 목록을 불러오지 못했어요:', error);
    return [];
  }
}

// 이 폰에 적어 둔 참여 기록을 모두 지워요. (다른 계정으로 로그인하거나 로그아웃할 때)
// 데이터베이스의 진짜 기록은 그대로예요.
export async function forgetAllParticipantIds(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((key) => key.startsWith(PARTICIPANT_PREFIX)));
}

// ── 기록에서 지우기 ──
// 만남 자체(친구 화면)는 그대로 두고, "내 기록 목록에서만" 안 보이게 해요.
// 참여 정보는 남겨 두니까, 링크로 다시 들어가면 바로 열려요.
const HIDDEN_KEY = 'datemate:hiddenSessions';

export async function loadHidden(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(HIDDEN_KEY);
  return raw ? (JSON.parse(raw) as string[]) : []; // JSON: 목록을 글자로 바꿔 저장하는 방법
}

// 이 기기의 "지운 만남" 목록에 넣어요. (계정에도 남기려면 participants.ts 의 hideSession을 쓰세요)
export async function hideSessionLocally(sessionId: string): Promise<void> {
  const hidden = await loadHidden();
  if (!hidden.includes(sessionId)) hidden.push(sessionId);
  await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden));
}

// ── 가입 안내 배너 (10번 기능) ──
// "지난 만남을 다시 열어 본 횟수"와 "배너를 닫았는지"를 기억해요.
// 지난 만남을 다시 본 사람에게만 배너를 보여 주기 위해서예요.
const REVISIT_KEY = 'datemate:historyRevisits';
const BANNER_DISMISSED_KEY = 'datemate:signupBannerDismissed';

export async function addHistoryRevisit(): Promise<void> {
  const count = Number((await AsyncStorage.getItem(REVISIT_KEY)) ?? '0'); // 글자 → 숫자
  await AsyncStorage.setItem(REVISIT_KEY, String(count + 1)); // 숫자 → 글자로 저장
}

export async function shouldShowSignupBanner(): Promise<boolean> {
  try {
    const [count, dismissed] = await Promise.all([
      AsyncStorage.getItem(REVISIT_KEY),
      AsyncStorage.getItem(BANNER_DISMISSED_KEY),
    ]);
    return Number(count ?? '0') >= 1 && dismissed !== 'true';
  } catch {
    return false; // 문제가 생기면 그냥 안 보여 줘요 (강요하지 않기)
  }
}

export async function dismissSignupBanner(): Promise<void> {
  await AsyncStorage.setItem(BANNER_DISMISSED_KEY, 'true');
}

// 만남에서 나갔을 때: 이 폰에 적어 둔 "이 만남의 내 참여자 id"를 지워요. (마이 탭 목록에서도 빠져요)
export async function forgetParticipantId(sessionId: string): Promise<void> {
  await AsyncStorage.removeItem(participantKey(sessionId));
}
