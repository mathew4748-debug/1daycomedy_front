// 공용 유틸 함수 모음 (렌더링·상태와 무관한 순수 유틸)

// 문자열을 HTML에 안전하게 삽입하기 위해 이스케이프해요.
export function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// 오늘 날짜를 "7월 21일 화요일" 형태로 반환해요.
export function todayLabel() {
  return new Date().toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });
}

// 화면 하단에 잠깐 떴다 사라지는 토스트를 띄워요.
export function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);
  // TDS처럼 한 줄(높이 65px 이하)이 아니면 모서리를 줄이는 클래스를 붙여요.
  if (toast.offsetHeight > 65) toast.classList.add("toast-multi");
  setTimeout(() => toast.classList.add("toast-show"), 10);
  setTimeout(() => {
    toast.classList.remove("toast-show");
    setTimeout(() => toast.remove(), 300);
  }, 3000); // TDS 토스트 기본 표시 시간(버튼 없을 때)
}
