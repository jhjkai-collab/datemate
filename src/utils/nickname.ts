// 닉네임 규칙을 검사하는 함수들을 모아 둔 파일이에요.
// 화면 코드와 따로 두면, 나중에 다른 화면(예: 링크로 참여하는 화면)에서도 똑같이 쓸 수 있어요.

// 닉네임 길이 규칙: 최소 2자, 최대 10자
export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 10;

// 정규식(Regular Expression): 글자 패턴을 검사하는 도구예요.
// ^ 는 "시작", $ 는 "끝", [...] 안은 "허용하는 글자", + 는 "한 글자 이상"이라는 뜻이에요.
// 가-힣: 완성된 한글, a-z A-Z: 영문 대소문자, 0-9: 숫자
// 그래서 "처음부터 끝까지 한글·영문·숫자로만 되어 있는가?"를 검사해요.
// (공백, 특수문자, 'ㄱ'처럼 완성되지 않은 자음·모음은 허용하지 않아요.)
const ALLOWED_PATTERN = /^[가-힣a-zA-Z0-9]+$/;

// 검사 결과를 담는 타입(TypeScript에서 "이런 모양의 값"이라고 정해 두는 것)
// ok가 true면 통과, false면 message에 이유가 들어 있어요.
export type NicknameCheck = { ok: true } | { ok: false; message: string };

// 닉네임을 받아서 규칙에 맞는지 검사하고, 결과를 돌려주는 함수
export function validateNickname(nickname: string): NicknameCheck {
  // trim(): 앞뒤 공백을 없애요. "  준  " → "준"
  const value = nickname.trim();

  if (value.length === 0) {
    return { ok: false, message: '닉네임을 적어 주세요.' };
  }
  if (value.length < NICKNAME_MIN_LENGTH) {
    return { ok: false, message: `${NICKNAME_MIN_LENGTH}자 이상 적어 주세요.` };
  }
  if (value.length > NICKNAME_MAX_LENGTH) {
    return { ok: false, message: `${NICKNAME_MAX_LENGTH}자까지 쓸 수 있어요.` };
  }
  if (!ALLOWED_PATTERN.test(value)) {
    return {
      ok: false,
      message: '한글, 영문, 숫자만 쓸 수 있어요. 띄어쓰기와 특수문자는 빼 주세요.',
    };
  }
  return { ok: true };
}
