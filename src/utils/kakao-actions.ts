// 카카오 가입/로그인 버튼이 하는 일 (마이 탭, 홈 화면이 같이 써요)
// 실제로 카카오에 다녀오는 일은 lib/kakao-login.ts 가 해요. 여기는 "결과를 알려 주기"까지 맡아요.
import { Platform } from 'react-native';

import {
  AlreadyLinkedError,
  connectKakao,
  finishPendingLogin,
  loginWithKakao,
} from '@/lib/kakao-login';
import { askConfirm, showAlert } from '@/utils/dialog';

// 카카오에 다녀온 결과를 알려 주고 목록을 다시 불러와요. result가 null이면 그냥 불러오기만 해요.
export async function reportKakao(
  result: Awaited<ReturnType<typeof finishPendingLogin>>,
  reload: () => Promise<void>,
) {
  await reload();
  if (result === 'linked') {
    showAlert('가입했어요', '이제 기기를 바꿔도 카카오로 로그인하면 기록이 그대로 이어져요.');
  } else if (result === 'switched') {
    showAlert('로그인했어요', '카카오 계정의 만남과 저장한 장소를 불러왔어요.');
  } else if (result === 'alreadyLinked') {
    await offerLogin(reload);
  } else if (result === 'failed') {
    showAlert(
      '카카오 연결을 마치지 못했어요',
      '잠시 뒤 다시 눌러 주세요. 지금 기록은 그대로 있어요.',
    );
  }
}

// 가입: 지금 이름표에 카카오를 붙여요 (지금 기록이 그대로 이어져요)
export async function kakaoConnect(reload: () => Promise<void>) {
  try {
    const ok = await connectKakao(); // 웹은 여기서 카카오 페이지로 넘어가요
    if (ok && Platform.OS !== 'web') await reportKakao(await finishPendingLogin(), reload);
  } catch (error) {
    if (error instanceof AlreadyLinkedError) await offerLogin(reload);
    else {
      console.warn('카카오 연결 실패:', error);
      showAlert(
        '카카오 연결을 마치지 못했어요',
        '잠시 뒤 다시 눌러 주세요. 지금 기록은 그대로 있어요.',
      );
    }
  }
}

// 로그인: 다른 기기에서 이미 가입한 사람
export async function kakaoLogin(reload: () => Promise<void>) {
  try {
    const ok = await loginWithKakao();
    if (ok && Platform.OS !== 'web') await reportKakao(await finishPendingLogin(), reload);
  } catch (error) {
    console.warn('카카오 로그인 실패:', error);
    showAlert(
      '카카오 로그인을 마치지 못했어요',
      '잠시 뒤 다시 눌러 주세요. 지금 기록은 그대로 있어요.',
    );
  }
}

// 이미 가입된 카카오 계정이면: 그 계정으로 로그인할지 물어봐요
// (로그인하면 이 기기에서 로그인 없이 만든 만남·저장한 장소도 그 계정으로 합쳐져요. lib/kakao-login.ts 의 합치기)
async function offerLogin(reload: () => Promise<void>) {
  const ok = await askConfirm({
    title: '이미 가입한 카카오 계정이에요',
    message: '이 계정으로 로그인할까요? 지금 이 기기의 만남과 저장한 장소도 함께 옮겨져요.',
    okText: '로그인',
  });
  if (ok) await kakaoLogin(reload);
}
