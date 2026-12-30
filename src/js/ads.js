// 광고 연동 래퍼
// 로컬 브라우저나 광고 그룹 ID가 없는 환경에서는 조용히 통과해서 핵심 흐름을 막지 않아요.
import { TossAds } from "@apps-in-toss/web-framework";
import { trackBanner } from "./analytics.js";

const QUIZ_BANNER_AD_GROUP_ID = import.meta.env.VITE_QUIZ_BANNER_AD_GROUP_ID;
const RESULT_BANNER_AD_GROUP_ID = import.meta.env.VITE_RESULT_BANNER_AD_GROUP_ID;

function isBridgeSupported(bridge) {
  try {
    return bridge.isSupported?.() === true;
  } catch {
    return false;
  }
}

// 배너가 왜 안 뜨는지 원인을 알 수 있도록 실패 경로마다 console.warn을 남겨요. QR 테스트 중엔 원격 디버깅(Android는
// chrome://inspect, iOS는 Safari 개발자용 메뉴)으로 이 로그를 그대로 볼 수 있어요.
function warnAd(adGroupId, message, detail) {
  console.warn(`[ads] ${message} (adGroupId: ${adGroupId ?? "없음"})`, detail ?? "");
}

// ---------- 배너 광고 ----------
// 화면은 매번 innerHTML을 통째로 갈아끼우는 방식이라(타일 선택, 힌트 사용 등 사소한 상호작용도
// 문제 화면 전체를 다시 그려요), 배너 컨테이너 자체는 그때마다 새로 생겨요. 하지만 실제로 붙인
// 배너(TossAds.attachBanner가 만든 DOM)까지 매번 destroy 후 재부착하면, 배너가 "항상 떠 있는
// 것"이 아니라 상호작용할 때마다 사라졌다 다시 로드되는 것처럼 보여요. 그래서 실제 배너 DOM은
// innerHTML 밖에서 kind별로 계속 들고 있다가, 매 렌더마다 그 자리(placeholder, id로 찾음)로
// 옮겨 붙이기만 해요. 화면을 완전히 벗어날 때만(pruneBannerAds) 진짜로 destroy해요.
const banners = {}; // kind -> { el, adGroupId, destroy }
const bannerAttachInFlight = {}; // kind -> 진행 중인 attach Promise (동시 호출 중복 방지)

// TossAds.initialize()는 완전히 비동기예요 - 내부적으로 외부 광고 SDK 스크립트를 네트워크로
// 받아온 뒤에야 완료돼요. attachBanner()는 반대로 완전히 동기라, 이 완료를 기다리지 않고 바로
// attachBanner를 부르면 SDK가 아직 안 실린 상태라 매번 실패해요 - JS는 싱글 스레드라 같은 동기
// 실행 흐름 안에서는 네트워크 로드가 절대 끼어들 수 없어서, 이건 "가끔 지는 레이스"가 아니라
// 세션의 첫 attach 시도는 항상 지는 레이스예요. 그래서 attachBanner를 부르기 전에 반드시 이
// Promise가 끝나길 기다려요.
let sdkInitPromise = null;
function ensureBannerSdkReady() {
  if (sdkInitPromise) return sdkInitPromise;
  sdkInitPromise = new Promise((resolve) => {
    if (!isBridgeSupported(TossAds.initialize)) {
      resolve(false);
      return;
    }
    try {
      TossAds.initialize({
        callbacks: {
          onInitialized: () => resolve(true),
          onInitializationFailed: (error) => {
            warnAd(undefined, "배너 SDK 초기화 실패", error);
            resolve(false);
          },
        },
      });
    } catch (error) {
      warnAd(undefined, "배너 SDK 초기화 호출 자체가 예외를 던졌어요", error);
      resolve(false);
    }
  }).then((ok) => {
    // 실패했으면 다음 attach 시도 때 initialize()를 다시 걸어볼 수 있게 캐시를 비워요.
    if (!ok) sdkInitPromise = null;
    return ok;
  });
  return sdkInitPromise;
}

function destroyBannerKind(kind) {
  const banner = banners[kind];
  if (!banner) return;
  try {
    banner.destroy?.();
  } catch {
    // 무시
  }
  delete banners[kind];
}

// 화면 전환 시 app.js가 호출해요. keepKinds는 지금부터 그릴 화면이 계속 써야 하는 배너
// 종류들의 배열이에요(예: ['quiz']) - 그 안에 없는 종류는 정리해요. 같은 화면 안에서의
// 재렌더링은 app.js가 매번 같은 배열을 넘기기 때문에 이 함수가 아무것도 지우지 않아요.
export function pruneBannerAds(keepKinds = []) {
  if (!keepKinds.includes("quiz")) destroyBannerKind("quiz");
  if (!keepKinds.includes("result")) destroyBannerKind("result");
}

// 미리 로드용 광고를 붙일 화면 밖 자리예요. document.createElement로 완전히 분리된(어디에도
// 안 꽂힌) 노드에 attachBanner를 호출했더니 배너가 아예 안 뜨는 문제가 있었어요 - 광고 SDK가
// 컨테이너 크기를 attach 시점에 측정하는데, 분리된 노드는 크기가 0이라 로드를 못 하거나 그
// 슬롯이 계속 망가진 채로 남는 것으로 추정돼요. 그래서 실제로 document.body에 연결은 돼 있지만
// 화면 밖으로 밀어낸(그래서 안 보이는) 자리를 하나 만들어두고, 거기서 먼저 attach해요.
let stagingContainer = null;
function getStagingContainer() {
  if (!stagingContainer) {
    stagingContainer = document.createElement("div");
    stagingContainer.style.cssText =
      "position:fixed;top:0;left:-9999px;width:min(100vw,480px);height:102px;pointer-events:none;";
    document.body.appendChild(stagingContainer);
  }
  return stagingContainer;
}

// 배너 실패(no-fill/렌더 실패/attach 예외/SDK 초기화 실패) 후 재시도 정책이에요.
// 예전에는 실패하면 캐시만 비웠기 때문에, 화면이 다시 그려질 때마다(타일 탭, 힌트 클릭 등)
// attachBanner를 새로 불러서 광고 요청만 계속 쌓였고(노출 0), 실패한 슬롯은 destroy도 안 돼서
// SDK 안에 살아 있었어요. 이제는 실패한 슬롯을 반드시 정리하고, 일정 시간 쉬었다가 제한된
// 횟수만 다시 시도해요.
const BANNER_RETRY_COOLDOWN_MS = 60_000; // 실패 후 이 시간 동안은 같은 종류 배너를 다시 요청하지 않아요.
const BANNER_MAX_FAILURES = 3; // 이 횟수만큼 실패하면 이번 앱 세션에서는 그 종류 배너를 포기해요.
const bannerFailures = {}; // kind -> { count, lastAt }

function recordBannerFailure(kind) {
  const prev = bannerFailures[kind];
  bannerFailures[kind] = { count: (prev?.count ?? 0) + 1, lastAt: Date.now() };
}

function canAttemptBanner(kind) {
  const failure = bannerFailures[kind];
  if (!failure) return true;
  if (failure.count >= BANNER_MAX_FAILURES) return false;
  return Date.now() - failure.lastAt >= BANNER_RETRY_COOLDOWN_MS;
}

// 실제로 광고 슬롯을 붙이는 시도 하나예요. SDK 준비(위 ensureBannerSdkReady)를 기다린 뒤에만
// attachBanner를 불러요. 그리고 attach가 실패했으면(onNoFill/onAdFailedToRender) banners[kind]에
// 캐싱하지 않아요 - 캐싱해버리면 ensureBannerAttached의 "이미 붙어있어요" 가드에 걸려서 다음
// 렌더 때 재시도를 영영 안 하게 돼요(el만 빈 채로 계속 재사용됨).
// 각 단계는 trackBanner로 분석 이벤트(banner_*)도 남겨요 - 콘솔 광고 수치와 비교하는 용도예요.
async function attemptBannerAttach(kind, adGroupId) {
  destroyBannerKind(kind);
  const ready = await ensureBannerSdkReady();
  if (!ready) {
    warnAd(adGroupId, `배너 SDK 초기화가 안 돼서 attach를 건너뛰어요(${kind})`);
    recordBannerFailure(kind); // 초기화 실패도 재시도 횟수·간격 제한에 포함해요.
    return;
  }
  if (!isBridgeSupported(TossAds.attachBanner)) {
    warnAd(adGroupId, `attachBanner를 지원하지 않는 환경/버전이에요(${kind})`);
    // 환경이 바뀌지 않으니 이번 세션에서는 다시 시도하지 않아요.
    bannerFailures[kind] = { count: BANNER_MAX_FAILURES, lastAt: Date.now() };
    return;
  }
  const attempt = (bannerFailures[kind]?.count ?? 0) + 1;
  const el = document.createElement("div");
  getStagingContainer().appendChild(el);
  let slot = null; // attachBanner가 돌려준 { destroy } - 콜백이 attach 호출 중에 먼저 올 수도 있어서 미리 선언해요.
  let failed = false;

  // 실패 처리는 한 슬롯당 한 번만 해요(no-fill 뒤에 렌더 실패 콜백이 또 와도 중복 집계하지 않아요).
  const fail = (stage, message, payload) => {
    warnAd(adGroupId, `${message}(${kind})`, payload);
    if (failed) return;
    failed = true;
    trackBanner(stage, kind);
    recordBannerFailure(kind);
    try {
      slot?.destroy?.(); // 실패한 슬롯이 SDK 안에 살아남지 않게 정리해요.
    } catch {
      // 무시
    }
    el.remove();
    if (banners[kind]?.el === el) delete banners[kind];
    clearBannerFilledState(kind);
  };

  try {
    trackBanner("attach", kind, { attempt });
    slot = TossAds.attachBanner(adGroupId, el, {
      theme: "auto",
      // card: 광고가 좌우 패딩 + 둥근 모서리의 카드 모양으로 그려져요. 컨테이너(.ad-banner-filled)가
      // 회색 띠를 깔아서, 흰 배경 화면에서도 광고가 "띠 위의 카드"로 또렷하게 구분돼요.
      variant: "card",
      callbacks: {
        onAdRendered: () => {
          delete bannerFailures[kind]; // 한 번이라도 정상 렌더되면 실패 이력은 지워요.
          trackBanner("rendered", kind);
        },
        onAdImpression: () => trackBanner("impression", kind),
        onAdViewable: () => trackBanner("viewable", kind),
        onNoFill: (payload) => fail("no_fill", "배너 no-fill", payload),
        onAdFailedToRender: (payload) => fail("render_failed", "배너 렌더링 실패", payload),
      },
    });
    if (failed) {
      // attach를 부르는 도중에 이미 실패 콜백이 왔어요 - 이제야 받은 슬롯도 정리해요.
      try {
        slot?.destroy?.();
      } catch {
        // 무시
      }
      return;
    }
    banners[kind] = { el, adGroupId, destroy: slot?.destroy };
  } catch (error) {
    fail("attach_error", "배너 attach 호출 자체가 예외를 던졌어요", error);
  }
}

// 실제 화면에 보이는 컨테이너가 아직 없어도(예: 시작 화면에서 미리 불러두기) 광고 자체는
// 미리 붙여둘 수 있어요 - el은 위 화면 밖 자리에 우선 꽂힌 채로 로드가 시작되고, 나중에
// placeBanner가 실제 placeholder 안으로 옮겨 꽂아요(이동은 재로딩 없이 그대로 이어져요).
// kind별로 동시에 여러 attach 시도가 겹치지 않게, 이미 진행 중인 시도가 있으면 그걸 그대로
// 기다려요(예: 프리로드가 끝나기 전에 화면이 전환돼서 attachQuizBannerAd가 또 불리는 경우).
async function ensureBannerAttached(kind, adGroupId) {
  if (!adGroupId) return;
  const cached = banners[kind];
  if (cached && cached.adGroupId === adGroupId) return; // 이미 붙어있어요.
  if (bannerAttachInFlight[kind]) return bannerAttachInFlight[kind];
  if (!canAttemptBanner(kind)) return; // 최근에 실패했거나 실패 횟수를 넘겼으면 다시 요청하지 않아요.

  const attempt = attemptBannerAttach(kind, adGroupId).finally(() => {
    if (bannerAttachInFlight[kind] === attempt) delete bannerAttachInFlight[kind];
  });
  bannerAttachInFlight[kind] = attempt;
  return attempt;
}

// no-fill/렌더 실패 시 지금 화면에 꽂혀있는 컨테이너의 ad-banner-filled(최소 높이 확보)를 없애요(캐시 정리는 fail()이 해요).
function clearBannerFilledState(kind) {
  document.querySelectorAll(`.ad-banner[data-ad-kind="${kind}"]`).forEach((el) => {
    el.classList.remove("ad-banner-filled");
  });
}

function placeBanner(kind, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.dataset.adKind = kind;
  const cached = banners[kind];
  if (!cached) return;
  container.appendChild(cached.el); // 이미 로드(중)인 배너를 그대로 옮겨 붙여요(재로딩 없음).
  container.classList.add("ad-banner-filled");
}

async function attachOrReuseBanner(kind, adGroupId, containerId) {
  await ensureBannerAttached(kind, adGroupId);
  placeBanner(kind, containerId);
}

// 문제 화면 최하단 배너 (주관식/객관식/보너스 공용)
export function attachQuizBannerAd(containerId) {
  attachOrReuseBanner("quiz", QUIZ_BANNER_AD_GROUP_ID, containerId);
}

// 결과 화면 문제 카드 ~ 스트릭 카드 사이 배너
export function attachResultBannerAd(containerId) {
  attachOrReuseBanner("result", RESULT_BANNER_AD_GROUP_ID, containerId);
}

// 시작 화면에서 미리 호출해요. 문제 화면에 도착했을 때 배너가 이미 로드 중이거나 로드가
// 끝나 있어서, 문제 화면 진입 시점에 처음부터 attach하는 것보다 더 빨리(또는 바로) 보여요.
export function preloadQuizBannerAd() {
  ensureBannerAttached("quiz", QUIZ_BANNER_AD_GROUP_ID);
}
