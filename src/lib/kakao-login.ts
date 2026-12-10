// 카카오 로그인 (가입) 기능이에요. 가입은 선택이에요!
//
// 어떻게 동작하냐면:
// - 처음엔 누구나 "보이지 않는 이름표(익명 로그인)"로 앱을 써요. (lib/auth.ts)
// - "카카오로 가입하기"(마이 탭 안내) = 지금 이름표에 카카오 계정을 "붙이는" 것 (connectKakao)
//   → 이름표가 그대로라서 지금까지의 기록이 그대로 이어져요.
// - 폰을 바꿨을 때 "카카오로 로그인" = 카카오가 붙은 예전 이름표로 "갈아타는" 것 (loginWithKakao)
//   → 데이터베이스에서 내 만남을 다시 찾아와요. (utils/participants.ts 의 syncMyParticipations)
//
// 로그인 순서 (OAuth라고 불러요):
// 앱 → 카카오 로그인 화면 → Supabase → 다시 앱으로 돌아오며 "code(일회용 확인 번호)"를 받아요
// → 그 code를 Supabase에 주면 로그인 표(세션)로 바꿔 줘요.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { ensureSignedIn, resetSignIn } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { resetFavoriteIds } from '@/utils/favorites';
import { validateNickname } from '@/utils/nickname';
import { forgetAllParticipantIds, loadNickname, saveNickname } from '@/utils/storage';

// 지금 로그인한 사람의 정보
export type Account = {
  kakao: boolean; // 카카오가 붙어 있으면 true (= 가입한 사람)
  name: string | null; // 카카오 닉네임
  nickname: string | null; // 이 계정의 datemate 닉네임 (계정 하나에 닉네임 하나)
};

// 이미 다른 이름표에 붙어 있는 카카오 계정일 때 던지는 오류
// (예: 예전 폰에서 가입했는데, 새 폰에서 "가입"을 누른 경우 → "로그인"을 하면 돼요)
export class AlreadyLinkedError extends Error {}

// 카카오에 다녀오는 동안 "무엇을 하던 중이었는지" 기억하는 이름표.
// 웹은 카카오에 갔다 오면서 페이지가 새로 열리기 때문에, 폰 저장소에 적어 둬야 해요.
const PENDING_KEY = 'datemate:pendingLogin';
// 로그인 전 기록을 새 계정으로 옮길 때 쓰는 "합치기 표" (supabase/009_merge_and_rename.sql)
const MERGE_KEY = 'datemate:mergeTicket';
type Pending = 'link' | 'switch';

// 로그인을 마치고 돌아올 주소: 마이 탭
function redirectUrl(): string {
  if (Platform.OS === 'web') return `${window.location.origin}/my`;
  return Linking.createURL('/my'); // Expo Go: exp://..., 앱: datemate://...
}

// 주소 뒤에 붙은 값(?a=1&b=2 또는 #a=1)을 꺼내서 { a: '1', b: '2' } 로 만들어요.
function readUrlParams(url: string): Record<string, string> {
  const result: Record<string, string> = {};
  const parts = url.split(/[?#]/).slice(1); // ? 와 # 뒤쪽들
  for (const part of parts) {
    for (const pair of part.split('&')) {
      const [key, value = ''] = pair.split('=');
      if (key) result[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, ' '));
    }
  }
  return result;
}

// 지금 로그인한 사람이 카카오를 붙였는지, 닉네임이 뭔지 알려 줘요.
export async function getAccount(): Promise<Account> {
  const { data } = await supabase.auth.getSession();
  const kakao = data.session?.user.identities?.find((identity) => identity.provider === 'kakao');
  const info = kakao?.identity_data ?? {};
  const name = info.name ?? info.nickname ?? info.full_name ?? null;
  const nickname = data.session?.user.user_metadata?.nickname; // 계정에 저장해 둔 닉네임
  return {
    kakao: Boolean(kakao),
    name: typeof name === 'string' ? name : null,
    nickname: typeof nickname === 'string' ? nickname : null,
  };
}

// 아이폰: 앱 안에서 카카오 로그인 창을 열고, 돌아오면 code를 로그인 표로 바꿔요.
// 웹은 이 함수를 안 써요 (페이지 전체가 카카오로 갔다 오고, supabase.ts의 설정이 알아서 처리해요).
async function finishInBrowser(url: string, redirectTo: string): Promise<boolean> {
  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
  if (result.type !== 'success') return false; // 사용자가 창을 닫음
  const params = readUrlParams(result.url);
  if (params.error_code === 'identity_already_exists') throw new AlreadyLinkedError();
  if (params.error) throw new Error(params.error_description ?? params.error);
  if (!params.code) throw new Error('로그인 결과를 받지 못했어요');
  const { error } = await supabase.auth.exchangeCodeForSession(params.code);
  if (error) throw error;
  return true;
}

// 공통: 카카오에 다녀오기. kind = 'link'(가입) 또는 'switch'(로그인)
// 웹은 이 함수가 끝나기 전에 페이지가 카카오로 넘어가요. 결과는 돌아와서 finishPendingLogin이 처리해요.
async function goToKakao(kind: Pending): Promise<boolean> {
  const redirectTo = redirectUrl();
  const options = { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' };
  await AsyncStorage.setItem(PENDING_KEY, kind);
  if (kind === 'switch') await prepareMerge();
  try {
    const { data, error } =
      kind === 'link'
        ? await supabase.auth.linkIdentity({ provider: 'kakao', options })
        : await supabase.auth.signInWithOAuth({ provider: 'kakao', options });
    if (error) throw error;
    if (Platform.OS === 'web') return true;
    const ok = await finishInBrowser(data.url, redirectTo);
    if (!ok) await AsyncStorage.removeItem(PENDING_KEY); // 취소했으면 기억도 지워요
    return ok;
  } catch (error) {
    await AsyncStorage.removeItem(PENDING_KEY);
    throw error;
  }
}

// 가입: 지금 이름표에 카카오를 붙여요. 지금까지의 기록이 그대로 이어져요.
export async function connectKakao(): Promise<boolean> {
  await ensureSignedIn(); // 붙일 이름표가 먼저 있어야 해요
  return goToKakao('link');
}

// 로그인: 예전에 카카오를 붙인 계정으로 갈아타요. (폰을 바꿨을 때)
export async function loginWithKakao(): Promise<boolean> {
  return goToKakao('switch');
}

// 카카오에 다녀온 뒤, 마이 탭이 열릴 때 불러요. (알림 문구는 마이 탭(app/(tabs)/my.tsx)에 있어요) 무슨 일이 있었는지 알려 줘요.
// - 'linked': 가입 완료  - 'switched': 로그인 완료  - 'alreadyLinked': 이미 가입된 카카오 계정
// - 'failed': 실패  - null: 카카오에 다녀온 게 아님
export async function finishPendingLogin(): Promise<
  'linked' | 'switched' | 'alreadyLinked' | 'failed' | null
> {
  const pending = (await AsyncStorage.getItem(PENDING_KEY)) as Pending | null;
  if (!pending) return null;
  await AsyncStorage.removeItem(PENDING_KEY);

  // 웹: 돌아온 주소에 오류가 적혀 있는지 보고, 주소창은 깨끗하게 정리해요.
  let errorCode: string | undefined;
  if (Platform.OS === 'web') {
    const params = readUrlParams(window.location.href);
    errorCode = params.error_code ?? params.error;
    window.history.replaceState(null, '', window.location.pathname);
  }
  if (errorCode === 'identity_already_exists') return 'alreadyLinked';

  const account = await getAccount();
  if (!account.kakao) {
    await AsyncStorage.removeItem(MERGE_KEY);
    return 'failed';
  }
  if (pending === 'switch') {
    // 로그인 전(보이지 않는 이름표)에 만든 만남을 새 계정으로 옮겨요.
    await finishMerge();
    // 이 폰에 적어 둔 "예전 이름표의 참여 기록"은 지워요.
    // 진짜 기록은 데이터베이스에 있고, 기록 탭이 새 계정 것으로 다시 찾아와요.
    await forgetAllParticipantIds();
    resetFavoriteIds(); // 저장한 장소(❤️)도 새 계정 것으로
  }
  await syncNickname(account);
  return pending === 'switch' ? 'switched' : 'linked';
}

// ── 로그인 전 기록 합치기 ──
// 카카오에 가기 전에, 지금 이름표가 "로그인 안 한 이름표"면 합치기 표를 받아 둬요.
async function prepareMerge(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user.is_anonymous) return; // 이미 카카오 계정이면 옮길 게 없어요
    const { data: ticket, error } = await supabase.rpc('create_merge_ticket');
    if (error) throw error;
    await AsyncStorage.setItem(MERGE_KEY, String(ticket));
  } catch (error) {
    console.warn('합치기 표 받기 실패:', error); // 실패해도 로그인은 계속해요
  }
}

// 카카오 계정으로 로그인한 뒤, 받아 둔 표를 내서 기록을 옮겨요.
async function finishMerge(): Promise<void> {
  const ticket = await AsyncStorage.getItem(MERGE_KEY);
  if (!ticket) return;
  await AsyncStorage.removeItem(MERGE_KEY);
  const { error } = await supabase.rpc('redeem_merge_ticket', { t: ticket });
  if (error) console.warn('기록 합치기 실패:', error);
}

// ── 닉네임: 계정 하나에 닉네임 하나 ──
// - 계정에 닉네임이 저장돼 있으면 → 그 닉네임을 이 폰에서도 써요 (어느 폰이든 같은 닉네임)
// - 없으면(처음 가입) → 지금 폰의 닉네임을 계정에 저장해요. 폰에도 없으면 카카오 닉네임을 다듬어서 써요.
async function syncNickname(account: Account): Promise<void> {
  if (account.nickname) {
    await saveNickname(account.nickname);
    return;
  }
  let nickname = await loadNickname();
  if (!nickname) {
    const cleaned = (account.name ?? '').replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, 10); // 허용 안 되는 글자 빼기
    nickname = validateNickname(cleaned).ok ? cleaned : '카카오친구';
    await saveNickname(nickname);
  }
  await supabase.auth.updateUser({ data: { nickname } }); // 계정에 닉네임 저장
}

// 닉네임 바꾸기: 이 폰 + (가입했으면) 계정 + 내가 참여한 만남들의 닉네임을 한꺼번에 바꿔요.
export async function changeNickname(nickname: string): Promise<void> {
  await saveNickname(nickname);
  const account = await getAccount();
  if (account.kakao) await supabase.auth.updateUser({ data: { nickname } });
  const { error } = await supabase.rpc('rename_me', { new_name: nickname });
  if (error) console.warn('만남 닉네임 바꾸기 실패:', error);
}

// 로그아웃: 카카오 계정에서 나가고, 새 "보이지 않는 이름표"로 다시 시작해요.
// 기록은 카카오 계정에 남아 있어서, 다시 로그인하면 돌아와요.
export async function logoutKakao(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' }); // 이 기기에서만 로그아웃
  await forgetAllParticipantIds();
  resetSignIn();
  await ensureSignedIn();
  resetFavoriteIds();
}
