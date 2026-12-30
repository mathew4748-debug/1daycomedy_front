// 화면 렌더링 함수 모음
// 각 함수는 ctx(컨텍스트)를 받아요.
//   ctx.root               : 렌더 대상 DOM 엘리먼트
//   ctx.state              : 앱 상태 (screen, mode, quiz, quizIndex, quizResults, selectedTiles, excludedTiles, hintLevel, result, error, stats)
//   ctx.SUBJECTIVE_QUIZ_COUNT : 주관식 하루 문제 수
//   ctx.go(screen)          : 화면 전환
//   ctx.rerender()          : 현재 화면 다시 그리기
//   ctx.selectMode(m)       : 유형 지정 → 서버에서 문제 조회 → 문제 화면
//   ctx.checkAnswer(a)      : 서버에 정답 검증 요청 (Promise 반환, 부수효과 없음)
//   ctx.requestHint()       : 서버에 힌트 요청 (Promise 반환, 부수효과 없음)
//   ctx.finish(result)      : 문제 하나 종료 → 결과 누적 (주관식은 인라인 정답 확인, 객관식은 바로 결과 화면)
//   ctx.proceedAfterResult() : (주관식) 인라인 정답 확인 패널의 버튼 → 다음 문제 또는 최종 결과 화면
//   ctx.startBonus()        : 결과 화면의 보너스 버튼 → 보너스 문제 조회 → 문제 화면(블루 테마)
//   ctx.retry()             : 문제 조회 재시도
import { escapeHtml, todayLabel, showToast } from "./utils.js";
import { shareResult, prefetchShareLink, needsReturnToUnlock } from "./share.js";
import {
  attachQuizBannerAd,
  attachResultBannerAd,
  preloadQuizBannerAd,
} from "./ads.js";
import { saveHintProgress } from "./storage.js";
import { playWrongEffect, playResultConfetti } from "./effects.js";
import { requestReviewOncePerSession } from "./review.js";
import { icon } from "./icons.js";

// 힌트 사용 횟수를 아이콘 캡션 한 줄로 요약해요. 정답/오답을 먼저 나눠야, 오답인데
// 힌트를 안 썼을 때 "힌트 없이 한 번에!"로 잘못 보이는 걸 막을 수 있어요(제출은 1회뿐이라
// 오답도 hintLevel === 0일 수 있어요).
function statCaption(r) {
  if (!r.correct) {
    const hint = r.hintLevel > 0 ? `${icon.bulb()} 힌트 ${r.hintLevel}개 · ` : "";
    return `<p class="card-stats card-stats-fail">${hint}아쉽게 놓쳤어요</p>`;
  }
  if (r.hintLevel > 0) {
    return `<p class="card-stats">${icon.bulb()} 힌트 ${r.hintLevel}개</p>`;
  }
  return `<p class="card-stats">${icon.sparkle()} 힌트 없이 한 번에 성공!</p>`;
}

// 문제 하나의 결과 카드예요. 문제 화면의 인라인 정답 확인과 최종 결과 화면에서 완전히 동일하게 써요.
// showStats: 힌트·오답 캡션 표시 여부(객관식은 힌트/재도전 개념이 없어서 꺼둬요).
function resultCard(r, { label, showStats = false } = {}) {
  return `
    <div class="card">
      <div class="quiz-result-head">
        <span class="quiz-result-badge ${r.correct ? "badge-ok" : "badge-fail"}">${r.correct ? "정답" : "오답"}</span>
        ${label ? `<span class="card-label">${escapeHtml(label)}</span>` : ""}
      </div>
      <p class="card-question">${escapeHtml(r.question)}</p>
      <p class="card-answer">${escapeHtml(r.answer)}</p>
      <p class="card-explain">${escapeHtml(r.explanation)}</p>
      ${showStats ? statCaption(r) : ""}
    </div>`;
}

// ---------- 시작 화면 ----------

export function renderStart(ctx) {
  const { root, state, SUBJECTIVE_QUIZ_COUNT } = ctx;
  const streak = state.stats?.streak ?? 0;
  // 이번 세션에 이미 오늘 몫(주관식 2문제 또는 객관식 1문제)을 다 풀었으면 새로 시작하지 않고 결과로 바로 보내요.
  const requiredCount = state.mode === "subjective" ? SUBJECTIVE_QUIZ_COUNT : 1;
  const hasResultToday = state.mode != null && state.quizResults.length >= requiredCount;
  // 문제 화면 배너를 시작 화면에서부터 미리 불러둬요 - 문제 화면 도착 시점엔 이미 로드(중)라
  // 처음 진입할 때부터 훨씬 빨리(또는 바로) 보여요. 다만 오늘 몫을 이미 다 푼 사용자는 문제
  // 화면에 다시 갈 일이 없어서(결과 화면으로 바로 가요) 요청만 낭비되니 미리 불러두지 않아요.
  if (!hasResultToday) preloadQuizBannerAd();
  root.innerHTML = `
    <div class="screen">
      <header class="top">
        <p class="date">${todayLabel()}</p>
        <h1 class="title">오늘의<br />개그</h1>
        <p class="subtitle">문제가 준비되었어요,<br />오늘도 맞혀볼까요?</p>
      </header>
      <div class="hero">
        <div class="hero-circle">${icon.bulb(76)}</div>
      </div>
      <div class="hero-bottom">
        ${streak > 0 ? `<div class="chip chip-streak">${icon.fire()} ${streak}문제 연속 정답</div>` : ""}
        <button class="btn btn-primary" id="cta">${hasResultToday ? "결과 보러 가기" : "문제 풀러 가기"}</button>
      </div>
    </div>
  `;
  document.getElementById("cta").addEventListener("click", () => {
    if (hasResultToday) ctx.go("result");
    else ctx.login();
  });
}

// ---------- 유형 선택 화면 ----------

export function renderMode(ctx) {
  const { root } = ctx;
  root.innerHTML = `
    <div class="screen">
      <header class="nav">
        <span class="nav-label">${todayLabel()}의 문제</span>
      </header>
      <h2 class="heading">어떻게 풀어볼까요?</h2>
      <p class="desc">오늘 문제를 푸는 방식을 골라주세요</p>
      <div class="mode-cards">
        <button class="mode-card" data-mode="subjective">
          <span class="mode-emoji">${icon.pencil(34)}</span>
          <span class="mode-name">주관식</span>
          <span class="mode-desc">정답을 직접 입력해요<br />힌트 1번, 기회 3번</span>
          <span class="mode-tag">도전!</span>
        </button>
        <button class="mode-card" data-mode="objective">
          <span class="mode-emoji">${icon.pointer(34)}</span>
          <span class="mode-name">객관식</span>
          <span class="mode-desc">보기 4개 중에 골라요<br />기회는 단 1번</span>
          <span class="mode-tag mode-tag-grey">가볍게</span>
        </button>
      </div>
    </div>
  `;
  root.querySelectorAll(".mode-card").forEach((card) => {
    card.addEventListener("click", () => ctx.selectMode(card.dataset.mode));
  });
}

// ---------- 로딩 화면 ----------

export function renderLoading(ctx) {
  const message = ctx.state.loadingMessage || "불러오고 있어요";
  ctx.root.innerHTML = `
    <div class="screen screen-center">
      <div class="loader"></div>
      <p class="center-text">${escapeHtml(message)}</p>
    </div>
  `;
}

// ---------- 에러 화면 ----------

export function renderError(ctx) {
  const title =
    ctx.state.retryAction === "login" || ctx.state.retryAction === "bootstrap"
      ? "오늘의 문제를 준비하지 못했어요"
      : "문제를 불러오지 못했어요";
  ctx.root.innerHTML = `
    <div class="screen screen-center">
      <div class="center-emoji">${icon.cry(56)}</div>
      <p class="center-title">${escapeHtml(title)}</p>
      <p class="center-desc">${escapeHtml(ctx.state.error ?? "")}</p>
      <button class="btn btn-primary btn-narrow" id="retry">다시 시도</button>
    </div>
  `;
  document.getElementById("retry").addEventListener("click", () => ctx.retry());
}

// ---------- 문제 화면 (유형에 따라 분기) ----------

export function renderQuiz(ctx) {
  // 보너스는 mode와 무관하게 항상 주관식 화면(블루 테마)으로 보여줘요.
  if (ctx.state.isBonus || ctx.state.mode === "subjective") renderSubjective(ctx);
  else renderObjective(ctx);
}

// 보너스는 전용 문구를, 주관식은 "N/전체" 진행도를, 객관식은 기존 문구를 보여줘요.
function quizHeader(ctx) {
  const { state, SUBJECTIVE_QUIZ_COUNT } = ctx;
  const label = state.isBonus
    ? `${todayLabel()} 보너스 문제`
    : state.mode === "subjective"
      ? `${todayLabel()} 문제(${state.quizIndex}/${SUBJECTIVE_QUIZ_COUNT})`
      : `${todayLabel()}의 문제`;
  return `
    <header class="nav">
      <span class="nav-label">${label}</span>
    </header>
    <p class="q-label">Q.</p>
    <h2 class="question" id="question"></h2>
  `;
}

// 주관식: 서버가 준 tiles(12개) 중에서 골라 정답을 완성해요. 힌트는 오답 타일을 하나씩 지워줘요.
// 도전 기회는 1회 - "확인"을 누르면 그 즉시 결과가 나와요(재도전 없음).
// 정답이 확정되면(state.result) 타일 UI 대신 정답 확인 패널(정답 여부/정답/해설)을 같은 화면에 보여줘요.
function renderSubjective(ctx) {
  const { root, state, SUBJECTIVE_QUIZ_COUNT } = ctx;
  const quiz = state.quiz;
  const result = state.result;
  const tiles = quiz.tiles ?? [];
  // blank는 "oooxooo"처럼 글자 칸을 나타내는 문자열이에요. 'x'는 공백, 그 외(주로 'o')는 글자 칸이에요.
  // quiz.size는 서버 기준 "공백 포함" 총 글자수라 빈칸 개수와 다를 수 있어서, 실제 채워야 할 타일 개수는
  // 항상 blank에서 직접 센 글자 칸 수를 써요(타일은 공백 자리를 안 주니까 이 값과 정확히 맞아야 해요).
  const slots = [...(quiz.blank ?? "")].map((ch) => (ch === "x" ? "space" : "char"));
  const letterCount = slots.filter((s) => s === "char").length;
  const selected = state.selectedTiles;
  // 정답 패널이 처음 그려질 때만 이펙트를 재생해요(이 화면은 innerHTML로 계속 다시 그려지므로,
  // 한 번 재생했다는 표시(result.fxPlayed)를 남겨서 재렌더링 때 반복되지 않게 해요).
  const fxFresh = Boolean(result) && !result.fxPlayed;
  const popAnswer = fxFresh && result.correct;
  const shakeAnswer = fxFresh && !result.correct; // 오답이면 글자 칸이 좌우로 흔들려요.

  // slots(char/space)를 순회하며 글자 칸을 만들어요. ci: 공백을 뺀 글자 순번 - selected[ci]가 그 칸을 채운 타일의 인덱스예요.
  let charIdx = 0;
  const boxes = slots
    .map((slot, i) => {
      if (slot === "space") return `<div class="box-gap"></div>`;
      const ci = charIdx++;
      if (result) {
        // 정답이 확정됐으면 글자 칸을 정답으로 채워요. result.answer는 blank와 같은 길이(공백 포함)예요.
        const answerChar = [...result.answer][i] ?? "";
        const cls = result.correct ? "box box-revealed" : "box box-revealed-fail";
        // 정답이면 글자 칸이 왼쪽부터 차례로 튀어요(--i = 몇 번째 글자 칸인지, 딜레이 계산용).
        if (popAnswer) return `<div class="${cls} fx-pop" style="--i:${ci}">${escapeHtml(answerChar)}</div>`;
        // 오답이면 모든 글자 칸이 한꺼번에 좌우로 흔들려요(error 햅틱과 같은 순간).
        if (shakeAnswer) return `<div class="${cls} fx-wrong">${escapeHtml(answerChar)}</div>`;
        return `<div class="${cls}">${escapeHtml(answerChar)}</div>`;
      }
      const tileIndex = selected[ci];
      const filled = tileIndex != null;
      return `<div class="box ${filled ? "box-typed" : ""}">${filled ? escapeHtml(tiles[tileIndex]) : ""}</div>`;
    })
    .join("");

  // 힌트는 문제당 1번뿐이에요. 한 번이라도 썼으면(재접속 등으로 서버 기준 2번 쓴 경우 포함) 모두 사용한 상태예요.
  const hintButton =
    state.hintLevel === 0
      ? `<button class="hint-btn" id="hint">${icon.bulb()} 힌트 보기 (1번 남음)</button>`
      : `<p class="hint-done">힌트를 모두 사용했어요</p>`;

  // 타일 하나하나가 버튼이에요. 이미 고른 타일(box에 들어간 것)이거나 힌트로 제외된 타일은 disabled 처리해요.
  const tileButtons = tiles
    .map((t, i) => {
      const used = selected.includes(i);
      const excluded = state.excludedTiles.includes(i);
      const cls = used ? "tile tile-used" : excluded ? "tile tile-excluded" : "tile";
      return `<button class="${cls}" data-index="${i}" ${used || excluded ? "disabled" : ""}>${escapeHtml(t)}</button>`;
    })
    .join("");

  const allFilled = selected.length === letterCount;

  // 정답이 확정되지 않았으면 타일 선택 UI를, 확정됐으면 정답 확인 패널(결과 화면과 동일한 카드)만 보여줘요.
  const answerCard = result
    ? resultCard(
        {
          question: quiz.question,
          correct: result.correct,
          answer: result.answer,
          explanation: result.explanation,
          hintLevel: state.hintLevel,
        },
        { showStats: true },
      )
    : "";
  const bottomHtml = result
    ? `
      ${answerCard}
      <div class="spacer"></div>
      <button class="btn btn-primary" id="proceed">
        ${!state.isBonus && state.quizIndex < SUBJECTIVE_QUIZ_COUNT ? "다음 문제 풀기" : "결과 보기"}
      </button>
      <div class="ad-banner" id="quiz-banner"></div>`
    : `
      ${hintButton}
      <div class="tiles">${tileButtons}</div>
      <div class="tile-actions">
        <button class="btn btn-weak btn-backspace" id="backspace" ${selected.length === 0 ? "disabled" : ""}>지우기</button>
        <button class="btn btn-primary" id="submit" ${allFilled ? "" : "disabled"}>확인</button>
      </div>
      <div class="ad-banner" id="quiz-banner"></div>`;

  root.innerHTML = `
    <div class="screen screen-quiz ${state.isBonus ? "theme-bonus" : ""}">
      ${quizHeader(ctx)}
      <div class="boxes">${boxes}</div>
      ${bottomHtml}
    </div>
  `;
  document.getElementById("question").textContent = quiz.question;
  attachQuizBannerAd("quiz-banner");

  // 정답이면 글자 칸 팝(위 popAnswer가 CSS 클래스로 처리)만 있고 햅틱은 없어요.
  // 오답이면 error 햅틱만 줘요(화면 효과 없음).
  if (fxFresh) {
    result.fxPlayed = true;
    if (!result.correct) playWrongEffect();
  }

  // 정답 확인 패널이 떠 있으면 "다음 문제 풀기"/"결과 보기" 버튼만 연결하고 끝내요.
  if (result) {
    document.getElementById("proceed").addEventListener("click", () => ctx.proceedAfterResult());
    return;
  }

  root.querySelectorAll(".tile").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled || state.selectedTiles.length >= letterCount) return;
      state.selectedTiles.push(Number(btn.dataset.index));
      ctx.rerender();
    });
  });

  document.getElementById("backspace").addEventListener("click", () => {
    state.selectedTiles.pop();
    ctx.rerender();
  });

  let submitting = false;
  document.getElementById("submit").addEventListener("click", async () => {
    if (submitting || state.selectedTiles.length !== letterCount) return;
    submitting = true;
    const submitBtn = document.getElementById("submit");
    submitBtn.disabled = true;
    submitBtn.textContent = "확인 중";
    document.getElementById("backspace").disabled = true;
    root.querySelectorAll(".tile").forEach((btn) => (btn.disabled = true));
    const answer = state.selectedTiles.map((i) => tiles[i]).join("");
    let res;
    try {
      res = await ctx.checkAnswer(answer);
    } catch {
      submitting = false;
      ctx.rerender(); // 실패했으니 원래 상태(타일 다시 선택 가능)로 되돌려요.
      showToast("잠시 후 다시 시도해 주세요");
      return;
    }
    ctx.finish(res);
  });

  const hintBtn = document.getElementById("hint");
  if (hintBtn) {
    hintBtn.addEventListener("click", async () => {
      if (hintBtn.disabled) return;
      hintBtn.disabled = true;
      const originalHtml = hintBtn.innerHTML;
      hintBtn.textContent = "불러오는 중...";
      try {
        const hint = await ctx.requestHint();
        state.excludedTiles.push(...hint.excludedIndices);
        state.hintLevel = hint.hintNumber;
        saveHintProgress(state.anonKeyHash, quiz.quizId, state.hintLevel, state.excludedTiles);
        ctx.rerender();
      } catch (e) {
        if (e.code === "ALL_HINTS_USED") {
          // 재접속 등으로 이 문제의 힌트를 이전에 이미 다 썼는데 로컬 hintLevel은 0으로
          // 리셋돼있던 경우예요 - 서버 기준으로 맞춰서 "모두 사용했어요" 상태로 보여줘요.
          state.hintLevel = 2;
          ctx.rerender();
          return;
        }
        hintBtn.disabled = false;
        hintBtn.innerHTML = originalHtml;
        showToast(e.message);
      }
    });
  }
}

// 객관식: 서버가 준 choices 중 선택, 서버에 정답 검증 (1회, 하루 1문제)
function renderObjective(ctx) {
  const { root, state } = ctx;
  const quiz = state.quiz;
  const choices = quiz.choices ?? [];
  root.innerHTML = `
    <div class="screen screen-quiz">
      ${quizHeader(ctx)}
      <div class="choices">
        ${choices
          .map(
            (c, i) =>
              `<button class="choice" data-value="${escapeHtml(c)}">
                <span class="choice-num">${i + 1}</span>${escapeHtml(c)}
              </button>`
          )
          .join("")}
      </div>
      <p class="attempts">기회는 1번이에요. 신중하게 골라주세요</p>
      <div class="ad-banner" id="quiz-banner"></div>
    </div>
  `;
  document.getElementById("question").textContent = quiz.question;
  attachQuizBannerAd("quiz-banner");

  let submitting = false;
  root.querySelectorAll(".choice").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (submitting) return;
      submitting = true;
      root.querySelectorAll(".choice").forEach((b) => (b.disabled = true));
      try {
        const res = await ctx.checkAnswer(btn.dataset.value);
        ctx.finish(res);
      } catch {
        submitting = false;
        root.querySelectorAll(".choice").forEach((b) => (b.disabled = false));
        showToast("잠시 후 다시 시도해 주세요");
      }
    });
  });
}

// 스트릭 카드 - 0/1/2+ 구간마다 톤과 문구가 달라요(0인데 "행진 중"이라고 하면 어색해서요).
function streakCard(streak) {
  if (streak === 0) {
    return `
      <div class="card card-streak streak-neutral">
        <span class="streak-icon">${icon.refresh(30)}</span>
        <div>
          <p class="streak-title">아쉽게 놓쳤네요!</p>
          <p class="streak-desc">다음 문제에서 다시 시작해볼까요?</p>
        </div>
      </div>`;
  }
  if (streak === 1) {
    return `
      <div class="card card-streak streak-start">
        <span class="streak-icon">${icon.checkCircle(30)}</span>
        <div>
          <p class="streak-title">한 문제 맞혔어요!</p>
          <p class="streak-desc">내일도 도전해보세요</p>
        </div>
      </div>`;
  }
  return `
    <div class="card card-streak">
      <span class="streak-icon">${icon.fire(30)}</span>
      <div>
        <p class="streak-title">${streak}문제 연속 정답!</p>
        <p class="streak-desc">정답 행진을 이어가고 있어요</p>
      </div>
    </div>`;
}

// ---------- 결과 화면 (최종 결과 - 문제별 결과를 모두 나열해요) ----------

export function renderResult(ctx) {
  const { root, state } = ctx;
  const results = state.quizResults ?? [];
  const streak = state.stats?.streak ?? 0;

  // 배너 광고는 첫 번째 문제 카드(문제 1)와 그다음 카드(문제 2) 사이에 들어가요.
  const resultBanner = `<div class="ad-banner" id="result-banner"></div>`;
  const quizCards = results
    .map(
      (r, i) =>
        resultCard(r, {
          label: results.length > 1 ? `문제 ${i + 1}` : null,
          showStats: state.mode === "subjective",
        }) + (i === 0 ? resultBanner : ""),
    )
    .join("");

  // 보너스는 오늘 점수와 무관해요 - 아직 안 풀었으면 버튼을, 풀었으면 결과 카드를 보여줘요.
  // 문제 화면(블루 테마)과 색을 맞추려고 theme-bonus로 감싸요.
  const bonusSection = `
    <div class="theme-bonus">
      ${
        state.bonusResult
          ? resultCard(state.bonusResult, { label: "보너스", showStats: true })
          : `<div class="bonus-card">
              <div class="bonus-ribbon">+1 문제</div>
              <span class="bonus-gift">${icon.gift(38)}</span>
              <p class="bonus-title">문제 하나 더 풀어볼까요?</p>
              <p class="bonus-desc">${state.sharedForBonus ? "공유 완료" : needsReturnToUnlock() ? "공유하고 앱으로 돌아오면 열려요" : "친구에게 공유하면 열려요"} · 오늘 점수엔 영향 없어요</p>
              <button class="bonus-cta" id="bonus">${state.sharedForBonus ? "보러 가기 ▶" : "친구에게 공유하고 도전 ▶"}</button>
            </div>`
      }
    </div>`;

  root.innerHTML = `
    <div class="screen screen-result">
      <div class="result-scroll">
        <div class="result-head">
          <div class="result-icon result-icon-ok">${icon.check(40)}</div>
          <h2 class="result-title">오늘의 문제를 다 풀었어요!</h2>
          <div class="stamp-done">${icon.check(14)} 오늘 완료</div>
        </div>
        ${quizCards}
        ${streakCard(streak)}
        ${bonusSection}
      </div>
      <div class="result-actions">
        <button class="btn btn-primary" id="share">친구에게 공유하기</button>
        <button class="btn btn-weak" id="home">처음으로</button>
      </div>
    </div>
  `;

  attachResultBannerAd("result-banner");
  // 최종 결과 화면에 새로 들어왔을 때(문제를 다 풀고 넘어온 경우뿐 아니라, 초기화면의 "결과 보러
  // 가기"로 다시 들어온 경우도 포함) 한 번만 컨페티를 떨어뜨려요. app.js의 go()가 resultFxPending를
  // 세팅해요. 정답/오답 여부와 상관없이 재생해요. 결과 데이터가 아직 안 채워진 상태(재접속 직후
  // refreshReview 대기 중)면 표시를 남겨두고, 데이터가 오면 다시 그려질 때 재생해요.
  if (state.resultFxPending && results.length > 0) {
    state.resultFxPending = false;
    playResultConfetti();
  }
  // 결과 화면이 보이면 앱 세션당 한 번, 지연 없이 바로 리뷰를 요청해요(서버 응답과 무관).
  if (results.length > 0) requestReviewOncePerSession(state);
  prefetchShareLink(); // 공유 버튼을 눌렀을 때 바로 공유 시트를 띄울 수 있게 링크를 미리 받아요.
  document.getElementById("home").addEventListener("click", () => ctx.go("start"));
  // 토스 share()를 쓴 경우(navigator.share가 없는 환경)는 사용자가 다른 앱에 갔다 돌아왔을 때 공유로 인정돼요.
  // 앱으로 돌아온 직후에 불러져서, 이때 띄운 토스트는 공유 시트에 가려지지 않아요.
  // 보너스 카드도 화면 안으로 끌어와 한 번 반짝여서 토스트를 놓쳐도 눈에 들어오게 해요.
  const onLateShared = () => {
    if (state.bonusResult) {
      showToast("공유했어요");
      return;
    }
    showToast("공유 확인! 보너스 문제가 열렸어요");
    if (state.screen !== "result") return;
    ctx.rerender();
    const card = document.querySelector(".bonus-card");
    card?.scrollIntoView({ behavior: "smooth", block: "center" });
    card?.classList.add("bonus-unlocked");
  };
  document.getElementById("share").addEventListener("click", async () => {
    try {
      const method = await shareResult(state, { onShared: onLateShared });
      if (method === "cancelled" || method === "opened") return; // 아직 공유가 확인되지 않았어요.
      const done = method === "shared" ? "공유했어요" : "공유 문구를 복사했어요";
      // 보너스를 아직 안 풀었으면 이 공유로 보너스 문제가 열렸다는 걸 같이 알려줘요.
      showToast(state.bonusResult ? done : `${done} · 보너스 문제가 열렸어요`);
      if (!state.bonusResult) ctx.rerender(); // 보너스 버튼 문구를 "보러 가기"로 바꿔요.
    } catch {
      showToast("공유에 실패했어요");
    }
  });
  const bonusBtn = document.getElementById("bonus");
  if (bonusBtn) {
    // 보너스 문제의 조건은 결과 공유예요 - 아직 공유 전이면 공유부터 하고(shareResult가 성공하면
    // state.sharedForBonus가 켜져요), 이미 공유했으면(위 공유 버튼 포함) 바로 보너스 문제로 넘어가요.
    bonusBtn.addEventListener("click", async () => {
      if (bonusBtn.disabled) return;
      bonusBtn.disabled = true;
      const originalText = bonusBtn.textContent;
      if (!state.sharedForBonus) {
        bonusBtn.textContent = "공유하는 중...";
        const restore = () => {
          bonusBtn.disabled = false;
          bonusBtn.textContent = originalText;
        };
        // 토스 share()를 쓴 환경은 다른 앱에 갔다 돌아온 게 확인되는 순간 바로 보너스 문제로 넘어가요.
        // 로딩이 끝나 문제 화면이 떠도 토스트는 남아 있어서, 왜 이 화면이 열렸는지 알려줘요.
        const goBonusWhenShared = () => {
          if (state.screen !== "result" || state.bonusResult) return;
          showToast("공유 확인! 보너스 문제가 열렸어요");
          ctx.startBonus();
        };
        try {
          const method = await shareResult(state, { onShared: goBonusWhenShared });
          if (method === "cancelled" || method === "opened") {
            restore();
            // 시트를 닫은 경우만 알려요. 시트가 열려 있는 동안(opened)의 토스트는 시트에 가려져요.
            if (method === "cancelled") showToast("공유를 마치면 보너스 문제가 열려요");
            return;
          }
        } catch {
          restore();
          showToast("공유에 실패했어요");
          return;
        }
      }
      ctx.startBonus();
    });
  }
}
