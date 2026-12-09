/* 과학 수업 허브 · 단원 화면에 관련 영상(유튜브 「교실 너머 과학」) 카드를 자동으로 붙입니다.
 * 목록은 허브 data/videos.json (targets: pages·unit·n). 단원 index.html 끝에서 이 파일을 한 번 부릅니다.
 * 소단원 n 의 이야기 탭(data-panel = n-1) 마지막 장면 끝과, 칠판모드 탭(#board-wrap)의 n 번째 줄에 단추를 더합니다.
 * 같은 영상 주소가 이미 있으면 건너뜁니다. 목록을 못 읽으면 아무것도 하지 않습니다. */
/* 사이트 뿌리 주소를 모르는 화면(칠판 강의 등)은 이 파일 주소에서 찾는다(배포판의 깃허브 하위 주소에서도 맞게) */
window.STH_ROOT = window.STH_ROOT || (function (s) { try { return new URL("../", s.src).href; } catch (e) { return ""; } })(document.currentScript || {});
(function () {
  var HUB = "https://wmfsljy-coder.github.io/science-teacher-hub-qtrqwc/";
  var seg = location.pathname.split("/").filter(Boolean);
  if (seg.length < 2) return;
  var pages = seg[0], unit = seg[1];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function has(root, url) { return !!(root && root.querySelector('a[href="' + url + '"]')); }
  function vid(v) { return v.id || ((String(v.url || "").match(/(?:shorts\/|v=|youtu\.be\/|embed\/)([\w-]{11})/) || [])[1]) || ""; }
  /* 연결 종류(data/videos.json targets[].role): 핵심 = 성취기준과 바로 맞음, 도입 = 수업 시작 맛보기·적용. beyond = 교육과정 밖 내용 안내 */
  function chip(role) {
    if (role === "핵심") return "<span style='display:inline-block;margin-right:6px;padding:1px 6px;border-radius:6px;background:#0d9488;color:#fff;font-size:12px;font-weight:800;vertical-align:middle'>핵심</span>";
    if (role === "도입") return "<span style='display:inline-block;margin-right:6px;padding:0 5px;border-radius:6px;border:2px solid #f59e0b;color:#b45309;font-size:12px;font-weight:800;vertical-align:middle'>도입</span>";
    return "";
  }
  function beyondHtml(v, color) { return v.beyond ? "<span style='display:block;margin-top:4px;font-size:13px;line-height:1.45;font-weight:700;color:" + (color || "#b45309") + "'>📌 " + esc(v.beyond) + "</span>" : ""; }
  function byRole(a, b) { return (a.role === "도입" ? 1 : 0) - (b.role === "도입" ? 1 : 0); }

  /* 탭 목록 맨 위(00 들어가기 앞)에 '▶ 영상 모음' 탭: 이 단원에 걸린 영상을 소단원별로 보여 주고, 누르면 그 자리에서 틉니다(단원 화면을 떠나지 않음). */
  function videoTab(list) {
    if (!list.length || document.querySelector('.tab-btn[data-tab="vid"]')) return;
    var first = document.querySelector(".tab-btn"), firstPanel = document.querySelector(".tab-panel");
    if (!first || !firstPanel) return;
    var st = document.createElement("style");
    st.textContent =
      ".vt-sec{font-size:13px;font-weight:800;color:var(--teal,#0f766e);margin:22px 2px 8px;letter-spacing:.04em}" +
      ".vt-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;align-items:start}" +
      ".vt-card{background:var(--panel,#fff);border:1px solid var(--line,#e2e8f0);border-radius:14px;overflow:hidden}" +
      ".vt-head{display:flex;gap:12px;align-items:center;width:100%;padding:10px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:84px}" +
      ".vt-head:hover{background:var(--panel-2,#f8fafc)}.vt-head:focus-visible{outline:4px solid var(--teal,#14b8a6);outline-offset:-4px}" +
      ".vt-head img{width:64px;height:64px;border-radius:10px;object-fit:cover;flex:none;background:#0f172a}" +
      ".vt-t{display:block;font-size:16px;font-weight:700;line-height:1.35;word-break:keep-all}" +
      ".vt-s{display:block;margin-top:3px;font-size:13px;line-height:1.45;color:var(--mist,#64748b);word-break:keep-all}" +
      ".vt-play{flex:none;background:#dc2626;color:#fff;font-size:14px;font-weight:800;padding:7px 11px;border-radius:10px}" +
      ".vt-body{padding:0 12px 14px}.vt-body[hidden]{display:none}" +
      ".vt-frame{display:block;width:min(100%,360px);aspect-ratio:9/16;margin:0 auto;border:0;border-radius:12px;background:#000}" +
      ".vt-note{font-size:13.5px;line-height:1.6;color:var(--mist,#64748b);margin:10px 2px 0}" +
      ".vt-yt{display:inline-block;margin-top:8px;font-size:13px;font-weight:700;color:var(--mist,#64748b)}";
    document.head.appendChild(st);

    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "tab-btn"; btn.setAttribute("data-tab", "vid");
    btn.innerHTML = "<span class='num'>\u25B6</span> 영상 모음";
    first.parentNode.insertBefore(btn, first);

    var panel = document.createElement("section");
    panel.className = "tab-panel"; panel.setAttribute("data-panel", "vid"); panel.hidden = true;
    var html = "<div class='stage-head'><div class='eyebrow'>\u25B6 · 영상 모음</div><h2 class='display'>이 단원 관련 영상</h2>" +
      "<p>유튜브 「교실 너머 과학」의 짧은 정리 영상 " + list.map(function (x) { return x.id; }).filter(function (id, i, a) { return a.indexOf(id) === i; }).length + "편이에요. 영상을 누르면 이 자리에서 틀어져요. 이야기를 풀기 전에 맛보기로, 푼 뒤에 정리로 보면 좋아요.</p></div>";
    var secs = [];
    list.forEach(function (x) { if (secs.indexOf(x.n) < 0) secs.push(x.n); });
    secs.sort();
    secs.forEach(function (n) {
      var tb = document.querySelector('.tab-btn[data-sec="' + n + '"]');
      var name = tb ? tb.textContent.replace(/^\s*\d+\s*/, "").trim() : "";
      html += "<div class='vt-sec'>" + esc(n) + (name ? " " + esc(name) : "") + "</div><div class='vt-list'>";
      list.filter(function (x) { return x.n === n; }).sort(byRole).forEach(function (x) {
        var parts = String(x.v.title || "").split("|"), main = (parts[0] || "").trim(), sub = (parts[1] || "").trim();
        html += "<div class='vt-card' data-id='" + x.id + "'><button type='button' class='vt-head' aria-expanded='false'>" +
          "<img src='https://i.ytimg.com/vi/" + x.id + "/oardefault.jpg' alt='' loading='lazy' onerror=\"if(!this.dataset.fb){this.dataset.fb=1;this.src='https://i.ytimg.com/vi/" + x.id + "/default.jpg'}\">" +
          "<span style='flex:1;min-width:0'><span class='vt-t'>" + chip(x.role) + esc(main) + "</span><span class='vt-s'>" + esc([sub, x.v.dur].filter(Boolean).join(" · ")) + "</span>" + beyondHtml(x.v) + "</span>" +
          "<span class='vt-play'>\u25B6 보기</span></button><div class='vt-body' hidden></div></div>";
      });
      html += "</div>";
    });
    panel.innerHTML = html;
    firstPanel.parentNode.insertBefore(panel, firstPanel);

    /* 한 번에 한 편만 틀기 */
    function closeAll() {
      Array.prototype.forEach.call(panel.querySelectorAll(".vt-card"), function (c) {
        var b = c.querySelector(".vt-body"); b.hidden = true; b.innerHTML = "";
        c.querySelector(".vt-head").setAttribute("aria-expanded", "false");
        c.querySelector(".vt-play").textContent = "\u25B6 보기";
      });
    }
    Array.prototype.forEach.call(panel.querySelectorAll(".vt-card"), function (c) {
      var id = c.getAttribute("data-id"), x = list.filter(function (y) { return y.id === id; })[0];
      c.querySelector(".vt-head").addEventListener("click", function () {
        var body = c.querySelector(".vt-body"), open = !body.hidden;
        closeAll();
        if (open) return;
        body.innerHTML = "<iframe class='vt-frame' src='https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0&playsinline=1' title='" + esc(x.v.title) + "' allow='autoplay; encrypted-media; picture-in-picture; fullscreen' allowfullscreen></iframe>" +
          (x.v.note ? "<p class='vt-note'>" + esc(x.v.note) + "</p>" : "") +
          "<a class='vt-yt' href='https://youtube.com/shorts/" + id + "' target='_blank' rel='noopener'>유튜브에서 열기 ↗</a>";
        body.hidden = false;
        this.setAttribute("aria-expanded", "true");
        c.querySelector(".vt-play").textContent = "\u25A0 닫기";
      });
    });

    function openVid() {
      Array.prototype.forEach.call(document.querySelectorAll(".tab-btn"), function (b) { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
      Array.prototype.forEach.call(document.querySelectorAll(".tab-panel"), function (p) { p.hidden = p !== panel; });
      btn.classList.add("active"); btn.setAttribute("aria-selected", "true");
      window.scrollTo(0, 0);
      window.dispatchEvent(new CustomEvent("tab-shown", { detail: "vid" }));
    }
    btn.addEventListener("click", openVid);
    /* 다른 탭을 누르면 영상 탭을 닫고 틀던 영상도 멈춤 */
    document.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest(".tab-btn") : null;
      if (!b || b === btn) return;
      btn.classList.remove("active"); btn.setAttribute("aria-selected", "false"); panel.hidden = true; closeAll();
    }, true);
    if (/^#videos?$/.test(location.hash)) openVid();
  }

  /* 칠판 강의 화면(board-0N.html): 왼쪽 아래 '▶ 관련 영상' 단추 → 화면 위에 세로 플레이어로 틀기(칠판을 떠나지 않음).
     열려 있는 동안에는 칠판 넘기기 자판(→ Space 등)을 막고, Esc · ✕ 로 닫는다. 학교 망에서 유튜브가 막히면 '유튜브에서 열기'로. */
  function boardVideos(list) {
    if (!list.length || document.querySelector(".bv-btn")) return;
    var st = document.createElement("style");
    st.textContent =
      ".bv-btn{position:fixed;left:22px;bottom:22px;z-index:60;display:flex;align-items:center;gap:8px;min-height:52px;padding:0 18px;border:0;border-radius:999px;background:#dc2626;color:#fff;font:800 18px/1 inherit;font-family:inherit;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.35)}" +
      ".bv-btn:hover{background:#b91c1c}.bv-btn:focus-visible{outline:4px solid #fde68a;outline-offset:3px}" +
      ".bv-ov{position:fixed;inset:0;z-index:80;background:rgba(2,6,23,.88);display:flex;align-items:center;justify-content:center;gap:24px;padding:24px}" +
      ".bv-ov[hidden]{display:none}.bv-player{height:min(86vh,900px);aspect-ratio:9/16;background:#000;border-radius:16px;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.5)}" +
      ".bv-player iframe{width:100%;height:100%;border:0}" +
      ".bv-side{display:flex;flex-direction:column;gap:10px;max-width:340px;color:#e2e8f0}" +
      ".bv-t{font-size:22px;font-weight:800;line-height:1.35;word-break:keep-all}.bv-n{font-size:15px;line-height:1.5;color:#cbd5e1;word-break:keep-all}" +
      ".bv-pick{display:flex;gap:10px;align-items:center;padding:8px;border:2px solid #334155;border-radius:12px;background:#0f172a;color:#e2e8f0;font:700 15px/1.35 inherit;font-family:inherit;text-align:left;cursor:pointer}" +
      ".bv-pick[aria-current=true]{border-color:#f87171}.bv-pick img{width:48px;height:48px;border-radius:8px;object-fit:cover;flex:none}" +
      ".bv-a{color:#fca5a5;font-weight:700;font-size:15px}.bv-x{position:absolute;top:18px;right:22px;width:52px;height:52px;border:0;border-radius:50%;background:#1e293b;color:#fff;font-size:26px;cursor:pointer}" +
      "@media print{.bv-btn,.bv-ov{display:none!important}}";
    document.head.appendChild(st);
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "bv-btn";
    btn.textContent = "\u25B6 \uAD00\uB828 \uC601\uC0C1" + (list.length > 1 ? " " + list.length : "");
    btn.title = "\uC774 \uC18C\uB2E8\uC6D0 \uC720\uD29C\uBE0C \uC601\uC0C1(\uAD50\uC2E4 \uB108\uBA38 \uACFC\uD559)";
    var ov = document.createElement("div");
    ov.className = "bv-ov"; ov.hidden = true; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "\uAD00\uB828 \uC601\uC0C1");
    ov.innerHTML = '<div class="bv-player"></div><div class="bv-side"></div><button type="button" class="bv-x" aria-label="\uB2EB\uAE30">\u2715</button>';
    document.body.appendChild(btn); document.body.appendChild(ov);
    var player = ov.querySelector(".bv-player"), side = ov.querySelector(".bv-side");
    function show(i) {
      var it = list[i];
      player.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + it.id + '?autoplay=1&rel=0&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="' + esc(it.v.title) + '"></iframe>';
      var h = '<div class="bv-t">' + chip(it.role) + esc(it.v.title) + '</div><div class="bv-n">' + esc(it.v.note || "") + (it.v.dur ? " (" + esc(it.v.dur) + ")" : "") + beyondHtml(it.v, "#fcd34d") + "</div>";
      if (list.length > 1) list.forEach(function (o, j) { h += '<button type="button" class="bv-pick" data-i="' + j + '"' + (j === i ? ' aria-current="true"' : "") + '><img alt="" src="https://i.ytimg.com/vi/' + o.id + '/hqdefault.jpg">' + (o.role ? esc(o.role) + " · " : "") + esc(o.v.label || o.v.title) + "</button>"; });
      h += '<a class="bv-a" href="' + esc(it.v.url) + '" target="_blank" rel="noopener">\uC720\uD29C\uBE0C\uC5D0\uC11C \uC5F4\uAE30 \u2197</a>';
      side.innerHTML = h;
    }
    function open() { ov.hidden = false; show(0); ov.querySelector(".bv-x").focus(); }
    function close() { ov.hidden = true; player.innerHTML = ""; btn.focus(); }
    btn.addEventListener("click", open);
    ov.addEventListener("click", function (e) {
      var p = e.target.closest(".bv-pick"); if (p) { show(+p.getAttribute("data-i")); return; }
      if (e.target.closest(".bv-x") || e.target === ov) close();
    });
    /* 열려 있을 때 칠판 자판 조작을 막는다(캡처 단계에서 먼저 받음) */
    window.addEventListener("keydown", function (e) {
      if (ov.hidden) return;
      if (e.key === "Escape") close();
      if (e.key !== "Tab") { e.stopImmediatePropagation(); if (e.key !== "Enter" && e.key !== " ") e.preventDefault(); }
    }, true);
  }

  /* ── 시뮬레이션(허브 data/sims.json — _tools/make_sims.mjs 가 만듦) ──
     칠판 강의 화면: 왼쪽 아래 '🧪 시뮬레이션' 단추 → 칠판 위에 크게 띄워 교사가 바로 조작(영상 단추와 같은 방식).
     단원 화면 칠판 탭 줄: '🧪 시뮬레이션 N' → 자료실에서 그 소단원 시뮬레이션만 모아 보기. */
  function boardSims(list) {
    if (!list.length || document.querySelector(".bs-btn")) return;
    var st = document.createElement("style");
    st.textContent =
      ".bs-btn{position:fixed;bottom:22px;z-index:60;display:flex;align-items:center;gap:8px;min-height:52px;padding:0 18px;border:0;border-radius:999px;background:#0d9488;color:#fff;font:800 18px/1 inherit;font-family:inherit;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.35)}" +
      ".bs-btn:hover{background:#0f766e}.bs-btn:focus-visible{outline:4px solid #fde68a;outline-offset:3px}" +
      ".bs-ov{position:fixed;inset:0;z-index:80;background:#020617;display:flex;gap:16px;padding:16px 16px 16px 16px}" +
      ".bs-ov[hidden]{display:none}.bs-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}" +
      ".bs-player{position:relative;flex:1;min-height:0;background:#fff;border-radius:14px;overflow:hidden}.bs-player iframe{position:absolute;left:0;top:0;width:100%;height:100%;border:0;display:block}" +
      ".bs-cap{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;color:#e2e8f0;font-size:16px;line-height:1.4;padding-right:64px}" +
      ".bs-cap b{font-size:20px}.bs-cap a{color:#5eead4;font-weight:800}.bs-cap span{color:#94a3b8;font-size:14px}" +
      ".bs-side{width:290px;flex:none;display:flex;flex-direction:column;gap:8px;overflow:auto;padding-top:60px}" +
      ".bs-pick{display:block;width:100%;padding:10px 12px;border:2px solid #334155;border-radius:12px;background:#0f172a;color:#e2e8f0;font:700 15px/1.35 inherit;font-family:inherit;text-align:left;cursor:pointer;word-break:keep-all}" +
      ".bs-pick small{display:block;margin-top:3px;color:#94a3b8;font-size:12px;font-weight:700}" +
      ".bs-pick[aria-current=true]{border-color:#2dd4bf;background:#134e4a}" +
      ".bs-x{position:absolute;top:14px;right:18px;width:52px;height:52px;border:0;border-radius:50%;background:#1e293b;color:#fff;font-size:26px;cursor:pointer;z-index:2}" +
      "@media (max-width:800px){.bs-ov{flex-direction:column}.bs-side{width:auto;max-height:30vh;padding-top:0}}" +
      "@media print{.bs-btn,.bs-ov{display:none!important}}";
    document.head.appendChild(st);
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "bs-btn";
    btn.textContent = "\uD83E\uDDEA \uC2DC\uBBAC\uB808\uC774\uC158" + (list.length > 1 ? " " + list.length : "");
    btn.title = list.map(function (s) { return s.title + " (" + s.site + ")"; }).join("\n");
    function place() { var vb = document.querySelector(".bv-btn"); btn.style.left = vb ? (vb.getBoundingClientRect().right + 12) + "px" : "22px"; }
    var ov = document.createElement("div");
    ov.className = "bs-ov"; ov.hidden = true; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "\uC2DC\uBBAC\uB808\uC774\uC158");
    ov.innerHTML = '<div class="bs-main"><div class="bs-cap"></div><div class="bs-player"></div></div>' + (list.length > 1 ? '<div class="bs-side"></div>' : "") + '<button type="button" class="bs-x" aria-label="\uB2EB\uAE30">\u2715</button>';
    document.body.appendChild(btn); document.body.appendChild(ov);
    place(); setTimeout(place, 600); setTimeout(place, 2000); window.addEventListener("resize", place);
    var player = ov.querySelector(".bs-player"), cap = ov.querySelector(".bs-cap"), side = ov.querySelector(".bs-side");
    function show(i) {
      var s = list[i];
      player.innerHTML = '<iframe src="' + esc(s.url) + '" title="' + esc(s.title) + '" allow="fullscreen; autoplay" allowfullscreen></iframe>';
      /* 책 모양 CSAi(화학·생명·전기): 띄울 자리가 950px 이상이면 왼쪽 목차·위 머리글을 잘라 실험 화면만 */
      var fr = player.firstChild;
      if (s.crop && player.clientWidth >= 950) { fr.style.left = -s.crop.l + "px"; fr.style.top = -s.crop.t + "px"; fr.style.width = "calc(100% + " + s.crop.l + "px)"; fr.style.height = "calc(100% + " + s.crop.t + "px)"; }
      cap.innerHTML = "<b>" + esc(s.title) + "</b><span>" + esc(s.site) + "</span>" + '<a href="' + esc(s.open || s.url) + '" target="_blank" rel="noopener">\uC0C8 \uCC3D\uC5D0\uC11C \uC5F4\uAE30 \u2197</a>' +
        (s.note ? '<span style="flex-basis:100%;color:#cbd5e1">' + esc(s.note) + "</span>" : "");
      if (side) {
        var h = "";
        list.forEach(function (o, j) { h += '<button type="button" class="bs-pick" data-i="' + j + '"' + (j === i ? ' aria-current="true"' : "") + ">" + esc(o.title) + "<small>" + esc(o.site) + "</small></button>"; });
        side.innerHTML = h;
      }
    }
    function open() { var vo = document.querySelector(".bv-ov"); if (vo && !vo.hidden) return; ov.hidden = false; show(0); ov.querySelector(".bs-x").focus(); }
    function close() { ov.hidden = true; player.innerHTML = ""; btn.focus(); }
    btn.addEventListener("click", open);
    ov.addEventListener("click", function (e) {
      var p = e.target.closest(".bs-pick"); if (p) { show(+p.getAttribute("data-i")); return; }
      if (e.target.closest(".bs-x")) close();
    });
    /* 열려 있을 때 칠판 넘기기 자판을 막는다(시뮬레이션 안 자판은 iframe 이 따로 받음) */
    window.addEventListener("keydown", function (e) {
      if (ov.hidden) return;
      if (e.key === "Escape") close();
      if (e.key !== "Tab") { e.stopImmediatePropagation(); if (e.key !== "Enter" && e.key !== " ") e.preventDefault(); }
    }, true);
    if (/[?&]sim=1/.test(location.search)) open();
  }
  function runSims(d) {
    if (!d || !d.sims) return;
    var bm = location.pathname.match(/board-(\d\d)\.html$/);
    var tgOf = function (s, n) { return (s.targets || []).filter(function (t) { return t.pages === pages && t.unit === unit && t.n === n; })[0]; };
    /* 단원 모아 보기 수: 중복으로 뺀 것(hide) 제외 · 칠판: make_sims.mjs 가 고른 최대 3개(board 순서) */
    var mine = function (n) { return d.sims.filter(function (s) { var t = tgOf(s, n); return t && !t.hide; }); };
    if (bm) {
      boardSims(d.sims.filter(function (s) { var t = tgOf(s, bm[1]); return t && t.board; }).sort(function (a, b) { return tgOf(a, bm[1]).board - tgOf(b, bm[1]).board; }));
      return;
    }
    var rows = document.querySelectorAll("#board-wrap .board-row");
    Array.prototype.forEach.call(rows, function (row, i) {
      var n = (i < 9 ? "0" : "") + (i + 1), l = mine(n);
      if (!l.length || row.querySelector(".bs-link")) return;
      var repo = (l[0].targets.filter(function (t) { return t.pages === pages; })[0] || {}).repo || pages;
      var br = row.querySelector(".btn-row") || row;
      var a = document.createElement("a");
      a.className = "btn bs-link"; a.target = "_blank"; a.rel = "noopener"; a.style.textDecoration = "none";
      a.href = HUB + "resources/#sim=" + repo + "/" + unit + "/" + n;
      a.textContent = "\uD83E\uDDEA \uC2DC\uBBAC\uB808\uC774\uC158 " + l.length;
      a.title = l.map(function (s) { return s.title; }).join("\n");
      br.appendChild(a);
    });
  }
  try { fetch(HUB + "data/sims.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(runSims).catch(function () {}); } catch (e) {}

  function run(d) {
    if (!d || !d.videos) return;
    var bm = location.pathname.match(/board-(\d\d)\.html$/);
    if (bm) {
      var bl = [];
      d.videos.slice().reverse().forEach(function (v) {
        var id = vid(v); if (!id) return;
        (v.targets || []).forEach(function (tg) { if (tg.pages === pages && tg.unit === unit && String(tg.n) === bm[1]) bl.push({ v: v, id: id, role: tg.role || "" }); });
      });
      boardVideos(bl.sort(byRole));
      return;
    }
    var mine = [];
    d.videos.slice().reverse().forEach(function (v) {
      var id = vid(v); if (!id) return;
      (v.targets || []).forEach(function (tg) {
        if (tg.pages === pages && tg.unit === unit && tg.n) mine.push({ v: v, id: id, n: String(tg.n), role: tg.role || "" });
      });
    });
    videoTab(mine);
    d.videos.forEach(function (v) {
      (v.targets || []).forEach(function (tg) {
        if (tg.pages !== pages || tg.unit !== unit) return;
        var n = parseInt(tg.n, 10); if (!n) return;
        var panel = document.querySelector('section.tab-panel[data-panel="' + (n - 1) + '"]');
        if (panel && !has(panel, v.url)) {
          var scenes = panel.querySelectorAll("section.scene");
          var host = scenes.length ? scenes[scenes.length - 1] : panel;
          var card = document.createElement("div");
          card.className = "info-card"; card.setAttribute("data-video", v.id || ""); card.style.margin = "0 0 14px";
          card.innerHTML = "\uD83C\uDFAC " + chip(tg.role) + "<b>" + (tg.role === "도입" ? "더 생각해 볼 영상" : "영상으로 다시 보기") + "</b> — 「" + esc(v.title) + "」" + (v.dur ? " (" + esc(v.dur) + ", 교실 너머 과학)" : "") +
            "<br>" + esc(v.note || "이야기를 먼저 해결한 뒤에 보면 정리에 도움이 됩니다.") + beyondHtml(v) +
            '<br><a class="btn primary" href="' + esc(v.url) + '" target="_blank" rel="noopener" style="display:inline-block;margin-top:10px;text-decoration:none">\u25B6 유튜브에서 영상 보기</a>';
          var sc = host.querySelector(":scope > .stage-card");
          if (sc) host.insertBefore(card, sc); else host.appendChild(card);
        }
        var rows = document.querySelectorAll("#board-wrap .board-row");
        var row = rows[n - 1];
        if (row && !has(row, v.url)) {
          var br = row.querySelector(".btn-row") || row;
          var a = document.createElement("a");
          a.className = "btn"; a.href = v.url; a.target = "_blank"; a.rel = "noopener"; a.style.textDecoration = "none";
          a.textContent = "\u25B6\uFE0F " + (tg.role ? tg.role + " · " : "") + (v.label || "유튜브 영상");
          br.appendChild(a);
        }
      });
    });
  }
  try { fetch(HUB + "data/videos.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(run).catch(function () {}); } catch (e) {}
})();
