// 익명 로그인: 가입 없이 기기마다 보이지 않는 이름표를 받아요.
// 데이터베이스 규칙이 이 이름표로 "누가 만든 만남인지, 누가 참여했는지"를 확인해요.
// 닉네임만 쓰는 방식은 그대로예요. 사용자는 로그인을 하는지도 몰라요.
import { supabase } from '@/lib/supabase';

// 같은 순간에 여러 곳에서 불러도 로그인은 한 번만 하도록, 진행 중인 약속(Promise)을 기억해 둬요.
let pending: Promise<void> | null = null;

// 로그아웃한 뒤에 다시 익명 로그인을 할 수 있게, 기억해 둔 약속을 비워요. (lib/kakao-login.ts)
export function resetSignIn(): void {
  pending = null;
}

export function ensureSignedIn(): Promise<void> {
  pending ??= (async () => {
    const { data } = await supabase.auth.getSession(); // 기기에 저장된 로그인 표가 있는지
    if (data.session) return;
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
  })().catch((error) => {
    pending = null; // 실패하면 다음에 다시 시도할 수 있게 비워요
    throw error;
  });
  return pending;
}
