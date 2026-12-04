/* 과학 수업 허브 · 다른 교과서 대조 — 교사 전용 카드 (단원 화면)
 * 허브 data/textbooks.json(출판사별 소단원 제목·쪽수, 허브와 다른 점, 보충 카드)을 읽어
 * 소단원 n 의 이야기 탭(data-panel = n-1) 머리 아래에 접힌 카드 「📚 다른 교과서 · 교사만 보임」을 붙입니다.
 * - 이 파일은 assets/video-links.js 가 '교사 기기(STH_TEACHER) + 단원 화면'일 때만 부릅니다. 학생 기기·칠판 강의·학습지·형성평가에서는 불리지 않습니다.
 * - 고른 출판사는 localStorage "sth-textbook"(허브 사이트 '📚 교과서 대조'와 같은 값). 기본은 비상(기준 교과서).
 * - 보충 카드는 화면 가득 크게 띄울 수 있습니다. 교실에 띄워도 되는 본문만 보이고, 다른 교과서 쪽수 같은 교사 참고는 접혀 있습니다.
 * - 자료를 못 읽거나 이 단원 자료가 없으면 아무것도 하지 않습니다. 인쇄할 때는 숨깁니다. */
(function () {
  if (!window.STH_TEACHER || window.__sthTextbook) return;
  window.__sthTextbook = true;
  var ROOT = window.STH_ROOT || "https://wmfsljy-coder.github.io/science-teacher-hub-qtrqwc/";
  var seg = location.pathname.split("/").filter(Boolean);
  if (seg.length < 2) return;
  var pages = seg[seg.length - 2] && /\.html?$/.test(seg[seg.length - 1]) ? seg[seg.length - 3] : seg[seg.length - 2];
  var unit = /\.html?$/.test(seg[seg.length - 1]) ? seg[seg.length - 2] : seg[seg.length - 1];
  if (!pages || !unit) return;
  var KEY = "sth-textbook", BASE = "비상";
  var FITC = { "같음": ["#166534", "#dcfce7"], "일부": ["#92400e", "#fef3c7"], "없음": ["#991b1b", "#fee2e2"], "확인불가": ["#475569", "#e2e8f0"] };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function getPub() { try { return localStorage.getItem(KEY) || BASE; } catch (e) { return BASE; } }
  function setPub(p) { try { localStorage.setItem(KEY, p); } catch (e) {} }
  function fit(f) { var c = FITC[f]; return f ? "<span class='tbt-fit' style='color:" + (c ? c[0] : "#334155") + ";background:" + (c ? c[1] : "#f1f5f9") + "'>" + esc(f) + "</span>" : ""; }
  function pp(p) { p = String(p || ""); return p ? esc(p) + (/[0-9]$/.test(p) ? "쪽" : "") : ""; }

  function css() {
    if (document.getElementById("tbt-css")) return;
    var st = document.createElement("style"); st.id = "tbt-css";
    st.textContent =
      ".tbt{margin:14px 0 18px;border:3px solid #1e3a8a;border-radius:16px;background:#fff;color:#0f172a;overflow:hidden;text-align:left}" +
      ".tbt>summary{list-style:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:52px;padding:10px 14px;cursor:pointer;font-size:15.5px;line-height:1.45;font-weight:700;background:#eff6ff;color:#0f172a}" +
      ".tbt>summary::-webkit-details-marker{display:none}.tbt>summary:focus-visible{outline:4px solid #f59e0b;outline-offset:-4px}" +
      ".tbt>summary::after{content:'▼ 펼치기';margin-left:auto;font-size:13px;font-weight:800;color:#1e3a8a}.tbt[open]>summary::after{content:'▲ 접기'}" +
      ".tbt-tag{display:inline-block;padding:2px 8px;border-radius:999px;background:#1e3a8a;color:#fff;font-size:12.5px;font-weight:800;letter-spacing:.02em}" +
      ".tbt-fit{display:inline-block;padding:1px 7px;border-radius:7px;font-size:12.5px;font-weight:800;vertical-align:middle}" +
      ".tbt-chip{display:inline-block;padding:1px 7px;border-radius:7px;border:2px solid #cbd5e1;font-size:12.5px;font-weight:800;color:#334155;background:#fff}" +
      ".tbt-body{padding:12px 14px 16px;font-size:15px;line-height:1.6}" +
      ".tbt-pick{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.tbt-pick b{width:100%;font-size:13px;color:#475569}" +
      ".tbt-pick button{min-height:44px;min-width:64px;padding:0 12px;border:2px solid #94a3b8;border-radius:12px;background:#fff;color:#0f172a;font:inherit;font-weight:800;cursor:pointer}" +
      ".tbt-pick button[aria-pressed=true]{background:#1e3a8a;border-color:#1e3a8a;color:#fff}.tbt-pick button:focus-visible{outline:4px solid #f59e0b;outline-offset:2px}" +
      ".tbt-main{padding:10px 12px;border-radius:12px;background:#f8fafc;border:2px solid #e2e8f0;margin-bottom:12px;color:#0f172a}" +
      ".tbt-h{margin:14px 0 6px;font-size:14px;font-weight:800;color:#1e3a8a}" +
      ".tbt table{width:100%;border-collapse:collapse;font-size:14px}.tbt th,.tbt td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}" +
      ".tbt th{background:#f1f5f9;font-weight:800;white-space:nowrap}.tbt tr.on td{background:#eff6ff}" +
      ".tbt ul{margin:0;padding-left:20px}.tbt li{margin:3px 0}" +
      ".tbt-sb{display:inline-flex;align-items:center;min-height:44px;margin:4px 6px 0 0;padding:0 14px;border:0;border-radius:12px;background:#c2410c;color:#fff;font:inherit;font-weight:800;cursor:pointer}" +
      ".tbt-sb:hover{background:#9a3412}.tbt-sb:focus-visible{outline:4px solid #fde68a;outline-offset:2px}" +
      ".tbt-wrap{overflow-x:auto}" +
      ".tbs-ov{position:fixed;inset:0;z-index:90;background:rgba(2,6,23,.9);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:28px 16px}" +
      ".tbs-ov[hidden]{display:none}" +
      ".tbs-box{position:relative;width:min(1100px,100%);background:#fff;color:#0f172a;border-radius:20px;padding:28px 30px 30px;font-size:22px;line-height:1.65}" +
      ".tbs-box h2{margin:0 52px 6px 0;font-size:32px;line-height:1.3;font-weight:800;word-break:keep-all}" +
      ".tbs-goal{margin:0 0 14px;font-size:20px;font-weight:700;color:#1e3a8a}" +
      ".tbs-box h3{margin:20px 0 6px;font-size:21px;font-weight:800;color:#c2410c}" +
      ".tbs-box ul,.tbs-box ol{margin:0;padding-left:28px}.tbs-box li{margin:6px 0;word-break:keep-all}" +
      ".tbs-q{margin:8px 0;padding:10px 14px;border-radius:12px;background:#f8fafc;border:2px solid #e2e8f0}" +
      ".tbs-q button,.tbs-t>summary{min-height:44px;padding:0 14px;border:2px solid #1e3a8a;border-radius:12px;background:#fff;color:#1e3a8a;font:inherit;font-size:17px;font-weight:800;cursor:pointer}" +
      ".tbs-a{margin-top:6px;font-weight:700;color:#166534}" +
      ".tbs-t{margin-top:22px;font-size:16px;line-height:1.6}.tbs-t>summary{display:inline-flex;align-items:center;list-style:none}.tbs-t>summary::-webkit-details-marker{display:none}" +
      ".tbs-t div{margin-top:8px;padding:12px 14px;border-radius:12px;background:#eff6ff;color:#0f172a}" +
      ".tbs-x{position:absolute;top:14px;right:14px;width:52px;height:52px;border:0;border-radius:50%;background:#1e293b;color:#fff;font-size:26px;cursor:pointer}" +
      ".tbs-x:focus-visible,.tbs-q button:focus-visible,.tbs-t>summary:focus-visible{outline:4px solid #f59e0b;outline-offset:2px}" +
      "@media (max-width:600px){.tbs-box{padding:20px 16px;font-size:18px}.tbs-box h2{font-size:24px}}" +
      "@media print{.tbt,.tbs-ov{display:none!important}}";
    document.head.appendChild(st);
  }

  /* ---------- 보충 카드: 화면 가득 ---------- */
  var ov = null, lastFocus = null;
  function openSupp(s) {
    css();
    if (!ov) {
      ov = document.createElement("div"); ov.className = "tbs-ov"; ov.hidden = true;
      ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "보충 카드");
      document.body.appendChild(ov);
      ov.addEventListener("click", function (e) {
        if (e.target === ov || (e.target.closest && e.target.closest(".tbs-x"))) { closeSupp(); return; }
        var b = e.target.closest && e.target.closest(".tbs-q button");
        if (b) { var a = b.parentNode.querySelector(".tbs-a"); a.hidden = !a.hidden; b.textContent = a.hidden ? "정답 보기" : "정답 숨기기"; b.setAttribute("aria-expanded", String(!a.hidden)); }
      });
      window.addEventListener("keydown", function (e) {
        if (!ov || ov.hidden) return;
        if (e.key === "Escape") { e.preventDefault(); closeSupp(); return; }
        if (e.key === "Tab") {
          var f = Array.prototype.filter.call(ov.querySelectorAll("button,summary,a[href]"), function (x) { return x.offsetParent !== null; });
          if (!f.length) return;
          var i = f.indexOf(document.activeElement);
          if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
        }
        e.stopPropagation();
      }, true);
    }
    var h = "<div class='tbs-box'><button type='button' class='tbs-x' aria-label='닫기'>✕</button>" +
      "<h2>" + esc(s.title) + "</h2>" + (s.goal ? "<p class='tbs-goal'>🎯 " + esc(s.goal) + "</p>" : "");
    if ((s.points || []).length) h += "<h3>핵심 정리</h3><ul>" + s.points.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if ((s.activity || []).length) h += "<h3>교실 활동</h3><ul>" + s.activity.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if ((s.check || []).length) h += "<h3>확인 문제</h3>" + s.check.map(function (c, i) { return "<div class='tbs-q'><div><b>" + (i + 1) + ".</b> " + esc(c.q) + "</div><button type='button' aria-expanded='false'>정답 보기</button><div class='tbs-a' hidden>" + esc(c.a) + "</div></div>"; }).join("");
    var tn = "";
    if (s.where && s.where.label) tn += "<p><b>놓는 자리</b> · " + esc(s.where.label) + "</p>";
    if (s.why) tn += "<p><b>왜 넣었나(다른 교과서)</b> · " + esc(s.why) + "</p>";
    if (s.notes) tn += "<p><b>교사 참고</b> · " + esc(s.notes) + "</p>";
    if ((s.sources || []).length) tn += "<p><b>확인한 출처</b></p><ul>" + s.sources.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if (tn) h += "<details class='tbs-t'><summary>🧑‍🏫 교사 참고 (띄울 때는 접어 두세요)</summary><div>" + tn + "</div></details>";
    h += "</div>";
    ov.innerHTML = h;
    lastFocus = document.activeElement;
    ov.hidden = false; document.documentElement.style.overflow = "hidden";
    var x = ov.querySelector(".tbs-x"); if (x) x.focus();
  }
  function closeSupp() {
    if (!ov) return;
    ov.hidden = true; ov.innerHTML = ""; document.documentElement.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- 소단원 카드 ---------- */
  function hasBook(D, repo, pub) {
    if (pub === BASE) return true;
    var bs = (D.books || []).filter(function (b) { return b.pub === pub; });
    if (!bs.some(function (b) { return b.repo; })) return true; /* 책 목록에 과목 표시가 없으면 대응표만 보고 판단 */
    return bs.some(function (b) { return b.repo === repo; });
  }
  function bookOf(D, repo, pub) { return (D.books || []).filter(function (b) { return b.pub === pub && b.repo === repo; })[0] || null; }
  function mainLine(D, repo, s, pub) {
    if (pub === BASE) return "<b>비상</b> 기준 교과서 — 허브 순서·용어 그대로";
    var m = s.pubs && s.pubs[pub];
    if (!m) return hasBook(D, repo, pub) ? "<b>" + esc(pub) + "</b> 대응 정보 없음" : "<b>" + esc(pub) + "</b> 이 과목은 " + esc(pub) + " 교과서가 없습니다" + (pub === "지학사" ? "(고등은 통합과학만 발행)" : "");
    return "<b>" + esc(pub) + "</b> " + esc(m.t) + (m.p ? " · " + pp(m.p) : "") + " " + fit(m.fit);
  }
  function sumBadges(s, U, first) {
    var b = [];
    if ((s.terms || []).length) b.push("<span class='tbt-chip'>🔤 용어 " + s.terms.length + "</span>");
    if ((s.deep || []).length) b.push("<span class='tbt-chip'>🔺 심화 " + s.deep.length + "</span>");
    var on = (s.only || []).length + (first ? (U.only || []).length : 0);
    if (on) b.push("<span class='tbt-chip'>➕ 다른 책에만 " + on + "</span>");
    if ((s.supp || []).length) b.push("<span class='tbt-chip' style='border-color:#c2410c;color:#c2410c'>📋 보충 " + s.supp.length + "</span>");
    return b.join(" ");
  }
  function onlyLi(o) { return "<li>" + ((o.pubs || []).length ? "<b>[" + esc(o.pubs.join("·")) + "]</b> " : "") + esc(o.t) + (o.p ? " <span style='color:#475569'>(" + pp(o.p) + ")</span>" : "") + (o.note ? " — " + esc(o.note) : "") + "</li>"; }
  function body(D, repo, U, n, s, pub, first) {
    var pubs = (D.publishers || [BASE, "천재", "미래엔", "지학사", "동아"]);
    var h = "<div class='tbt-pick' role='group' aria-label='우리 학교 교과서 고르기'><b>우리 학교 교과서</b>" +
      pubs.map(function (p) { return "<button type='button' data-pub='" + esc(p) + "' aria-pressed='" + (p === pub) + "'>" + esc(p) + "</button>"; }).join("") + "</div>";
    var m = s.pubs && s.pubs[pub];
    h += "<div class='tbt-main'>" + mainLine(D, repo, s, pub) + (m && m.note ? "<div style='margin-top:4px;font-size:14px;color:#334155'>" + esc(m.note) + "</div>" : "");
    var bk = pub !== BASE ? bookOf(D, repo, pub) : null;
    if (bk && bk.complete === false) h += "<div style='margin-top:4px;font-size:13px;font-weight:700;color:#92400e'>※ 받아 둔 " + esc(pub) + " 파일은 " + (/견본/.test(bk.range || "") ? esc(bk.range) : "견본(" + esc(bk.range || "일부") + ")") + "이라 일부 단원만 대조했습니다.</div>";
    h += "</div>";
    var rows = pubs.filter(function (p) { return p !== BASE; }).map(function (p) {
      var x = s.pubs && s.pubs[p];
      if (!x) return hasBook(D, repo, p) ? "" : "<tr" + (p === pub ? " class='on'" : "") + "><th scope='row'>" + esc(p) + "</th><td colspan='4' style='color:#64748b'>이 과목 교과서 없음</td></tr>";
      return "<tr" + (p === pub ? " class='on'" : "") + "><th scope='row'>" + esc(p) + "</th><td>" + esc(x.t) + "</td><td style='white-space:nowrap'>" + pp(x.p) + "</td><td>" + fit(x.fit) + "</td><td>" + esc(x.note || "") + "</td></tr>";
    }).join("");
    if (rows) h += "<div class='tbt-h'>출판사별 대응</div><div class='tbt-wrap'><table><thead><tr><th>출판사</th><th>대응 소단원</th><th>쪽</th><th>대응</th><th>메모</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
    if ((s.terms || []).length) h += "<div class='tbt-h'>🔤 용어 대응 (허브 → 교과서)</div><ul>" + s.terms.map(function (t) { return "<li><b>" + esc(t.hub) + "</b> → <b>" + esc(t.book) + "</b>" + ((t.pubs || []).length ? " <span style='color:#475569'>(" + esc(t.pubs.join("·")) + ")</span>" : "") + (t.note ? " — " + esc(t.note) : "") + "</li>"; }).join("") + "</ul>";
    if ((s.deep || []).length) h += "<div class='tbt-h'>🔺 심화 — 다른 교과서에서는 다루지 않는 내용(선택해서 쓰기)</div><ul>" + s.deep.map(function (x) { return "<li>" + esc(typeof x === "string" ? x : (x.t || "") + (x.note ? " — " + x.note : "")) + "</li>"; }).join("") + "</ul>";
    if ((s.only || []).length) h += "<div class='tbt-h'>➕ 다른 교과서에만 있는 내용</div><ul>" + s.only.map(onlyLi).join("") + "</ul>";
    if ((s.supp || []).length) {
      h += "<div class='tbt-h'>📋 보충 카드 (교실에 크게 띄울 수 있음)</div>";
      s.supp.forEach(function (id) { var sp = D.supp && D.supp[id]; if (sp) h += "<button type='button' class='tbt-sb' data-supp='" + esc(id) + "'>📋 " + esc(sp.title) + " 띄우기</button>"; });
    }
    if (first && ((U.order || []).length || (U.only || []).length)) {
      h += "<div class='tbt-h' style='margin-top:18px;border-top:2px solid #e2e8f0;padding-top:12px'>이 단원 전체</div>";
      if ((U.order || []).length) h += "<div style='font-weight:800;font-size:13.5px;margin-top:4px'>단원 구성·순서 차이</div><ul>" + U.order.map(function (x) { return "<li>" + esc(typeof x === "string" ? x : (x.pub ? "[" + x.pub + "] " : "") + (x.note || "")) + "</li>"; }).join("") + "</ul>";
      if ((U.only || []).length) h += "<div style='font-weight:800;font-size:13.5px;margin-top:6px'>다른 교과서에만 있는 내용</div><ul>" + U.only.map(onlyLi).join("") + "</ul>";
    }
    return h;
  }

  function run(D) {
    if (!D || !D.units) return;
    var U = null, repo = "";
    Object.keys(D.units).some(function (k) {
      var u = D.units[k], r = k.split("/")[0], un = k.split("/").slice(1).join("/");
      if (un === unit && (u.pages === pages || pages === r || pages.indexOf(r + "-") === 0)) { U = u; repo = r; return true; }
      return false;
    });
    if (!U || !U.subs) return;
    css();
    var ns = Object.keys(U.subs).sort(), cards = [];
    ns.forEach(function (n, i) {
      var num = parseInt(n, 10); if (!num) return;
      var panel = document.querySelector('section.tab-panel[data-panel="' + (num - 1) + '"]');
      if (!panel || panel.querySelector(":scope > .tbt")) return;
      var d = document.createElement("details");
      d.className = "tbt"; d.setAttribute("data-n", n);
      var head = panel.querySelector(":scope > .stage-head");
      if (head && head.nextSibling) panel.insertBefore(d, head.nextSibling); else if (head) panel.appendChild(d); else panel.insertBefore(d, panel.firstChild);
      cards.push({ d: d, n: n, s: U.subs[n], first: i === 0 });
    });
    function paint() {
      var pub = getPub();
      if ((D.publishers || []).indexOf(pub) < 0 && pub !== BASE) pub = BASE;
      cards.forEach(function (c) {
        var open = c.d.open;
        c.d.innerHTML = "<summary><span class='tbt-tag'>교사만 보임</span> 📚 다른 교과서 · <span>" + mainLine(D, repo, c.s, pub) + "</span> " + sumBadges(c.s, U, c.first) + "</summary><div class='tbt-body'>" + body(D, repo, U, c.n, c.s, pub, c.first) + "</div>";
        c.d.open = open;
      });
    }
    paint();
    document.addEventListener("click", function (e) {
      var t = e.target;
      var pb = t.closest && t.closest(".tbt-pick button");
      if (pb) { var keep = pb.closest(".tbt"); setPub(pb.getAttribute("data-pub")); paint(); var again = keep && keep.querySelector('.tbt-pick button[data-pub="' + pb.getAttribute("data-pub") + '"]'); if (again) again.focus(); return; }
      var sb = t.closest && t.closest(".tbt-sb");
      if (sb && D.supp && D.supp[sb.getAttribute("data-supp")]) openSupp(D.supp[sb.getAttribute("data-supp")]);
    });
    window.addEventListener("storage", function (e) { if (e.key === KEY) paint(); });
  }
  try { fetch(ROOT + "data/textbooks.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(run).catch(function () {}); } catch (e) {}
})();
