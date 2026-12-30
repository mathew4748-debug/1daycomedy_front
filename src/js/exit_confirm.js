// 뒤로가기(그래닛 backEvent) 종료 확인 팝업
// 앱인토스 문서 기준: backEvent 리스너를 한 번이라도 등록하면 그 뒤로는 기본 뒤로가기/종료
// 동작이 자동으로 막혀요. 그래서 "종료하기"를 눌렀을 때 closeView()를 직접 호출해서 닫아야
// 하고, "닫기"를 누르면 그냥 팝업만 닫고 앱엔 남아있으면 돼요(그 외엔 아무 것도 안 해도 돼요).
import { graniteEvent, closeView } from "@apps-in-toss/web-framework";

let overlay = null;

function ensureDialog() {
  if (overlay) return overlay;
  overlay = document.createElement("div");
  overlay.className = "exit-dialog-overlay";
  overlay.innerHTML = `
    <div class="exit-dialog">
      <p class="exit-dialog-title">오늘의 개그를 종료할까요?</p>
      <div class="exit-dialog-actions">
        <button class="exit-dialog-btn exit-dialog-btn-cancel" id="exit-cancel">닫기</button>
        <button class="exit-dialog-btn exit-dialog-btn-confirm" id="exit-confirm">종료하기</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector("#exit-cancel").addEventListener("click", hideDialog);
  overlay.querySelector("#exit-confirm").addEventListener("click", () => {
    hideDialog();
    try {
      closeView();
    } catch {
      // 브라우저 등 미지원 환경에서는 조용히 무시해요.
    }
  });
  return overlay;
}

function hideDialog() {
  overlay?.classList.remove("exit-dialog-open");
}

// main()에서 앱 시작 시 한 번만 호출해요.
export function setupExitConfirm() {
  try {
    graniteEvent.addEventListener("backEvent", {
      onEvent: () => ensureDialog().classList.add("exit-dialog-open"),
      onError: () => {},
    });
  } catch {
    // 브라우저 등 브릿지 미지원 환경에서는 조용히 통과해요.
  }
}
