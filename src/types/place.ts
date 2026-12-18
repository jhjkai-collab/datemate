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
  // 구글 평점 (? = 있어도 되고 없어도 되는 칸). 구글에서 같은 가게를 찾았을 때만 채워져요.
  // ⚠️ 구글 약관상 평점은 저장하면 안 돼요. 그래서 화면에 보여 주기만 하고 DB에는 넣지 않아요.
  google?: GoogleRating;
};

export type GoogleRating = {
  rating: number; // 별점 (예: 4.6)
  count: number; // 리뷰 수 (예: 812)
  top: boolean; // 이 후보들 중 "데이트메이트 1순위"인지 (평점 + 리뷰 수로 계산)
};
