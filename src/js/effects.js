// 정답/오답/최종 결과 화면 이펙트와 햅틱
//
//   정답 맞힘   글자 칸 팝만(CSS, .fx-pop - 이 파일에서 하는 일은 없어요. 햅틱·흔들림도 없어요)
//   오답        error 햅틱 + 글자 칸 좌우 흔들림(CSS, .fx-wrong - 이 파일에서 하는 일은 햅틱뿐이에요)
//   최종 결과   컨페티
//
// 햅틱은 한 번에 1회만 불러요(브릿지 과다 호출 방지). 브릿지가 없는 환경(일반 브라우저)이나
// 미지원 앱 버전에서는 조용히 넘어가요. 모션 줄이기 설정이 켜져 있으면 화면 효과(컨페티)는
// 건너뛰어요(글자 칸 팝은 style.css의 prefers-reduced-motion에서 꺼요).
import { generateHapticFeedback } from "@apps-in-toss/web-framework";

function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function haptic(type) {
  try {
    const pending = generateHapticFeedback({ type });
    pending?.catch?.(() => {});
  } catch {
    // 브릿지 미지원 환경이면 조용히 넘어가요.
  }
}

// 오답: 글자 칸 흔들림은 CSS(.fx-wrong)가 맡고, 여기서는 error 햅틱만 줘요.
export function playWrongEffect() {
  haptic("error");
}

// 최종 결과 화면: 컨페티를 한 번 떨어뜨리고 스스로 정리해요.
const CONFETTI_COLORS = ["#ff8f1f", "#3182f6", "#12b76a", "#f5c400", "#f04452"];
const CONFETTI_COUNT = 40;
const CONFETTI_MAX_MS = 2200;

export function playResultConfetti() {
  if (prefersReducedMotion()) return;
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  const fall = window.innerHeight + 40;
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    const piece = document.createElement("div");
    piece.className = "confetti-piece";
    piece.style.left = `${4 + Math.random() * 92}%`;
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    layer.appendChild(piece);
    const drift = (Math.random() - 0.5) * 120;
    const spin = Math.random() * 720 - 360;
    piece.animate(
      [
        { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${drift}px, ${fall}px) rotate(${spin}deg)`, opacity: 0.9 },
      ],
      {
        duration: 1100 + Math.random() * 900,
        delay: Math.random() * 250,
        easing: "cubic-bezier(.2,.6,.4,1)",
        fill: "forwards",
      },
    );
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), CONFETTI_MAX_MS);
}
