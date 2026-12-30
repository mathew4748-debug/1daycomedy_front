// 화면에 쓰는 아이콘 모음 (SVG)
// 이모지는 기기(iOS/Android)마다 글꼴이 달라서 모양과 크기가 다르게 보여요. 같은 SVG를 쓰면
// 어느 기기에서나 똑같이 보여서, 화면 속 이모지는 전부 여기 있는 아이콘으로 바꿨어요.
// 공유 문구(share.js)는 채팅 앱으로 나가는 글자라 이모지를 그대로 써요.
//
// 사용: icon.bulb() → 글자 크기에 맞춘 인라인 아이콘, icon.bulb(64) → 64px 아이콘
// SVG는 HTML 문자열로 innerHTML에 바로 넣어요. 색은 대부분 고정이고, check만 글자색(currentColor)을 따라가요.

function svg(size, body) {
  const s = typeof size === "number" ? `${size}px` : (size ?? "1.15em");
  return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 32 32" fill="none" aria-hidden="true">${body}</svg>`;
}

export const icon = {
  // 💡 전구
  bulb: (size) =>
    svg(
      size,
      `<path d="M16 3a9 9 0 0 0-5 16.5V23a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 21 23v-3.5A9 9 0 0 0 16 3z" fill="#FFD43B"/>
       <path d="M12.5 10a5 5 0 0 1 3-2.2" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>
       <rect x="11.5" y="22.5" width="9" height="2" rx="1" fill="#B0B8C1"/>
       <path d="M12 26.5h8v.5a2.5 2.5 0 0 1-2.5 2.5h-3A2.5 2.5 0 0 1 12 27z" fill="#8B95A1"/>`,
    ),
  // 🔥 불꽃
  fire: (size) =>
    svg(
      size,
      `<path d="M16 2.5c.6 4.6 7.5 8.2 7.5 15.2a7.5 7.5 0 0 1-15 0c0-3.4 1.7-5.3 3.2-7.2.5 1.9 1.5 2.9 2.7 3.2C14 10.2 14.6 5.8 16 2.5z" fill="#FF8F1F"/>
       <path d="M16 16.2c.8 2 3.2 3.2 3.2 5.8a3.2 3.2 0 0 1-6.4 0c0-1.7 1.2-2.5 1.7-3.6.5.6 1 .9 1.6.9-.3-1.1-.2-2 -.1-3.1z" fill="#FFD43B"/>`,
    ),
  // ✨ 반짝임
  sparkle: (size) =>
    svg(
      size,
      `<path d="M14 4l2.6 8.4L25 15l-8.4 2.6L14 26l-2.6-8.4L3 15l8.4-2.6z" fill="#FFC800"/>
       <path d="M24.5 3.5l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="#FFD43B"/>`,
    ),
  // 🎁 선물상자
  gift: (size) =>
    svg(
      size,
      `<rect x="4" y="13" width="24" height="15" rx="2.5" fill="#F04452"/>
       <rect x="3" y="8.5" width="26" height="6" rx="2" fill="#FF6B78"/>
       <rect x="14" y="8.5" width="4" height="19.5" fill="#FFD43B"/>
       <path d="M16 8.5c-.8-4-5.8-5.2-7-2.8S12 8.5 16 8.5zM16 8.5c.8-4 5.8-5.2 7-2.8S20 8.5 16 8.5z" stroke="#FFD43B" stroke-width="2" stroke-linejoin="round"/>`,
    ),
  // ✍️ 연필 (주관식)
  pencil: (size) =>
    svg(
      size,
      `<path d="M6 26l1.6-6.2L21.2 6.2a2.9 2.9 0 0 1 4.1 4.1L11.7 23.9z" fill="#FFB020"/>
       <path d="M19 8.4l4.6 4.6" stroke="#fff" stroke-width="1.6" opacity=".7"/>
       <path d="M6 26l1.6-6.2 4.6 4.6z" fill="#FFE2B3"/>
       <path d="M6 26l.8-3.1 2.3 2.3z" fill="#4E5968"/>`,
    ),
  // 객관식: 선택 포인터 (👆 대신)
  pointer: (size) =>
    svg(
      size,
      `<path d="M8 4l16 9.6-7.2 1.9 4.3 7.5-3.4 2-4.3-7.5L8 22.4z" fill="#3182F6" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>`,
    ),
  // 😢 우는 얼굴 (오류 화면)
  cry: (size) =>
    svg(
      size,
      `<circle cx="16" cy="16" r="13" fill="#FFD43B"/>
       <circle cx="11.5" cy="13.5" r="1.8" fill="#4E5968"/>
       <circle cx="20.5" cy="13.5" r="1.8" fill="#4E5968"/>
       <path d="M11 22.5c1.6-2.6 8.4-2.6 10 0" stroke="#4E5968" stroke-width="2" stroke-linecap="round"/>
       <path d="M10.5 17.2c1.5 1.7 1.5 3.2 0 4.3-1.5-1.1-1.5-2.6 0-4.3z" fill="#6FB7FF"/>`,
    ),
  // 🔄 다시 시작
  refresh: (size) =>
    svg(
      size,
      `<path d="M26 13.5A10 10 0 0 0 8.5 9.5M6 18.5A10 10 0 0 0 23.5 22.5" stroke="#8B95A1" stroke-width="3" stroke-linecap="round"/>
       <path d="M8 4v6h6M24 28v-6h-6" stroke="#8B95A1" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  // ✅ 체크 원
  checkCircle: (size) =>
    svg(
      size,
      `<circle cx="16" cy="16" r="13" fill="#12B76A"/>
       <path d="M9.5 16.5l4.5 4.5 8.5-9" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  // ✓ 체크 표시 (글자색을 따라가요)
  check: (size) =>
    svg(size, `<path d="M6.5 17l6.5 6.5L25.5 9.5" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`),
};
