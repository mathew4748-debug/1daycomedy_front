// 오늘 풀이 진행상태를 앱인토스 네이티브 Storage에 anonymousKey별로 저장해요.
// summary API(GET /quiz/summary)는 오늘 몫(주관식 2문제)을 다 풀어야만 데이터를 주기 때문에,
// 그 전까지의 진행상태(이미 제출 완료한 문제 결과 + 지금 풀고 있는 문제의 힌트 상태)는
// 여기서 로컬로 관리해요. 정답 판정·최종 채점은 여전히 전부 서버 몫이고, 여기 저장된 값은
// 어디까지나 화면 표시용 캐시예요(재접속했을 때 UI를 서버 응답 없이도 정확하게 보여주는 용도).
//
// Storage는 getItem/setItem/removeItem/clearItems 네 개뿐이고 저장된 키 목록을 조회하는
// 기능이 없어서, 날짜별로 키를 나누면 지난 날짜의 키를 나중에 찾아 지울 방법이 없어요
// (clearItems는 전체를 다 지워버려서 이것도 안 맞아요). 그래서 anonymousKey당 키 하나만
// 두고, 값 안에 날짜(quizId의 "YYYYMMDD" 접두사)를 같이 저장해서 읽을 때마다 오늘 날짜와
// 비교해요 - 날짜가 다르면(하루가 지났으면) 그 자리에서 버려요.
import { Storage } from "@apps-in-toss/web-framework";

function keyFor(anonKeyHash) {
  return `quiz_progress:${anonKeyHash}`;
}

function dayOf(quizId) {
  return quizId?.split("-")[0] ?? "";
}

async function readRaw(anonKeyHash) {
  if (!anonKeyHash) return null;
  try {
    const text = await Storage.getItem(keyFor(anonKeyHash));
    return text ? JSON.parse(text) : null;
  } catch {
    // 네이티브 브릿지가 없는 환경(로컬 브라우저 프리뷰 등)이거나 저장된 값이 손상됐으면
    // 조용히 "캐시 없음"으로 처리해요 - 서버 응답이 최종 진실이라 핵심 흐름엔 영향 없어요.
    return null;
  }
}

async function writeRaw(anonKeyHash, data) {
  if (!anonKeyHash) return;
  try {
    await Storage.setItem(keyFor(anonKeyHash), JSON.stringify(data));
  } catch {
    // 저장 실패해도 다음에 서버 응답(review 등)으로 다시 채워지니 핵심 흐름엔 영향 없어요.
  }
}

// 오늘(quizId 기준 날짜) 진행상태를 읽어와요. 캐시가 없거나 날짜가 다르면 null을 반환해요.
export async function loadTodayProgress(anonKeyHash, quizId) {
  const day = dayOf(quizId);
  if (!day) return null;
  const data = await readRaw(anonKeyHash);
  if (!data || data.day !== day) return null;
  return data;
}

// 문제 하나를 제출 완료했을 때(정답/오답 확정) 호출해요 - results 배열에 결과를 추가하고
// 지금 진행 중이던 힌트 상태(current)는 비워요.
export async function saveFinishedResult(anonKeyHash, quizId, result) {
  if (!anonKeyHash) return;
  const day = dayOf(quizId);
  if (!day) return;
  const prev = await loadTodayProgress(anonKeyHash, quizId);
  const results = [...(prev?.results ?? []), { quizId, ...result }];
  await writeRaw(anonKeyHash, { day, results, current: null });
}

// 힌트를 새로 받았을 때 호출해요 - 지금 진행 중인(아직 제출 안 한) 문제의 힌트 상태만 갱신해요.
export async function saveHintProgress(anonKeyHash, quizId, hintLevel, excludedTiles) {
  if (!anonKeyHash) return;
  const day = dayOf(quizId);
  if (!day) return;
  const prev = await loadTodayProgress(anonKeyHash, quizId);
  const results = prev?.results ?? [];
  await writeRaw(anonKeyHash, { day, results, current: { quizId, hintLevel, excludedTiles } });
}

// 오늘 몫을 review로 다 확인했을 때 호출해요 - 로컬 캐시는 더 이상 필요 없으니 정리해요.
// (날짜가 넘어가서 캐시가 무효해지는 경우는 별도 정리 없이 loadTodayProgress가 자동으로
// 걸러내기 때문에, 여기서는 "오늘 몫을 다 끝낸" 경우만 명시적으로 지워줘요.)
export async function clearTodayProgress(anonKeyHash) {
  if (!anonKeyHash) return;
  try {
    await Storage.removeItem(keyFor(anonKeyHash));
  } catch {
    // 무시
  }
}
