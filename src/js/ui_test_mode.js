// UI 테스트 모드 - 백엔드 통신 없이 화면만 확인하고 싶을 때 켜는 기능이에요.
// 브라우저 프리뷰든 앱인토스 샌드박스든 실행 방식과 무관하게 동작해야 해서,
// 트리거는 화면 탭(클릭)만으로 이뤄져요. index.html에서만 이 파일을 로드하고,
// 나머지 워크플로우 파일(app.js, screens.js 등)은 건드리지 않아요.
//
// 켜는 법: 화면 아무 곳이나 2초 안에 5번 탭 (다시 5번 탭하면 꺼짐)
// 브라우저에서 빠르게 켜고 싶다면 ?uitest=1로 접속해도 같은 효과예요.
//
// 이 기능 전체를 끄고 싶으면(예: 실제 서비스 배포 전) 아래 UI_TEST_MODE_ENABLED만 false로
// 바꾸세요 - 5탭 제스처·?uitest=1·이미 켜져있던 localStorage 값까지 전부 무시돼요.
// 나중에 다시 테스트하려면 true로 되돌리면 끝이에요(다른 코드는 안 건드려도 돼요).
const UI_TEST_MODE_ENABLED = false;

const STORAGE_KEY = "onegag_ui_test_mode";
const TAP_COUNT = 5;
const TAP_WINDOW_MS = 2000;

export function isUiTestMode() {
  if (!UI_TEST_MODE_ENABLED) return false;
  if (new URLSearchParams(location.search).get("uitest") === "1") return true;
  return localStorage.getItem(STORAGE_KEY) === "1";
}

function toggle() {
  if (isUiTestMode()) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, "1");
  location.reload();
}

function setupTapTrigger() {
  let taps = [];
  document.addEventListener(
    "click",
    () => {
      const now = Date.now();
      taps = taps.filter((t) => now - t < TAP_WINDOW_MS);
      taps.push(now);
      if (taps.length >= TAP_COUNT) {
        taps = [];
        toggle();
      }
    },
    true // capture 단계 - 다른 클릭 핸들러가 stopPropagation을 해도 항상 집계돼요.
  );
}

function renderBadge() {
  if (!isUiTestMode()) return;
  const badge = document.createElement("div");
  badge.textContent = "🧪 UI TEST MODE (5탭으로 끄기)";
  Object.assign(badge.style, {
    position: "fixed",
    top: "0",
    left: "0",
    right: "0",
    padding: "4px 0",
    background: "#111",
    color: "#fff",
    fontSize: "11px",
    textAlign: "center",
    zIndex: "999999",
    pointerEvents: "none",
  });
  document.body.appendChild(badge);
}

if (UI_TEST_MODE_ENABLED) {
  setupTapTrigger();
  renderBadge();
}

// ---------- 아래부터 목(mock) 데이터·함수 ----------

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 주관식은 하루 2문제라, 실제 서버처럼 순서대로 지급하고 둘 다 끝나면 ALL_QUIZZES_DONE을 흉내내요.
// 두 번째 문제는 정답에 공백이 있는 경우(blank의 'x')도 같이 검증할 수 있게 일부러 골랐어요.
// tiles: 정답 글자(공백 제외, 중복 글자도 그대로) + 필러 글자를 합쳐 12개. hintExcludedIndices는
// 힌트 1·2회차가 순서대로 2개씩 지워줄 "정답이 아닌" 타일의 인덱스예요(실제 서버처럼 콜당 2개씩,
// 총 4개 - 앞 2개가 1회차, 뒤 2개가 2회차).
const MOCK_SUBJECTIVE_QUIZZES = [
  {
    quizId: "MOCK-SUBJECTIVE-1",
    mode: "subjective",
    question: "왕이 넘어지면?",
    size: 2,
    blank: "oo",
    answer: "킹콩",
    explanation: "왕(킹)이 넘어지면 콩! 소리가 나서 킹콩이에요.",
    tiles: ["훈", "킹", "겅", "숭", "콩", "탓", "임", "럭", "깅", "포", "돌", "별"],
    hintExcludedIndices: [0, 2, 3, 5],
  },
  {
    quizId: "MOCK-SUBJECTIVE-2",
    mode: "subjective",
    question: "딸기가 해고되면?",
    size: 5,
    blank: "ooxoo",
    answer: "딸기 시럽",
    explanation: "딸기가 해고되면 딸기 시럽(시립)이 돼요.",
    tiles: ["훈", "딸", "겅", "기", "숭", "시", "탓", "럽", "임", "포", "돌", "별"],
    hintExcludedIndices: [0, 2, 4, 6],
  },
];

const MOCK_OBJECTIVE_QUIZ = {
  quizId: "MOCK-OBJECTIVE",
  mode: "objective",
  question: "스님 전용 병실은?",
  choices: ["중환자실", "특실", "응급실", "회복실"],
  answer: "중환자실",
  explanation: "중(스님)이 환자일 때 있는 곳이라 중환자실이에요.",
};

// 보너스 문제는 스펙에 question/size/blank만 있고 실제 정답은 안 나와있어서,
// blank 패턴(3자+1자+3자, 공백 2개)만 맞춘 테스트용 임시 답이에요.
const MOCK_BONUS_QUIZ = {
  quizId: "MOCK-BONUS",
  mode: "subjective",
  question: "좀비가 멍청한 이유는?",
  size: 9,
  blank: "oooxoxooo",
  answer: "테스트 용 문구임",
  explanation: "테스트용 임시 해설이에요.",
  tiles: ["훈", "테", "스", "겅", "트", "용", "탓", "문", "구", "숭", "임", "포"],
  hintExcludedIndices: [0, 3, 6, 9],
};

// quizId별 힌트 횟수, 그리고 완료된 주관식 문제 - 실제 서버가 사용자별로 기록하는 걸 메모리로만 흉내내요.
const hintCounts = new Map();
const doneSubjectiveQuizIds = new Set();
const completedResults = new Map();

function findMockQuiz(quizId) {
  return (
    MOCK_SUBJECTIVE_QUIZZES.find((q) => q.quizId === quizId) ??
    (MOCK_OBJECTIVE_QUIZ.quizId === quizId ? MOCK_OBJECTIVE_QUIZ : undefined) ??
    (MOCK_BONUS_QUIZ.quizId === quizId ? MOCK_BONUS_QUIZ : undefined)
  );
}

export async function mockInitAnonymousKey() {
  await delay(200);
  return { hash: "mock-anon-key", isNewUser: false };
}

export function mockGetStoredAnonymousKeyHash() {
  return "mock-anon-key";
}

function stripPrivateFields(quiz) {
  const { answer, explanation, hintExcludedIndices, ...publicFields } = quiz;
  return publicFields;
}

// 실제 fetchQuiz와 동일하게 answer/explanation/hintExcludedIndices는 응답에 안 실어요(정답 비노출 유지).
// 주관식은 아직 완료 안 한 문제를 순서대로 지급하고, 둘 다 끝났으면 ALL_QUIZZES_DONE 에러를 던져요.
export async function mockFetchQuiz(mode) {
  await delay(400);
  if (mode === "objective") {
    hintCounts.delete(MOCK_OBJECTIVE_QUIZ.quizId);
    return stripPrivateFields(MOCK_OBJECTIVE_QUIZ);
  }
  const quiz = MOCK_SUBJECTIVE_QUIZZES.find((q) => !doneSubjectiveQuizIds.has(q.quizId));
  if (!quiz) {
    const error = new Error("오늘 문제를 모두 완료했어요.");
    error.code = "ALL_QUIZZES_DONE";
    throw error;
  }
  hintCounts.delete(quiz.quizId);
  return stripPrivateFields(quiz);
}

// 보너스 문제 조회 - 항상 같은 문제를 주고, 조회할 때마다 힌트 횟수를 초기화해요(반복 테스트 편하게).
export async function mockFetchBonusQuiz() {
  await delay(300);
  hintCounts.delete(MOCK_BONUS_QUIZ.quizId);
  return stripPrivateFields(MOCK_BONUS_QUIZ);
}

export async function mockFetchUserStats() {
  await delay(150);
  const completed = [...completedResults.values()];
  const solved = completed.filter((r) => r.correct);
  return {
    streak: solved.length,
    attemptedCount: completed.length,
    solvedWithoutHintCount: solved.filter((r) => r.hintCount === 0).length,
    solvedWithOneHintCount: solved.filter((r) => r.hintCount === 1).length,
    solvedWithTwoHintsCount: solved.filter((r) => r.hintCount === 2).length,
    unsolvedCount: completed.filter((r) => !r.correct).length,
  };
}

// 오늘 문제 요약 조회 - 주관식 기본 2문제를 아직 다 안 끝냈으면 SUMMARY_NOT_READY를 던져요.
export async function mockFetchQuizSummary() {
  await delay(200);
  const done = MOCK_SUBJECTIVE_QUIZZES.every((q) => doneSubjectiveQuizIds.has(q.quizId));
  if (!done) {
    const error = new Error("오늘 문제를 아직 다 풀지 않았어요.");
    error.code = "SUMMARY_NOT_READY";
    throw error;
  }
  const toReviewItem = (quiz) => {
    const r = completedResults.get(quiz.quizId);
    return {
      quizId: quiz.quizId,
      question: quiz.question,
      answer: quiz.answer,
      explanation: quiz.explanation,
      hintCount: r?.hintCount ?? 0,
      correct: r?.correct ?? false,
    };
  };
  const quizzes = MOCK_SUBJECTIVE_QUIZZES.map(toReviewItem);
  if (completedResults.has(MOCK_BONUS_QUIZ.quizId)) quizzes.push(toReviewItem(MOCK_BONUS_QUIZ));
  return { quizzes, reviewReq: 1 };
}

// 실제 서버처럼 콜당 2개씩 excludedIndices를 내려줘요(1회차: 앞 2개, 2회차: 뒤 2개).
export async function mockFetchHint(quizId) {
  await delay(200);
  const quiz = findMockQuiz(quizId);
  if (!quiz) throw new Error("힌트를 불러오지 못했어요");
  const count = (hintCounts.get(quizId) ?? 0) + 1;
  hintCounts.set(quizId, count);
  if (count > 2) {
    const error = new Error("힌트를 모두 사용했어요");
    error.code = "ALL_HINTS_USED";
    throw error;
  }
  return { hintNumber: count, excludedIndices: quiz.hintExcludedIndices.slice((count - 1) * 2, count * 2) };
}

// 실제 서버처럼 제출 1번으로 즉시 완료돼요(재도전 없음) - 정답/오답 모두 바로 정답/해설을 공개해요.
// anonKeyHash가 있으면(=주관식) 완료 상태를 기록해서 다음 GET /quiz가 다음 슬롯을 주게 해요.
export async function mockSubmitAnswer(quizId, answer, anonKeyHash) {
  await delay(300);
  const quiz = findMockQuiz(quizId);
  const correct = !!quiz && answer.replace(/\s/g, "") === quiz.answer.replace(/\s/g, "");
  if (anonKeyHash) {
    doneSubjectiveQuizIds.add(quizId);
    completedResults.set(quizId, { correct, hintCount: hintCounts.get(quizId) ?? 0 });
  }
  return { correct, answer: quiz?.answer ?? "", explanation: quiz?.explanation ?? "" };
}
