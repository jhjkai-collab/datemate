// 초대 링크 공유하기. 아이폰은 공유 창, 웹은 공유 창이 있으면 그것, 없으면 링크 복사.
import { Platform, Share } from 'react-native';

import { showAlert } from '@/utils/dialog';

export async function shareText(message: string): Promise<void> {
  if (Platform.OS !== 'web') {
    await Share.share({ message });
    return;
  }
  // 웹: 휴대폰 브라우저에는 공유 기능(navigator.share)이 있어요. 컴퓨터 브라우저에는 없을 수 있어요.
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: message });
      return;
    } catch {
      // 사용자가 공유 창을 닫은 경우 등 → 아래 복사로 넘어가요
    }
  }
  await navigator.clipboard.writeText(message);
  showAlert('초대 문구를 복사했어요', '카톡이나 문자에 붙여 넣어 보내 주세요.');
}
