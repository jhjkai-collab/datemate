// "장소" 하나의 설계도예요. 카카오에서 받아 온 정보를 앱에서 쓰기 좋게 정리한 모양이에요.
import type { TasteId } from '@/types/session';

export type Place = {
  id: string; // 카카오의 장소 고유 번호 (누가 어느 장소를 골랐는지 구별할 때 써요)
  name: string; // 가게 이름
  category: string; // 분류 (예: "한식", "카페", "방탈출카페")
  address: string; // 도로명 주소 (없으면 지번 주소)
  phone: string; // 전화번호 (없으면 빈 글자)
  kakaoUrl: string; // 카카오맵 상세 페이지 주소 (리뷰를 볼 수 있어요)
  tasteId: TasteId; // 어떤 취향으로 찾은 장소인지 (예: 'cafe')
  coords: { x: number; y: number } | null; // 지도 좌표 (x = 경도, y = 위도). 이동 시간 계산에 써요
  // 나중에 구글 별점을 붙이면 여기에 rating?: number 같은 칸을 더하면 돼요. (? = 있어도 되고 없어도 되는 칸)
};
