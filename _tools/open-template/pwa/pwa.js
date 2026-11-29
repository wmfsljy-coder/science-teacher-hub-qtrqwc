/* 과학 수업 허브 — 앱으로 쓰기(설치·인터넷 없이 쓰기·새 버전 알림)와 '우리 반 연결하기'(?c=) 도우미.
 * build_open.mjs 가 사이트 뿌리 pwa.js 로 쓰고, 모든 화면(허브·단원·칠판·교사 화면)이 부릅니다. 이 파일은 고치지 마세요.
 * 주소는 모두 이 파일 위치(사이트 뿌리) 기준이라 /science-hub-open/, /, 복사한 저장소 어디서나 같게 돕니다.
 * 학생 기록(localStorage 의 sth-<단원> 등)은 읽지도 지우지도 않습니다. 이 파일이 쓰는 값:
 *   shn-pwa-ver(마지막으로 본 버전) · sth-class-conn(이 기기의 반 연결) · sth-teacher(연결 시험에 성공한 교사 기기) · sth-me 의 cls(학생이 연결을 받아들였을 때 반 코드만) */
(function () {
  "use strict";
  if (window.sthPwa) return;
  var ROOT = (function (s) { try { return new URL("./", s.src).href; } catch (e) { return new URL("./", location.href).href; } })(document.currentScript || {});
  var TOP = window.top === window;
  var CONN = "sth-class-conn";
  var ID_RE = /^AKfy[0-9A-Za-z_-]{20,200}$/;
  var URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/(AKfy[0-9A-Za-z_-]{20,200})\/exec$/;
  var OKPROTO = location.protocol === "https:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var HAS_SW = "serviceWorker" in navigator && OKPROTO;
  var HAS_CACHE = typeof caches !== "undefined" && OKPROTO;
  var PREFIX = "sth-pwa:" + new URL(ROOT).pathname + ":";

  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { return null; }
  }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function mb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(n / 1024)) + "KB"; }

  /* ---------- 모양(한 번만) ---------- */
  var CSS = ".sthp-toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483000;display:flex;gap:12px;align-items:center;max-width:calc(100vw - 24px);padding:12px 16px;border-radius:14px;background:#0f172a;color:#fff;font:700 15px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.3)}"
    + ".sthp-toast a{color:#5eead4;text-decoration:underline}.sthp-toast button{all:unset;cursor:pointer;padding:4px 8px;border-radius:8px;color:#cbd5e1}.sthp-toast button:focus-visible{outline:3px solid #5eead4}"
    + ".sthp-box{margin-top:6px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font:600 14px/1.4 system-ui,sans-serif;color:#334155}.dark .sthp-box{color:#cbd5e1}"
    + ".sthp-btn{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:12px;border:2px solid #cbd5e1;background:#fff;color:#0f172a;font:800 14px system-ui,sans-serif;cursor:pointer}"
    + ".sthp-btn:hover{border-color:#0d9488}.sthp-btn:focus-visible{outline:4px solid #14b8a6}.sthp-btn[disabled]{opacity:.55;cursor:default}"
    + ".sthp-btn.main{background:#0f766e;border-color:#0f766e;color:#fff}.dark .sthp-btn{background:#0f172a;color:#e2e8f0;border-color:#475569}.dark .sthp-btn.main{background:#14b8a6;border-color:#14b8a6;color:#020617}"
    + ".sthp-bar{flex-basis:100%;height:8px;border-radius:99px;background:#e2e8f0;overflow:hidden}.dark .sthp-bar{background:#334155}.sthp-bar>i{display:block;height:100%;width:0;background:#14b8a6;transition:width .2s}"
    + ".sthp-off{margin:0;padding:12px 20px;border-top:1px solid #e2e8f0}.dark .sthp-off{border-color:#334155}@media(min-width:640px){.sthp-off{padding:12px 28px}}"
    + ".sthp-tip{flex-basis:100%;font-weight:700;color:#0f766e}.dark .sthp-tip{color:#5eead4}"
    + ".sthp-dlg{position:fixed;inset:0;margin:auto;height:fit-content;border:0;border-radius:18px;padding:22px;max-width:min(440px,calc(100vw - 32px));font:600 16px/1.5 system-ui,sans-serif;color:#0f172a;background:#fff}.sthp-dlg::backdrop{background:rgba(2,6,23,.6)}"
    + ".sthp-dlg h2{margin:0 0 8px;font-size:20px;font-weight:800}.sthp-dlg p{margin:6px 0}.sthp-dlg .row{display:flex;gap:8px;justify-content:flex-end;margin-top:16px}";
  function style() {
    if (document.getElementById("sthp-css")) return;
    var s = el("style", { id: "sthp-css" });
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------- 짧은 알림 ---------- */
  function toast(html, ms) {
    if (!TOP || !document.body) return;
    style();
    var old = document.querySelector(".sthp-toast");
    if (old) old.remove();
    var t = el("div", { class: "sthp-toast", role: "status", "aria-live": "polite" });
    var span = el("span");
    span.innerHTML = html;
    var x = el("button", { type: "button", "aria-label": "알림 닫기" }, "✕");
    x.addEventListener("click", function () { t.remove(); });
    t.appendChild(span);
    t.appendChild(x);
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 10000);
    return t;
  }

  /* ---------- 서비스 워커(설치 가능한 앱 + 인터넷 없이) ---------- */
  function swVersion() {
    return new Promise(function (res) {
      var c = HAS_SW && navigator.serviceWorker.controller;
      if (!c) return res(null);
      var ch = new MessageChannel(), done = false;
      var t = setTimeout(function () { if (!done) res(null); }, 3000);
      ch.port1.onmessage = function (e) { done = true; clearTimeout(t); res(e.data && e.data.version); };
      c.postMessage({ type: "sth-version" }, [ch.port2]);
    });
  }
  function siteVersion() {
    return swVersion().then(function (v) {
      if (v) return v;
      return fetch(ROOT + "version.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { return j.version; }).catch(function () { return null; });
    });
  }
  function checkUpdated() {
    swVersion().then(function (v) {
      if (!v) return;
      var old = ls("shn-pwa-ver");
      if (old && old !== v && TOP) toast('새 버전이 적용됐어요 · <a href="' + ROOT + 'changelog/">바뀐 점 보기</a>');
      ls("shn-pwa-ver", v);
    });
  }
  if (HAS_SW) {
    navigator.serviceWorker.register(ROOT + "sw.js", { scope: ROOT, updateViaCache: "none" }).catch(function () {});
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      /* 처음 설치면 조용히 기억만. 새 버전이면 다음에 화면을 열 때 알림 */
      if (!ls("shn-pwa-ver")) swVersion().then(function (v) { if (v) ls("shn-pwa-ver", v); });
    });
    checkUpdated();
  }

  /* ---------- 앱 설치 단추(첫 화면 [data-pwa-install]) ---------- */
  var deferred = null;
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function standalone() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; paintInstall(); });
  window.addEventListener("appinstalled", function () { deferred = null; ls("shn-pwa-installed", "1"); paintInstall(); });
  function paintInstall() {
    var spots = document.querySelectorAll("[data-pwa-install]");
    for (var i = 0; i < spots.length; i++) {
      var s = spots[i];
      var mode = standalone() || ls("shn-pwa-installed") === "1" && !deferred ? "" : deferred ? "prompt" : IOS ? "ios" : "";
      if (s.__sthMode === mode) continue;
      s.__sthMode = mode; /* React 가 그린 자리라 속성 대신 JS 값으로 기억 */
      s.innerHTML = "";
      if (!mode) continue;
      style();
      var box = el("div", { class: "sthp-box" });
      var b = el("button", { type: "button", class: "sthp-btn main" }, "📲 앱 설치");
      box.appendChild(b);
      if (mode === "prompt") {
        box.appendChild(el("span", null, "홈 화면·바탕 화면에서 바로 열고, 내려받은 과목은 인터넷 없이도 씁니다."));
        b.addEventListener("click", function () {
          if (!deferred) return;
          deferred.prompt();
          deferred.userChoice.then(function (r) { if (r && r.outcome === "accepted") ls("shn-pwa-installed", "1"); deferred = null; paintInstall(); });
        });
      } else {
        var tip = el("p", { class: "sthp-tip", hidden: "" }, "Safari 아래쪽(아이패드는 위쪽) 공유 단추(⬆︎) → '홈 화면에 추가' 를 누르세요.");
        b.setAttribute("aria-expanded", "false");
        b.addEventListener("click", function () { var open = tip.hasAttribute("hidden"); if (open) tip.removeAttribute("hidden"); else tip.setAttribute("hidden", ""); this.setAttribute("aria-expanded", String(open)); });
        box.appendChild(tip);
      }
      s.appendChild(box);
    }
  }

  /* ---------- 이 과목 인터넷 없이 쓰기([data-pwa-offline="<과목 폴더>"]) ---------- */
  var manifestP = null;
  function offManifest(fresh) {
    if (!manifestP || fresh) manifestP = fetch(ROOT + "offline-manifest.json", { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function (e) { manifestP = null; throw e; });
    return manifestP;
  }
  function offName(repo) { return PREFIX + "off:" + repo; }
  function offMeta(repo) {
    return caches.has(offName(repo)).then(function (has) {
      if (!has) return null;
      return caches.open(offName(repo)).then(function (c) { return c.match(ROOT + "__offline-meta"); }).then(function (r) { return r ? r.json() : null; });
    }).catch(function () { return null; });
  }
  var busy = {};
  function download(repo, onProgress) {
    return offManifest(true).then(function (m) {
      var sub = m.subjects && m.subjects[repo];
      if (!sub) throw new Error("목록에 없는 과목");
      return caches.open(offName(repo)).then(function (c) {
        var list = sub.files, i = 0, done = 0, bytes = 0, fail = 0;
        function next() {
          if (i >= list.length) return Promise.resolve();
          var f = list[i++];
          return fetch(ROOT + f.p, { cache: "no-cache" }).then(function (r) {
            if (!r.ok || r.redirected) { fail++; return; }
            var puts = [c.put(ROOT + f.p, r.clone())];
            if (/(^|\/)index\.html$/.test(f.p)) puts.push(c.put(ROOT + f.p.replace(/index\.html$/, ""), r.clone()));
            return Promise.all(puts);
          }).catch(function () { fail++; }).then(function () {
            done++; bytes += f.s || 0;
            if (onProgress) onProgress(done, list.length, bytes, sub.bytes);
            return next();
          });
        }
        var workers = [];
        for (var k = 0; k < 6; k++) workers.push(next());
        return Promise.all(workers).then(function () {
          if (fail > list.length / 10) throw new Error("파일 " + fail + "개를 받지 못했습니다(인터넷 연결 확인)");
          var meta = { repo: repo, version: m.version, files: list.length, bytes: sub.bytes, at: Date.now(), fail: fail };
          return c.put(ROOT + "__offline-meta", new Response(JSON.stringify(meta), { headers: { "Content-Type": "application/json" } })).then(function () { return meta; });
        });
      });
    });
  }
  function removeOffline(repo) { return caches.delete(offName(repo)); }

  function paintOffline(s) {
    var repo = s.getAttribute("data-pwa-offline");
    if (!repo || !HAS_CACHE) return;
    if (s.__sthReady) return;
    s.__sthReady = true;
    style();
    var box = el("div", { class: "sthp-box sthp-off", role: "group", "aria-label": "인터넷 없이 쓰기" });
    var get = el("button", { type: "button", class: "sthp-btn main" }, "📥 이 과목 인터넷 없이 쓰기(내려받기)");
    var del = el("button", { type: "button", class: "sthp-btn", hidden: "" }, "🗑 지우기");
    var msg = el("span", { "aria-live": "polite" });
    var bar = el("div", { class: "sthp-bar", hidden: "" });
    var fill = el("i");
    bar.appendChild(fill);
    box.appendChild(get); box.appendChild(del); box.appendChild(msg); box.appendChild(bar);
    s.innerHTML = "";
    s.appendChild(box);
    function show() {
      Promise.all([offMeta(repo), offManifest().catch(function () { return null; })]).then(function (r) {
        var meta = r[0], m = r[1], sub = m && m.subjects && m.subjects[repo];
        if (busy[repo]) return;
        bar.hidden = true;
        get.disabled = false;
        if (meta) {
          var old = m && meta.version !== m.version;
          get.textContent = old ? "🔄 새 버전으로 다시 받기" : "🔄 다시 받기";
          del.hidden = false;
          var d = new Date(meta.at);
          msg.textContent = (old ? "예전 버전이 저장되어 있어요" : "✓ 이 기기에서 인터넷 없이 쓸 수 있어요") + " · " + mb(meta.bytes || 0) + " · " + (d.getMonth() + 1) + "월 " + d.getDate() + "일 받음";
        } else {
          get.textContent = "📥 이 과목 인터넷 없이 쓰기(내려받기)";
          del.hidden = true;
          msg.textContent = sub ? "약 " + mb(sub.bytes) + " · 파일 " + sub.files.length + "개 · 이 기기에만 저장" : navigator.onLine === false ? "인터넷이 될 때 내려받을 수 있어요" : "";
        }
      });
    }
    get.addEventListener("click", function () {
      if (busy[repo]) return;
      busy[repo] = true;
      get.disabled = true; del.hidden = true; bar.hidden = false; fill.style.width = "0";
      msg.textContent = "내려받는 중…";
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      download(repo, function (n, total, b, all) {
        var pct = Math.round((n / total) * 100);
        fill.style.width = pct + "%";
        msg.textContent = "내려받는 중 " + pct + "% (" + mb(b) + " / " + mb(all) + ")";
      }).then(function () { busy[repo] = false; show(); }, function (e) {
        busy[repo] = false; show();
        setTimeout(function () { msg.textContent = "내려받지 못했어요 — " + (e && e.message ? e.message : "인터넷 연결을 확인하세요"); }, 50);
      });
    });
    del.addEventListener("click", function () {
      if (!confirm("이 기기에 내려받은 이 과목 화면을 지울까요? (학습 기록은 지워지지 않습니다)")) return;
      removeOffline(repo).then(show);
    });
    show();
  }
  /* 아래쪽 한 줄([data-pwa-conn]): 이 기기가 connect/ 로 연결돼 있으면 누구 반인지 + 연결 끊기 */
  function paintConn() {
    var spots = document.querySelectorAll("[data-pwa-conn]"), c = getConn(), key = c ? c.id + "|" + c.at : "";
    for (var i = 0; i < spots.length; i++) {
      var s = spots[i];
      if (s.__sthConn === key) continue;
      s.__sthConn = key;
      s.innerHTML = "";
      if (!c) continue;
      s.appendChild(document.createTextNode(" · 이 기기 반 연결: " + who(c) + " "));
      var b = el("button", { type: "button", style: "all:unset;cursor:pointer;text-decoration:underline;font-weight:700" }, "연결 끊기");
      b.addEventListener("click", function () {
        if (!confirm("이 기기의 반 연결을 끊을까요? (이 기기의 학습 기록은 그대로)")) return;
        clearConn();
        location.reload();
      });
      s.appendChild(b);
    }
  }
  function paintAll() {
    if (!document.body) return;
    paintInstall();
    paintConn();
    var spots = document.querySelectorAll("[data-pwa-offline]");
    for (var i = 0; i < spots.length; i++) paintOffline(spots[i]);
  }

  /* ---------- 우리 반 연결(이 기기) ---------- */
  function getConn() { try { var c = JSON.parse(ls(CONN) || "null"); return c && c.url && ID_RE.test(c.id || "") ? c : null; } catch (e) { return null; } }
  function urlOf(id) { return "https://script.google.com/macros/s/" + id + "/exec"; }
  function info(id) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    return fetch(urlOf(id) + "?action=info", { cache: "no-store", signal: ctl ? ctl.signal : undefined, credentials: "omit" })
      .then(function (r) { if (!r.ok) throw new Error("웹 앱이 " + r.status + " 으로 답했습니다"); return r.text(); })
      .then(function (s) {
        var j; try { j = JSON.parse(s); } catch (e) { throw new Error("과학 허브 뒷단이 아닙니다(답이 JSON 이 아님 — 배포 '모든 사용자' 확인)"); }
        if (!j || j.ok !== true || j.app !== "science-hub-open") throw new Error("과학 허브 뒷단이 아닙니다(info 답이 다름)");
        return {
          url: urlOf(id), id: id,
          school: String(j.school || "").slice(0, 40), teacher: String(j.teacher || "").slice(0, 20),
          classes: (Array.isArray(j.classes) ? j.classes : []).map(function (c) { return Array.isArray(c) ? { v: String(c[0]), t: String(c[1] || c[0]) } : { v: String(c.v || c), t: String(c.t || c.v || c) }; }).filter(function (c) { return c.v; }).slice(0, 60),
          login: j.login === true,
        };
      })
      .catch(function (e) {
        if (e && e.name === "AbortError") throw new Error("답이 너무 늦습니다(15초)");
        if (e && e.name === "TypeError") throw new Error("웹 앱에 닿지 못했습니다(주소가 없거나 인터넷이 끊김)");
        throw e;
      })
      .then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }
  function saveConn(c) { c.at = Date.now(); ls(CONN, JSON.stringify(c)); return c; }
  function clearConn() { ls(CONN, null); }
  function setMyClass(cls) {
    if (!cls) return;
    var me = {};
    try { me = JSON.parse(ls("sth-me") || "{}") || {}; } catch (e) { me = {}; }
    me.cls = String(cls).replace(/\s+/g, " ").trim().slice(0, 12);
    ls("sth-me", JSON.stringify(me));
  }
  function who(c) { return ((c.school ? c.school + " " : "") + (c.teacher ? c.teacher + " 선생님" : "선생님")).trim(); }
  function stripParams() {
    try { var u = new URL(location.href); u.searchParams.delete("c"); u.searchParams.delete("cls"); history.replaceState(history.state, "", u.pathname + (u.search ? u.search : "") + u.hash); } catch (e) {}
  }
  /* class-config.js 를 아직 안 읽은 화면(허브)에서는 읽어 둠 — 허브 메뉴(ClassConnect)도 같은 <script> 를 씀 */
  function classConfig() {
    return new Promise(function (res) {
      if (typeof window.STH_SHARE_URL === "string") return res();
      var s = document.querySelector("script[data-class-config]");
      if (s && s.dataset.state) return res();
      if (!s) {
        s = el("script", { src: ROOT + "class-config.js", "data-class-config": "1" });
        s.addEventListener("load", function () { s.dataset.state = "load"; });
        s.addEventListener("error", function () { s.dataset.state = "error"; });
        document.head.appendChild(s);
      }
      s.addEventListener("load", function () { res(); });
      s.addEventListener("error", function () { res(); });
    });
  }
  function askConnect(c, cls) {
    style();
    var cur = getConn();
    var d = el("dialog", { class: "sthp-dlg", "aria-labelledby": "sthp-dlg-h" });
    var h = el("h2", { id: "sthp-dlg-h" }, who(c) + " 반에 연결할까요?");
    d.appendChild(h);
    var cname = cls && c.classes.filter(function (x) { return x.v === cls; })[0];
    if (cls) d.appendChild(el("p", null, "반: " + (cname ? cname.t + " (" + cls + ")" : cls)));
    if (cur && cur.id !== c.id) d.appendChild(el("p", null, "지금 연결: " + who(cur) + " — 연결하면 바뀝니다."));
    d.appendChild(el("p", { style: "font-size:14px;color:#475569" }, "연결하면 '우리 반' 기록이 이 선생님의 구글 시트로 갑니다. 지금까지 이 기기에 쌓인 학습 기록은 그대로입니다."));
    var row = el("div", { class: "row" });
    var no = el("button", { type: "button", class: "sthp-btn" }, "아니요");
    var yes = el("button", { type: "button", class: "sthp-btn main" }, "연결하기");
    row.appendChild(no); row.appendChild(yes); d.appendChild(row);
    document.body.appendChild(d);
    no.addEventListener("click", function () { d.close(); stripParams(); d.remove(); });
    d.addEventListener("cancel", function () { stripParams(); });
    yes.addEventListener("click", function () {
      saveConn(c);
      setMyClass(cls);
      stripParams();
      d.close();
      d.remove();
      /* 단원·교사 화면은 새로 열어 연결을 바로 씀. 허브(Next) 화면은 새로 열면 첫 화면이 이 기기를 교사 기기로 표시하므로 그대로 둠 */
      if (window.__next_f) { paintConn(); toast("연결했어요 — " + who(c).replace(/[<>&]/g, "") + " 반. 이제 단원을 열면 '우리 반' 기록이 선생님 시트로 갑니다.", 8000); }
      else location.reload();
    });
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
    yes.focus();
  }
  function handleParam() {
    var q = new URLSearchParams(location.search), id = q.get("c");
    if (!id || !TOP) return;
    var cls = (q.get("cls") || "").trim().slice(0, 12);
    if (!ID_RE.test(id)) { stripParams(); toast("연결 주소가 올바르지 않습니다(선생님께 QR 을 다시 받아 주세요)."); return; }
    classConfig().then(function () {
      if (window.STH_CONN_FROM === "config") { setMyClass(cls); stripParams(); toast("이 사이트는 이미 학교 연결이 설정되어 있어 그 설정을 씁니다."); return; }
      var cur = getConn();
      if (cur && cur.id === id) { setMyClass(cls); stripParams(); return; }
      toast("선생님 반 정보를 확인하는 중…", 15000);
      info(id).then(function (c) {
        var t = document.querySelector(".sthp-toast"); if (t) t.remove();
        askConnect(c, cls);
      }, function (e) {
        toast("선생님 반 정보를 확인하지 못했어요 — " + String((e && e.message) || "인터넷 연결 확인").replace(/[<>&]/g, "") + ". 인터넷이 되는지 보고 QR 을 다시 열어 주세요.", 12000);
      });
    });
  }

  window.sthPwa = {
    root: ROOT, ID_RE: ID_RE, URL_RE: URL_RE, version: siteVersion,
    conn: { get: getConn, save: saveConn, clear: clearConn, info: info, urlOf: urlOf, who: who },
    offline: { download: download, remove: removeOffline, meta: offMeta, manifest: offManifest },
    toast: toast,
  };

  function start() {
    paintAll();
    handleParam();
    if (window.MutationObserver) {
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; paintAll(); }, 120);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
