// 백엔드 API 통신 레이어
// 서버는 별도 origin에 있고, 여기서만 fetch를 다뤄요.
import {
  isUiTestMode,
  mockFetchQuiz,
  mockSubmitAnswer,
  mockFetchBonusQuiz,
  mockFetchUserStats,
  mockFetchQuizSummary,
} from "./ui_test_mode.js";

const BASE_URL = import.meta.env.VITE_BACKEND_BASE_URL;

// 유저 누적 통계 조회
// - 메서드: GET
// - anonKeyHash는 헤더 'Anonymous-Key'로 전달해요.
// - 응답: { streak, attemptedCount, solvedWithoutHintCount, ... }
export async function fetchUserStats(anonKeyHash) {
  if (isUiTestMode()) return mockFetchUserStats();
  const res = await fetch(`${BASE_URL}/user/stats`, {
    method: "GET",
    headers: { "Anonymous-Key": anonKeyHash },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const error = new Error(data?.error?.message ?? `통계를 불러오지 못했어요 (${res.status})`);
    error.code = data?.error?.code;
    throw error;
  }
  return data;
}

// 오늘의 문제 조회
// - 메서드: GET
// - 유형(mode)은 body가 아니라 헤더 'Quiz-Mode'로 전달해요.
// - anonKeyHash는 헤더 'Anonymous-Key'로 전달해요.
// - 응답(주관식): { quizId, mode, question, size, blank, tiles } - tiles는 정답 완성용 한글 글자 타일 12개예요.
// - 응답(객관식): { quizId, mode, question, choices }
export async function fetchQuiz(mode, anonKeyHash) {
  if (isUiTestMode()) return mockFetchQuiz(mode);
  const res = await fetch(`${BASE_URL}/quiz`, {
    method: "GET",
    headers: { "Quiz-Mode": mode, "Anonymous-Key": anonKeyHash },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const error = new Error(data?.error?.message ?? `문제를 불러오지 못했어요 (${res.status})`);
    error.code = data?.error?.code;
    throw error;
  }
  return data;
}

// 오늘의 보너스 문제 조회 (주관식 전용, 헤더/바디 없음)
// - 기본 2문제의 진행 상태와 무관하게 언제든 조회 가능하고, 같은 날짜엔 항상 같은 문제가 와요.
// - 응답 형태는 fetchQuiz의 주관식 응답과 동일해요 (quizId만 "YYYYMMDD-bonus").
export async function fetchBonusQuiz() {
  if (isUiTestMode()) return mockFetchBonusQuiz();
  const res = await fetch(`${BASE_URL}/quiz/bonus`);
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const error = new Error(data?.error?.message ?? `보너스 문제를 불러오지 못했어요 (${res.status})`);
    error.code = data?.error?.code;
    throw error;
  }
  return data;
}

// 오늘 문제 요약 조회 (주관식 기본 2문제 전용 - 보너스까지 끝났으면 3번째 항목으로 같이 옴)
// - 메서드: GET
// - anonKeyHash는 헤더 'Anonymous-Key'로 전달해요.
// - 오늘의 기본 2문제를 아직 다 안 풀었으면 400 SUMMARY_NOT_READY (에러 아니라 "아직 안 끝남"이라는 정상 상태예요).
// - 응답: { quizzes: [{ quizId, question, answer, explanation, hintCount, correct }, ...], reviewReq }
//   reviewReq는 서버가 내려주지만 프론트는 쓰지 않아요(리뷰 요청은 review.js가 세션당 1회로 직접 제어해요).
export async function fetchQuizSummary(anonKeyHash) {
  if (isUiTestMode()) return mockFetchQuizSummary();
  const res = await fetch(`${BASE_URL}/quiz/summary`, {
    method: "GET",
    headers: { "Anonymous-Key": anonKeyHash },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const error = new Error(data?.error?.message ?? `요약을 불러오지 못했어요 (${res.status})`);
    error.code = data?.error?.code;
    throw error;
  }
  return data;
}

// 정답 제출 및 검증
// - 메서드: POST, JSON body
// - 요청: { quizId, answer }
// - anonKeyHash는 주관식일 때만 헤더 'Anonymous-Key'로 전달해요. (서버가 완료 상태를 사용자별로 기록)
// - 제출 1번으로 그 슬롯이 즉시 완료돼요(재도전 없음) - 항상 { correct, answer, explanation }으로 정답이 바로 공개돼요.
export async function submitAnswer(quizId, answer, anonKeyHash) {
  if (isUiTestMode()) return mockSubmitAnswer(quizId, answer, anonKeyHash);
  const headers = { "Content-Type": "application/json" };
  if (anonKeyHash) headers["Anonymous-Key"] = anonKeyHash;
  const res = await fetch(`${BASE_URL}/quiz/submit`, {
    method: "POST",
    headers,
    body: JSON.stringify({ quizId, answer }),
  });
  if (!res.ok) {
    throw new Error(`정답을 확인하지 못했어요 (${res.status})`);
  }
  return res.json();
}
