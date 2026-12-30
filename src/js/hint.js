// 힌트 조회 - GET /api/quiz/hint
// 문제당 최대 2회, 서버가 Anonymous-Key + quizId 조합으로 요청 횟수를 기록해요.
// 1·2회차 모두 동일한 형태: { hintNumber: 1|2, excludedIndices: number[] } (콜당 2개씩)
// excludedIndices는 fetchQuiz가 준 tiles 배열에서 "정답이 아니므로 제외해도 되는 타일"의 인덱스예요
// (정답 타일의 인덱스가 아니에요). 3회차 이상: 400 ALL_HINTS_USED
import { isUiTestMode, mockFetchHint } from "./ui_test_mode.js";

const BASE_URL = import.meta.env.VITE_BACKEND_BASE_URL;
const HINT_API_PATH = import.meta.env.VITE_API_PATH_QUIZ_HINT;

export async function fetchHint(anonKeyHash, quizId) {
  if (isUiTestMode()) return mockFetchHint(quizId);
  const res = await fetch(`${BASE_URL}${HINT_API_PATH}`, {
    method: "GET",
    headers: {
      "Anonymous-Key": anonKeyHash,
      "Quiz-Id": quizId,
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const error = new Error(data?.error?.message ?? `힌트를 불러오지 못했어요 (${res.status})`);
    error.code = data?.error?.code;
    throw error;
  }
  return data;
}
