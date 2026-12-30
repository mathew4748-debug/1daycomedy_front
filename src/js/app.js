// 오늘의 개그 - 진입점
// 상태(state)를 관리하고, 화면 렌더링 함수(screens)에 컨텍스트를 넘겨 조립해요.
// 문제 조회·정답 검증·통계 조회는 백엔드(api.js)와 통신해요. 화면 전환은 DOM 교체 방식이에요.
import { fetchQuiz, submitAnswer, fetchBonusQuiz, fetchUserStats, fetchQuizSummary } from "./api.js";
import { ensureAnonymousKey, getStoredAnonymousKeyHash } from "./anonymous_key_service.js";
import {
  renderStart,
  renderMode,
  renderLoading,
  renderError,
  renderQuiz,
  renderResult,
} from "./screens.js";
import { fetchHint } from "./hint.js";
import { showToast } from "./utils.js";
import { pruneBannerAds } from "./ads.js";
import { setupExitConfirm } from "./exit_confirm.js";
import { trackQuizSubmit } from "./analytics.js";
import { loadTodayProgress, saveFinishedResult, clearTodayProgress } from "./storage.js";

const SUBJECTIVE_QUIZ_COUNT = 2;

// quizId는 "YYYYMMDD-1"/"YYYYMMDD-2"(주관식 슬롯) 형태로 와요(curl로 실측 확인함).
// 재접속 등으로 문제 1만 풀고 중간부터 다시 시작해도 서버가 알아서 다음 슬롯(quizId의 -2)을
// 내려주므로, quizIndex를 항상 1로 가정하지 않고 매번 quizId에서 직접 읽어와요.
function slotIndexFromQuizId(quizId) {
  const match = /-(\d+)$/.exec(quizId ?? "");
  return match ? Number(match[1]) : 1;
}

// Storage에 캐싱해둔 오늘자 진행상태에서, 방금 받아온 quiz(state.quiz)와 quizId가 일치하는
// 힌트 사용 이력만 복원해요. 일반 주관식·보너스 둘 다 같은 quiz.hint API를 쓰므로 공용이에요.
// 캐시 전체(day/results 포함)를 반환해서, 호출부가 필요하면 results도 마저 쓸 수 있어요.
async function restoreHintProgress(state) {
  const cached = await loadTodayProgress(state.anonKeyHash, state.quiz.quizId);
  if (cached?.current?.quizId === state.quiz.quizId) {
    state.hintLevel = cached.current.hintLevel;
    state.excludedTiles = cached.current.excludedTiles;
  }
  return cached;
}

// 로딩 화면을 띄우고 문제를 조회해요. selectMode/proceedAfterResult가 공유해서 써요.
async function goFetchQuiz(ctx, state, loadingMessage) {
  state.loadingMessage = loadingMessage;
  state.retryAction = "quiz";
  ctx.go("loading");
  try {
    state.quiz = await fetchQuiz(state.mode, state.anonKeyHash);
    if (state.mode === "subjective" && !state.isBonus) {
      state.quizIndex = slotIndexFromQuizId(state.quiz.quizId);
      // review는 오늘 몫(주관식 2문제)을 다 풀어야만 열리는 API라, 아직 다 안 풀었으면
      // (재접속 등) 이번 세션이 모르는 이전 문제 결과나 힌트 사용 이력이 있을 수 있어요 -
      // Storage에 캐싱해둔 오늘자 진행상태를 불러와서 채워요.
      const cached = await restoreHintProgress(state);
      if (cached && state.quizResults.length === 0 && cached.results.length > 0) {
        state.quizResults = cached.results;
      }
    }
    ctx.go("quiz");
  } catch (e) {
    if (e.code === "ALL_QUIZZES_DONE") {
      // 서버는 오늘 다 풀었다고 하는데 이번 세션엔 그 기록(quizResults)이 없는 경우예요
      // (재접속 등). refreshReview로 문제별 카드를 마저 채운 뒤 결과 화면으로 보내요.
      ctx.refreshReview();
      ctx.refreshStats();
      clearTodayProgress(state.anonKeyHash);
      ctx.go("result");
      return;
    }
    state.error = e.message;
    ctx.go("error");
  }
}

// 화면 이름 → 렌더링 함수 매핑
const SCREENS = {
  start: renderStart,
  mode: renderMode,
  loading: renderLoading,
  error: renderError,
  quiz: renderQuiz,
  result: renderResult,
};

function main() {
  const root = document.getElementById("app");

  const state = {
    screen: "loading", // 'start' | 'mode' | 'loading' | 'error' | 'quiz' | 'result'
    mode: null, // 'subjective' | 'objective'
    quiz: null, // fetchQuiz 응답
    quizIndex: 1, // 주관식 몇 번째 문제인지 (1~SUBJECTIVE_QUIZ_COUNT)
    quizResults: [], // 문제별 결과 누적 { question, correct, answer, explanation, hintLevel }
    isBonus: false, // 지금 보너스 문제를 푸는 중인지 - true면 mode와 무관하게 문제 화면을 주관식·블루 테마로 보여줘요.
    bonusResult: null, // 보너스 문제 결과 { question, correct, answer, explanation } - 오늘 점수(별점/스트릭)엔 영향 없어요.
    selectedTiles: [], // 탭한 순서대로의 quiz.tiles 인덱스 배열 - 순서대로 이어붙이면 제출할 답이 돼요.
    excludedTiles: [], // 힌트로 제외된(블러 처리할) quiz.tiles 인덱스 배열
    hintLevel: 0, // 이번 문제에서 힌트를 몇 번 사용했는지 (0~2)
    resultFxPending: false, // 최종 결과 화면에 새로 들어와서 컨페티를 아직 못 재생했는지
    sharedForBonus: false, // 이번 세션에 결과를 공유했는지 - 보너스 문제 진입 조건이에요.
    reviewRequested: false, // 이번 앱 세션에서 리뷰 요청을 이미 했거나 예약했는지(세션당 1회)
    result: null, // 이번 문제의 submitAnswer 응답 { correct, answer, explanation } - 있으면 문제 화면에 정답 확인 패널을 보여줘요.
    error: null, // 에러 메시지
    stats: null, // 유저 누적 통계 { streak, attemptedCount, ... }
    anonKeyHash: getStoredAnonymousKeyHash(), // 이번 세션에 이미 로그인했다면 채워져 있어요.
    loadingMessage: "오늘의 문제를 준비하고 있어요", // 로딩 화면에 보여줄 문구
    retryAction: "bootstrap", // 'bootstrap' | 'login' | 'quiz' | 'bonus' - 에러 화면에서 재시도할 동작
  };

  const ctx = {
    root,
    state,
    SUBJECTIVE_QUIZ_COUNT,
    // fx: false면 결과 화면에 들어와도 컨페티를 재생하지 않아요(보너스를 마치고 돌아올 때).
    go(screen, { fx = true } = {}) {
      // 결과 화면에 "새로" 들어올 때만 컨페티 대기 표시를 켜요(결과 화면 안에서의 재렌더링은 제외).
      state.resultFxPending = fx && screen === "result" && state.screen !== "result";
      state.screen = screen;
      render();
    },
    rerender() {
      render();
    },
    // 시작 화면 버튼 → anonymous key 로그인 → 주관식 문제 화면
    // 이미 이번 세션에 로그인했다면 SDK 재호출 없이 바로 문제를 불러와요.
    async refreshStats({ silent = true } = {}) {
      if (!state.anonKeyHash) return null;
      try {
        state.stats = await fetchUserStats(state.anonKeyHash);
        ctx.rerender();
        return state.stats;
      } catch (e) {
        if (!silent) showToast(e.message);
        return null;
      }
    },

    // 오늘 이미 끝낸 문제(주관식 2문제, 있으면 보너스까지)가 있으면 결과 데이터를 미리 받아서
    // quizResults/bonusResult를 채워둬요. 재접속해도 결과 화면이 바로 채워지고, 시작화면
    // 버튼도 처음부터 "결과 보러 가기"로 정확히 뜰 수 있어요.
    // SUMMARY_NOT_READY(오늘 아직 다 안 풂)는 하루 대부분의 시간엔 정상인 상태라 조용히 넘어가요.
    async refreshReview() {
      if (!state.anonKeyHash) return null;
      try {
        const { quizzes } = await fetchQuizSummary(state.anonKeyHash);
        const toResult = (q) => ({
          question: q.question,
          correct: q.correct,
          answer: q.answer,
          explanation: q.explanation,
          hintLevel: q.hintCount,
        });
        state.mode = "subjective";
        state.quizResults = quizzes.slice(0, SUBJECTIVE_QUIZ_COUNT).map(toResult);
        if (quizzes[SUBJECTIVE_QUIZ_COUNT]) state.bonusResult = toResult(quizzes[SUBJECTIVE_QUIZ_COUNT]);
        ctx.rerender();
        return quizzes;
      } catch (e) {
        if (e.code !== "SUMMARY_NOT_READY") console.warn("리뷰 조회 실패:", e);
        return null;
      }
    },

    async ensureLogin() {
      const { hash } = await ensureAnonymousKey();
      state.anonKeyHash = hash;
      return hash;
    },

    async bootstrap() {
      state.loadingMessage = "오늘의 문제를 준비하고 있어요";
      state.retryAction = "bootstrap";
      ctx.go("loading");
      try {
        await ctx.ensureLogin();
        await Promise.all([ctx.refreshStats(), ctx.refreshReview()]);
        ctx.go("start");
      } catch (e) {
        state.error = e.message;
        ctx.go("error");
      }
    },

    async login() {
      state.loadingMessage = "오늘의 문제를 준비하고 있어요";
      state.retryAction = "login";
      ctx.go("loading");
      try {
        await ctx.ensureLogin();
        await ctx.refreshStats();
        ctx.selectMode("subjective");
      } catch (e) {
        state.error = e.message;
        ctx.go("error");
      }
    },

    // 유형 지정 → 서버에서 오늘의 문제 조회 → 문제 화면
    selectMode(mode) {
      state.mode = mode;
      state.isBonus = false;
      state.bonusResult = null;
      state.quizIndex = 1;
      state.quizResults = [];
      state.selectedTiles = [];
      state.excludedTiles = [];
      state.hintLevel = 0;
      state.quiz = null;
      state.result = null;
      goFetchQuiz(ctx, state, "문제를 불러오고 있어요");
    },
    // 서버에 정답 검증 요청 (Promise 반환, 부수효과 없음)
    // Anonymous-Key는 주관식(보너스 포함)일 때만 보내요 (서버가 사용자별 완료 상태를 기록).
    checkAnswer(answer) {
      const anonKeyHash = state.mode === "subjective" || state.isBonus ? state.anonKeyHash : undefined;
      return submitAnswer(state.quiz.quizId, answer, anonKeyHash);
    },
    // 서버에 힌트 요청 (Promise 반환, 부수효과 없음)
    requestHint() {
      return fetchHint(state.anonKeyHash, state.quiz.quizId);
    },
    // 문제 하나를 마쳤을 때(정답 또는 오답, 제출은 1회뿐) 호출돼요. 결과를 누적해요.
    // 보너스는 오늘 점수(quizResults/streak)와 무관하게 따로 저장해요.
    // 객관식은 하루 1문제뿐이라 바로 최종 결과 화면으로, 주관식(보너스 포함)은 문제 화면에 정답 확인 패널을 인라인으로 보여줘요.
    finish(result) {
      // 대표 전환 이벤트: 주관식/객관식/보너스 어느 쪽이든 제출이 성공하면 여기를 지나가요.
      trackQuizSubmit({
        quizId: state.quiz.quizId,
        quizType: state.isBonus ? "bonus" : state.mode,
        slot: state.isBonus ? "bonus" : state.quizIndex,
        correct: result.correct,
        hintCount: state.hintLevel,
      });
      if (state.isBonus) {
        state.bonusResult = {
          question: state.quiz.question,
          correct: result.correct,
          answer: result.answer,
          explanation: result.explanation,
          hintLevel: state.hintLevel,
        };
        state.result = result;
        // 보너스도 힌트 사용 중 캐싱된(current) 진행상태가 있을 수 있어요 - 다 풀었으니 정리해요.
        clearTodayProgress(state.anonKeyHash);
        ctx.rerender();
        return;
      }
      const entry = {
        question: state.quiz.question,
        correct: result.correct,
        answer: result.answer,
        explanation: result.explanation,
        hintLevel: state.hintLevel,
      };
      state.quizResults.push(entry);
      if (state.mode === "subjective") saveFinishedResult(state.anonKeyHash, state.quiz.quizId, entry);
      if (state.mode !== "subjective") {
        ctx.refreshStats();
        ctx.go("result");
        return;
      }
      state.result = result;
      ctx.rerender();
    },
    // 주관식 정답 확인 패널의 버튼(다음 문제 풀기 / 결과 보기)을 눌렀을 때 호출돼요.
    proceedAfterResult() {
      if (state.isBonus) {
        state.isBonus = false;
        ctx.go("result", { fx: false });
        return;
      }
      if (state.quizIndex < SUBJECTIVE_QUIZ_COUNT) {
        state.quizIndex += 1;
        state.selectedTiles = [];
        state.excludedTiles = [];
        state.hintLevel = 0;
        state.quiz = null;
        state.result = null;
        goFetchQuiz(ctx, state, "다음 문제를 불러오고 있어요");
        return;
      }
      // 오늘 몫(주관식 2문제)을 방금 다 채웠어요 - refreshReview로 서버 기준 데이터를 다시 받아서
      // quizResults를 덮어써요. 재접속 등으로 문제 1은 이번 세션에서 안 풀었더라도(quizIndex가
      // quizId 기준 2부터 시작한 경우) 결과 화면에 두 문제 카드가 모두 정확히 뜨게 해요.
      ctx.refreshReview();
      ctx.refreshStats();
      clearTodayProgress(state.anonKeyHash); // 오늘 몫 다 끝났으니 로컬 캐시는 더 이상 필요 없어요.
      ctx.go("result");
    },
    // 결과 화면의 보너스 버튼 → 보너스 문제 조회 → 문제 화면(블루 테마).
    // mode는 건드리지 않아요(객관식 결과 화면으로 돌아갔을 때 summarizeResult가 헷갈리지 않게).
    startBonus() {
      state.isBonus = true;
      state.selectedTiles = [];
      state.excludedTiles = [];
      state.hintLevel = 0;
      state.quiz = null;
      state.result = null;
      state.loadingMessage = "보너스 문제를 불러오고 있어요";
      state.retryAction = "bonus";
      ctx.go("loading");
      (async () => {
        try {
          state.quiz = await fetchBonusQuiz();
          // 힌트를 쓰고 제출은 안 한 채 나갔다가 다시 보너스를 연 경우, Storage에 캐싱된
          // 힌트 사용 이력을 복원해요(일반 문제와 같은 이유, 위 goFetchQuiz 참고).
          await restoreHintProgress(state);
          ctx.go("quiz");
        } catch (e) {
          state.error = e.message;
          ctx.go("error");
        }
      })();
    },
    // 실패했던 동작 재시도 (로그인, 문제 조회, 또는 보너스 문제 조회)
    retry() {
      if (state.retryAction === "bootstrap") ctx.bootstrap();
      else if (state.retryAction === "login") ctx.login();
      else if (state.retryAction === "bonus") ctx.startBonus();
      else if (state.mode) ctx.selectMode(state.mode);
      else ctx.login();
    },
  };

  function render() {
    // quiz/result 화면 안에서의 재렌더링(타일 선택, 힌트 사용 등)은 같은 화면을 유지하는 거라
    // 배너를 다시 파괴하지 않고 그대로 이어가요. 문제 화면 배너는 시작 화면에서부터 미리
    // 불러두므로(renderStart의 preloadQuizBannerAd) start/loading/quiz 전체에서 유지하고,
    // 결과 화면 배너는 result에서만 유지해요. 그 외 화면으로 가면 이제 안 쓰는 배너를 정리해요.
    const keepBanners = [];
    if (state.screen === "start" || state.screen === "loading" || state.screen === "quiz") {
      keepBanners.push("quiz");
    }
    if (state.screen === "result") keepBanners.push("result");
    pruneBannerAds(keepBanners);
    (SCREENS[state.screen] ?? renderStart)(ctx);
  }
  render();
  ctx.bootstrap();
  setupExitConfirm();
}

main();
