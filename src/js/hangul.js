// 한글 유틸: 초성 추출, 정답 비교용 정규화
const CHOSUNG = [
  "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ",
  "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
];

// 한 글자의 초성을 반환 (한글이 아니면 그대로 반환)
export function toChosung(char) {
  const code = char.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return char;
  return CHOSUNG[Math.floor(code / 588)];
}

// 비교용 정규화: 공백 제거 + 소문자
export function normalize(text) {
  return text.replace(/\s/g, "").toLowerCase();
}

// 입력이 정답 목록 중 하나와 일치하는지 확인
export function isCorrect(input, answers) {
  const n = normalize(input);
  return answers.some((a) => normalize(a) === n);
}
