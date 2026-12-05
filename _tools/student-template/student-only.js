/* 학생용 배포판 전용(2026-12-05): 모든 화면에서 다른 스크립트보다 먼저 돈다.
   - 교사 미리 보기·정답 보기 꼬리(open·teacher·key·mode·show·mock·api)를 주소에서 뗀다 → 학생 화면만 열린다.
   - 이 기기의 교사 표시(sth-teacher)를 지운다.
   - 칠판 강의(board-N.html)는 늘 학생 복습판(?s=1, 선생님 대본 없음)으로 연다.
   - 과목 전체 보기(all=1)로 연다 → 과목 첫 화면에서 단원 목록이 보이고, 단원에서 '← 과목'으로 돌아갈 수 있다.
   교사용 파일(지도안·교사 화면)은 이 사이트에 아예 없다. 이 파일은 화면을 바꾸는 것일 뿐 비밀을 지키는 장치가 아니다. */
(function () {
  try { localStorage.removeItem("sth-teacher"); } catch (e) {}
  try {
    var u = new URL(location.href), p = u.searchParams, changed = false;
    ["open", "teacher", "key", "mode", "show", "mock", "api"].forEach(function (k) { if (p.has(k)) { p.delete(k); changed = true; } });
    if (/\/board-\d+\.html$/.test(u.pathname) && p.get("s") !== "1") { p.set("s", "1"); changed = true; } /* 칠판 강의는 늘 학생 복습판(대본 숨김) */
    var noAll = document.currentScript && document.currentScript.getAttribute("data-noall");
    if (!noAll && p.get("all") !== "1") { p.set("all", "1"); changed = true; }
    if (changed) history.replaceState(history.state, "", u.pathname + "?" + p.toString() + u.hash);
  } catch (e) {}
  document.documentElement.classList.add("sth-student");
})();
