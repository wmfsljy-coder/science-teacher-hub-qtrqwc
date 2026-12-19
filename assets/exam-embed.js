/* 단원 화면 '수준별 문제' 아래에 그 단원·소단원의 수업용 기출을 붙인다 (선생님 2026-12-19 "각 소단원의 수준별 문제에 기출문제를 탑재해").
 *
 *  · 단원 화면의 assets/quiz.js 가 이 파일(허브 주소)을 불러온다. 우리 학교 저장소 주소일 때만 움직이고, 배포판·복사본에서는 아무것도 하지 않는다.
 *  · 문항 그림·정답은 단원 저장소(공개)에 두지 않는다. 허브의 기출 화면(exam/?embed=1)을 같은 주소(github.io) iframe 으로 열어
 *    로그인(명단 학생 PIN)·선생님 보기·전체 화면·복제 방지를 기출 화면 그대로 쓴다(저작권법 제25조 수업 목적, 로그인한 명단 학생만).
 *  · 공개 색인(exam/index.json — 출처·번호·핵심어만)으로 그 단원·소단원에 기출이 몇 문항인지 세고, 없으면 아무것도 붙이지 않는다.
 *  · iframe 은 학생이 '수준별 문제' 탭을 열어 그 자리가 화면에 보일 때 처음 연다(다른 탭만 보는 학생은 기출을 받지 않음).
 */
(function () {
  "use strict";
  if (window.__sthExamEmbed) return; window.__sthExamEmbed = 1;
  var HUB = "https://wmfsljy-coder.github.io/science-teacher-hub-qtrqwc/";
  if (location.origin !== "https://wmfsljy-coder.github.io") return;
  /* 저장소 주소 → 기출 과목 이름표(exam/index.html 의 SUBJ 와 같다). 단원 폴더 'a-b' → '<과목>-a-b' */
  var REPO = {
    "integrated-science-1-m5s9xt": "is1",
    "integrated-science-2-yt735f": "is2",
    "earth-science-2-vm2vds": "eshs",
    "earth-system-1-n87d3q": "esys",
    "earth-system-2-yd8mc7": "esys"
  };
  var m = /^\/([a-z0-9-]+)\/(\d+)-(\d+)\/(?:index\.html)?$/.exec(location.pathname);
  if (!m || !Object.prototype.hasOwnProperty.call(REPO, m[1])) return;
  var UNIT = REPO[m[1]] + "-" + m[2] + "-" + m[3];
  /* 소단원 하나만 연 화면(?sec=02 — QR 로 들어옴)이면 그 소단원부터 */
  var SEC = ""; try { var q = new URLSearchParams(location.search).get("sec") || ""; if (/^\d{2}$/.test(q)) SEC = q; } catch (e) {}

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function css() {
    if (document.getElementById("sth-exam-embed-css")) return;
    var st = document.createElement("style"); st.id = "sth-exam-embed-css";
    st.textContent = ".xe-box{margin:28px 0 8px;padding:16px 16px 6px;border:2px solid var(--line,#cfd8e3);border-radius:18px;background:var(--card,#fff)}" +
      ".xe-head{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:baseline;margin:0 0 6px}" +
      ".xe-head b{font-size:19px}.xe-head span{color:var(--mist,#5c7086);font-size:14px}" +
      ".xe-frame{display:block;width:100%;border:0;min-height:160px;background:transparent}" +
      ".xe-frame.xe-fs{position:fixed;top:0;left:0;width:100vw;height:100vh!important;z-index:2147483000;background:#fff}" +
      "html.xe-lock,html.xe-lock body{overflow:hidden!important}" +
      ".xe-wait{color:var(--mist,#5c7086);font-size:15px;padding:10px 0}";
    document.head.appendChild(st);
  }

  function mount(n, nSec) {
    var quiz = document.getElementById("quiz"); if (!quiz || document.querySelector(".xe-box")) return;
    css();
    var box = el("section", "xe-box"); box.setAttribute("aria-label", "이 단원 기출 문제");
    var h = el("div", "xe-head");
    h.appendChild(el("b", null, "🏛 4단계 · 기출 문제"));
    h.appendChild(el("span", null, "이 단원 수능·모의평가·학력평가 " + n + "문항" + (SEC ? " (이 소단원 " + nSec + "문항부터)" : "") + " · 선생님이 명단에 넣은 학생만 로그인해서 볼 수 있어요"));
    box.appendChild(h);
    var wait = el("p", "xe-wait", "⏳ 기출 문제를 여는 중…"); box.appendChild(wait);
    quiz.parentNode.insertBefore(box, quiz.nextSibling);

    var fr = null, opened = false;
    function unFs() { if (fr) fr.classList.remove("xe-fs"); document.documentElement.classList.remove("xe-lock"); }
    function open() {
      if (opened) return; opened = true;
      fr = document.createElement("iframe");
      fr.className = "xe-frame"; fr.title = "이 단원 기출 문제";
      fr.setAttribute("allow", "fullscreen"); fr.setAttribute("allowfullscreen", "");
      fr.src = HUB + "exam/?embed=1&u=" + encodeURIComponent(UNIT) + (SEC ? "&s=" + SEC : "");
      fr.addEventListener("load", function () { if (wait.parentNode) wait.remove(); unFs(); });   /* 다시 읽히면 전체 화면 상태도 처음으로 */
      box.appendChild(fr);
    }
    /* 높이·전체 화면 — 우리가 연 iframe 에서 온 같은 주소의 알림만 */
    window.addEventListener("message", function (e) {
      if (!fr || e.source !== fr.contentWindow || e.origin !== location.origin) return;
      var d = e.data; if (!d || d.sthExam !== 1) return;
      if (typeof d.h === "number" && d.h > 0 && d.h < 200000) fr.style.height = (Math.ceil(d.h) + 8) + "px";   /* 몇 px 여유 */
      if (d.fs === 1) { fr.classList.add("xe-fs"); document.documentElement.classList.add("xe-lock"); }
      if (d.fs === 0) unFs();
    });
    /* '수준별 문제' 탭을 열어 이 자리가 보일 때 처음 연다 */
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { io.disconnect(); open(); } }); }, { rootMargin: "300px" });
      io.observe(box);
    } else open();
  }

  /* 공개 색인으로 문항 수를 센다(같은 출처·번호는 한 번) — 없으면 붙이지 않는다 */
  fetch(HUB + "exam/index.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (all) {
    if (!Array.isArray(all)) return;
    var seen = {}, seenS = {}, n = 0, nSec = 0;
    all.forEach(function (r) {
      if (!r || r.unit !== UNIT) return;
      var k = r.src + "#" + r.no;
      if (!seen[k]) { seen[k] = 1; n++; }
      if (SEC && r.sec === SEC && !seenS[k]) { seenS[k] = 1; nSec++; }
    });
    if (!n) return;
    if (SEC && !nSec) SEC = "";   /* 이 소단원 기출이 아직 없으면 단원 전체를 보여 준다 */
    var go = function () { mount(n, nSec); };
    if (document.getElementById("quiz")) go(); else document.addEventListener("DOMContentLoaded", go);
  }).catch(function () {});
})();
