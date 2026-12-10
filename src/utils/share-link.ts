// 초대 링크 공유하기. 아이폰은 공유 창, 웹은 공유 창이 있으면 그것, 없으면 링크 복사.
import { Platform, Share } from 'react-native';

import { showAlert } from '@/utils/dialog';
import { formatMeetAt } from '@/utils/format';
import { formatTripLength, formatTripRange } from '@/utils/trip-days';

// 친구에게 보낼 초대 문구를 만들어요. 받은 사람이 "무슨 만남인지 + 뭘 하면 되는지"를 바로 알 수 있게요.
// 예)
// 💌 준현님이 만남에 초대했어요
//
// ✨ 12월 12일 (금) 강남역 만남
// 📅 12월 12일 (금) 19:00
// 📍 강남역
//
// 링크를 누르고 닉네임만 정하면 바로 참여해요. 가입은 필요 없어요.
// https://...
export function inviteMessage(
  session: {
    hostNickname: string;
    title: string;
    meetAt: Date;
    endDate?: Date | null;
    area: string;
  },
  url: string,
): string {
  return [
    `💌 ${session.hostNickname || '친구'}님이 만남에 초대했어요`, // 닉네임이 비어 있으면 "친구"
    '',
    `✨ ${session.title}`,
    session.endDate
      ? `📅 ${formatTripRange(session.meetAt, session.endDate)} · ${formatTripLength(session.meetAt, session.endDate)}`
      : `📅 ${formatMeetAt(session.meetAt)}`,
    `📍 ${session.area}`,
    '',
    '링크를 누르고 닉네임만 정하면 바로 참여해요. 가입은 필요 없어요.',
    url,
  ].join('\n'); // join('\n'): 줄마다 줄바꿈을 넣어서 글자 하나로 이어요
}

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
  // 초대 문구와 일정 요약 둘 다 여기로 와서, 어느 쪽에도 맞는 말로 알려 줘요
  showAlert('링크와 내용을 복사했어요', '카톡이나 문자 창에 붙여 넣어 보내 주세요.');
}
