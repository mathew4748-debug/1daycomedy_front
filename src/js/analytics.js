// 앱인토스 콘솔 '분석 > 이벤트'로 보내는 이벤트 로깅 모음
// 콘솔 '핵심 지표 > 전환 지표'에 등록할 때 아래 log_name을 그대로 선택하면 돼요.
//
//   대표 전환  quiz_submit   문제 1개를 제출했을 때(정답/오답 모두, 보너스 포함)
//   보조 전환  share_result  결과 공유를 마쳤을 때(공유 시트 또는 클립보드 복사, 보너스 문제 진입 조건)
//
// 로깅은 어디까지나 부가 기능이라 실패해도 앱 흐름을 막지 않아요(예외를 밖으로 던지지 않아요).
// 개인정보는 보내지 않아요 - 사용자 식별용 anonymous_key는 SDK가 알아서 포함해요.
import { Analytics } from "@apps-in-toss/web-framework";

const EVENT = {
  QUIZ_SUBMIT: "quiz_submit",
  SHARE_RESULT: "share_result",
};

function track(logName, params) {
  try {
    const pending = Analytics.log({ log_name: logName, log_type: "event", params });
    pending?.catch?.(() => {});
  } catch {
    // 브릿지가 없는 환경(일반 브라우저 등)이거나 미지원 앱 버전이면 조용히 넘어가요.
  }
}

// 대표 전환: 문제 풀이 수
// - quizType: 'subjective' | 'objective' | 'bonus'
// - slot: 주관식은 오늘의 몇 번째 문제인지(1, 2), 객관식은 1, 보너스는 'bonus'
export function trackQuizSubmit({ quizId, quizType, slot, correct, hintCount }) {
  track(EVENT.QUIZ_SUBMIT, {
    quiz_id: quizId,
    quiz_type: quizType,
    slot,
    is_correct: correct,
    hint_count: hintCount,
  });
}

// 배너 광고 단계 로그 - 콘솔의 배너 요청/노출 수치와 나란히 놓고 어느 단계에서 새는지 보려는 용도예요.
//   banner_attach        attachBanner를 실제로 호출했을 때(= 광고 요청 시도). attempt = 몇 번째 시도인지
//   banner_rendered      광고가 렌더링됐을 때
//   banner_impression    광고 노출 이벤트(SDK onAdImpression)
//   banner_viewable      화면에 실제로 보여서 노출이 기록됐을 때(SDK onAdViewable)
//   banner_no_fill       채울 광고가 없을 때
//   banner_render_failed 렌더링 실패
//   banner_attach_error  attachBanner 호출 자체가 예외를 던졌을 때
// - placement: 'quiz'(문제 화면) | 'result'(결과 화면)
export function trackBanner(stage, placement, extra = {}) {
  track(`banner_${stage}`, { placement, ...extra });
}

// 보조 전환: 결과 공유하기
// - method: 'shared'(공유 시트) | 'copied'(클립보드 복사로 대체됨)
export function trackShare(method) {
  track(EVENT.SHARE_RESULT, { method });
}
