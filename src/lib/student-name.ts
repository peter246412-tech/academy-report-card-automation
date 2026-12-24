// 성 두 글자로 볼 이름. 세 글자 이름에서 '선우진', '황보라'처럼 한 글자 성일 수 있는 것은 넣지 않는다.
const TWO_LETTER_SURNAMES = ["남궁", "제갈", "사공", "독고"];
const TWO_LETTER_SURNAMES_IN_FOUR = [...TWO_LETTER_SURNAMES, "황보", "선우", "서문", "동방"];

/** 성을 뺀 이름. 동명이인을 구분하려고 뒤에 붙인 글자(김가상B, 김가상(2))는 뺀다. */
export function givenName(fullName: string): string {
  const name = fullName.normalize("NFC").trim();
  const hangul = /^[가-힣]+/.exec(name.replace(/\s+/g, ""))?.[0];
  if (!hangul) return name.split(/\s+/)[0];
  if (hangul.length <= 1) return hangul;
  const surnames = hangul.length >= 4 ? TWO_LETTER_SURNAMES_IN_FOUR : TWO_LETTER_SURNAMES;
  const long = hangul.length >= 3 && surnames.some((surname) => hangul.startsWith(surname));
  return hangul.slice(long ? 2 : 1);
}

/** 코멘트 앞에 붙이는 호칭. 우리 서준이는 / 우리 지우는 */
export function studentOpening(fullName: string): string {
  const name = givenName(fullName);
  const last = name.charCodeAt(name.length - 1);
  const isHangul = last >= 0xac00 && last <= 0xd7a3;
  return `우리 ${name}${isHangul && (last - 0xac00) % 28 !== 0 ? "이는" : "는"}`;
}
