// 워들식 결과 공유
// 정답·해설은 절대 참조하지 않고, 스트릭·힌트·오답 횟수와 딥링크만 공유해요.
import { share, getTossShareLink } from "@apps-in-toss/web-framework";
import { todayLabel } from "./utils.js";
import { trackShare } from "./analytics.js";

const APP_DEEPLINK = "intoss://1daycomedy";

// 결과 상태를 한 줄 설명으로 요약해요. 실패면 null을 반환해요.
// 주관식은 하루 2문제를 모두 맞혀야 성공으로 보고, 하나라도 틀리면 실패로 봐요.
export function summarizeResult(state) {
  const results = state.quizResults ?? [];
  if (state.mode === "objective") {
    return results[0]?.correct ? { success: true, line: "한 번에 성공!" } : { success: false };
  }
  if (results.length === 0 || !results.every((r) => r.correct)) {
    return { success: false };
  }
  const totalHints = results.reduce((sum, r) => sum + r.hintLevel, 0);
  const line = totalHints > 0 ? `힌트 ${totalHints}개` : "힌트 없이 한 번에 성공!";
  return { success: true, line };
}

export function buildShareText(state) {
  const { success, line } = summarizeResult(state);
  const streak = state.stats?.streak ?? 0;
  const lines = [`오늘의 개그 · ${todayLabel()}`];
  if (success) {
    if (streak > 0) lines.push(`🔥 ${streak}일 연속 정답 중`);
    lines.push(line);
    lines.push("");
    lines.push("여러분도 도전해봐요 🔥");
  } else {
    lines.push("😅 오늘은 아쉽게 놓쳤어요");
    lines.push("그래도 내일 다시 도전!");
    lines.push("");
    lines.push("여러분은 맞힐 수 있나요? 👀");
  }
  return lines.join("\n");
}

// 토스 공유 링크는 미리 받아 둬요. navigator.share는 클릭 직후에 불러야 해서(사용자 동작 인정),
// 클릭한 뒤에 링크를 기다리면 NotAllowedError가 날 수 있어요. 실패하면 캐시를 비워 다음에 다시 시도해요.
let shareLink = null;
let shareLinkPromise = null;
export function prefetchShareLink() {
  if (!shareLinkPromise) {
    shareLinkPromise = (async () => getTossShareLink(APP_DEEPLINK))().then(
      (link) => (shareLink = link),
      () => {
        shareLinkPromise = null;
        return null;
      },
    );
  }
  return shareLinkPromise;
}

// 토스 share()는 시트가 열리기만 해도 resolve돼서 취소와 공유를 구분할 수 없어요(Android 웹뷰처럼
// navigator.share가 없는 환경). 대신 "공유 후 앱이 백그라운드로 갔다가(hidden) 돌아왔는지(visible)"로
// 판단해요 - 시트만 열었다 닫으면 hidden이 안 오고, 카카오톡 등 다른 앱으로 이동하면 와요.
// 웹뷰가 이 이벤트를 실제로 보내는지는 환경마다 달라서 QR 테스트로 확인이 필요해요.
let stopVisibilityWatch = null;
function watchReturnFromShare(onReturned) {
  stopVisibilityWatch?.(); // 이전 감시가 남아 있으면 정리해요.
  let wentHidden = false;
  const onChange = () => {
    if (document.visibilityState === "hidden") {
      wentHidden = true;
    } else if (wentHidden) {
      stop();
      onReturned();
    }
  };
  const stop = () => {
    document.removeEventListener("visibilitychange", onChange);
    if (stopVisibilityWatch === stop) stopVisibilityWatch = null;
  };
  document.addEventListener("visibilitychange", onChange);
  stopVisibilityWatch = stop;
}

// 공유 시트에서 다른 앱으로 갔다 "돌아와야" 공유로 인정되는 환경인지(= navigator.share가 없는 환경,
// 주로 Android 웹뷰). 이 경우 시트 위에는 안내를 못 띄워서, 공유하기 전에 문구로 미리 알려줘요.
export function needsReturnToUnlock() {
  return typeof navigator.share !== "function";
}

// 공유 시트를 열어요. 반환값: 'shared' | 'copied' | 'cancelled' | 'opened'
// - navigator.share가 있으면 그걸 써요. 시트를 닫으면 AbortError가 와서 취소를 구분할 수 있어요.
//   취소는 공유로 인정하지 않아요. resolve는 "공유 대상을 골랐다"까지고, 실제 전송 여부는 알 수 없어요.
// - navigator.share가 없거나 취소가 아닌 이유로 실패하면 토스 share()를 써요. 이때는 시트를 열었다는
//   것만 알 수 있어서 'opened'를 돌려주고, 사용자가 다른 앱으로 갔다 돌아오면 그때 공유로 인정하고
//   onShared()를 불러요(그 전까지 sharedForBonus는 켜지지 않아요).
// - 그것도 안 되는 환경(로컬 브라우저 등)이면 클립보드 복사로 대신해요.
export async function shareResult(state, { onShared } = {}) {
  const text = buildShareText(state);
  const done = (method) => {
    state.sharedForBonus = true; // 보너스 문제 진입 조건(결과 공유)을 채웠어요.
    trackShare(method);
    return method;
  };
  try {
    const link = shareLink ?? (await getTossShareLink(APP_DEEPLINK));
    const message = `${text}\n ${link}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: message });
        return done("shared");
      } catch (e) {
        if (e?.name === "AbortError") return "cancelled";
      }
    }
    watchReturnFromShare(() => {
      done("shared");
      onShared?.();
    });
    await share({ message });
    return "opened";
  } catch {
    stopVisibilityWatch?.();
    await navigator.clipboard.writeText(text);
    return done("copied"); // 클립보드 복사로 대신한 경우도 공유로 인정해요.
  }
}
