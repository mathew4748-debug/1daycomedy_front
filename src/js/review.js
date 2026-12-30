// 앱인토스 리뷰 요청 (Review.request)
//
// 서버 응답(reviewReq 등)과 무관하게, 결과 화면이 보이면 앱 세션당 한 번만 요청해요.
// 같은 세션에서 반복 호출하지 말라는 가이드 때문에 state.reviewRequested 메모리 플래그로 막아요.
// 실제로 화면을 띄울지는 앱인토스가 정책(이미 리뷰한 사용자, 피로도 등)으로 결정해요.
import { Review } from "@apps-in-toss/web-framework";

function requestReview() {
  try {
    // 5.253.0 미만 토스 앱이거나 브릿지가 없는 환경이면 건너뛰어요.
    if (!Review.request.isSupported()) return;
    Review.request()?.catch?.(() => {}); // 실패해도 사용자에게 보일 건 없어요.
  } catch {
    // 리뷰 요청은 부가 기능이라 예외가 나도 무시해요.
  }
}

// 결과 화면을 그릴 때마다 불러도 돼요 - 세션당 딱 한 번, 지연 없이 바로 요청해요.
export function requestReviewOncePerSession(state) {
  if (state.reviewRequested) return;
  state.reviewRequested = true;
  requestReview();
}
