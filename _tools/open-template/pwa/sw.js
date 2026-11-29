/* 과학 수업 허브 — 앱(서비스 워커). build_open.mjs 가 사이트 뿌리 sw.js 로 쓰고, 빌드 때 VERSION 을 바꿔 넣습니다.
 * 이 파일은 고치지 마세요(바꾸면 모든 학생 기기가 새 버전을 받습니다).
 *
 * - 범위(scope) = 사이트 뿌리(/science-hub-open/, / … 어디든). 주소는 모두 이 파일 위치 기준.
 * - 설치할 때: offline-manifest.json 의 shell(첫 화면·공용 파일·과목 엔진)을 미리 받아 둠.
 * - 단원 화면 등 나머지: 저장해 둔 것을 먼저 보여 주고 뒤에서 새로 받아 바꿈(stale-while-revalidate).
 * - 바깥 주소(구글 웹 앱·유튜브·지도 등)는 절대 저장하지 않음(손대지 않고 그대로 보냄).
 * - 새 버전: 바로 넘겨받고(skipWaiting + clients.claim) 옛 저장소를 지움. 내려받은 과목은 새 버전으로 다시 받음.
 * - 학생 기록(localStorage)은 건드리지 않습니다. */
const VERSION = "dev";
const SCOPE = self.registration.scope; /* https://…/<뿌리>/ */
const SCOPE_PATH = new URL(SCOPE).pathname;
const PREFIX = "sth-pwa:" + SCOPE_PATH + ":"; /* 같은 github.io 주소의 다른 사이트와 섞이지 않게 */
const SHELL = PREFIX + "shell:" + VERSION;
const RUNTIME = PREFIX + "rt:" + VERSION;
const OFF = PREFIX + "off:"; /* + 과목 폴더 — 버전과 상관없이 남기고, 새 버전이면 다시 받음 */
const META = "__offline-meta"; /* 내려받은 과목 정보(버전·파일 수·크기) 를 같은 저장소에 */
const NO_CACHE = new Set(["sw.js", "version.json", "offline-manifest.json"]);
const NET_FIRST = new Set(["class-config.js"]);

const abs = (p) => new URL(p, SCOPE).href;
const dirKey = (p) => (/(^|\/)index\.html$/.test(p) ? abs(p.replace(/index\.html$/, "")) : null);

async function manifest() {
  const r = await fetch(abs("offline-manifest.json"), { cache: "no-store" });
  if (!r.ok) throw new Error("offline-manifest " + r.status);
  return r.json();
}

/* 파일 목록을 저장소에 받기(하나가 실패해도 계속). 폴더 주소(…/)로도 찾을 수 있게 index.html 은 두 번 넣음 */
async function fill(cache, list, onEach) {
  let i = 0;
  const work = async () => {
    while (i < list.length) {
      const f = list[i++];
      const p = typeof f === "string" ? f : f.p;
      try {
        const res = await fetch(new Request(abs(p), { cache: "reload" }));
        if (res.ok && !res.redirected) {
          const d = dirKey(p);
          if (d) await cache.put(d, res.clone());
          await cache.put(abs(p), res);
        }
      } catch (e) {
        /* 인터넷이 끊기면 다음에 */
      }
      if (onEach) onEach(p);
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    (async () => {
      const m = await manifest().catch(() => null);
      if (!m) return;
      await fill(await caches.open(SHELL), m.shell || []);
    })(),
  );
});

/* 내려받은 과목을 새 버전으로 다시 받기(목록에서 빠진 파일은 지움) */
async function refreshOffline(m) {
  const names = (await caches.keys()).filter((n) => n.startsWith(OFF));
  for (const n of names) {
    const repo = n.slice(OFF.length);
    const c = await caches.open(n);
    const metaRes = await c.match(abs(META));
    const meta = metaRes ? await metaRes.json().catch(() => ({})) : {};
    if (meta.version === VERSION) continue;
    const sub = m.subjects && m.subjects[repo];
    if (!sub) { await caches.delete(n); continue; }
    const want = new Set();
    for (const f of sub.files) { want.add(abs(f.p)); const d = dirKey(f.p); if (d) want.add(d); }
    want.add(abs(META));
    for (const req of await c.keys()) if (!want.has(req.url.split("?")[0])) await c.delete(req);
    await fill(c, sub.files);
    await c.put(abs(META), new Response(JSON.stringify({ ...meta, repo, version: VERSION, files: sub.files.length, bytes: sub.bytes, at: Date.now() }), { headers: { "Content-Type": "application/json" } }));
  }
}

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const n of await caches.keys()) {
        if (n.startsWith(PREFIX) && !n.startsWith(OFF) && n !== SHELL && n !== RUNTIME) await caches.delete(n);
      }
      await self.clients.claim();
    })(),
  );
  /* 내려받은 과목 새로 받기는 기다리지 않음(실패하면 화면의 '다시 받기'로) */
  manifest().then(refreshOffline).catch(() => {});
});

self.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type === "sth-version" && e.ports && e.ports[0]) e.ports[0].postMessage({ version: VERSION });
});

/* 우리 저장소들에서 찾기: 정확히 → 물음표 뒤 무시. 찾은 저장소 이름도 돌려줌(새로 받으면 거기에 넣음) */
async function lookup(req, url, nav) {
  const names = (await caches.keys()).filter((n) => n.startsWith(PREFIX) && (n === SHELL || n === RUNTIME || n.startsWith(OFF)));
  names.sort((a, b) => (a === RUNTIME) - (b === RUNTIME)); /* 미리 받은 것·내려받은 것 먼저 */
  const key = nav ? url.origin + url.pathname : req;
  for (const opt of [{ ignoreSearch: false }, { ignoreSearch: true }]) {
    for (const n of names) {
      const c = await caches.open(n);
      const hit = (await c.match(key, opt)) || (url.pathname.endsWith("/") ? await c.match(url.origin + url.pathname + "index.html", opt) : null);
      if (hit) return { res: hit, name: n, key };
    }
  }
  return null;
}

function offlinePage() {
  const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>인터넷 연결 없음</title>
<body style="font-family:system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:0 20px;line-height:1.6;color:#0f172a">
<h1 style="font-size:24px">📡 지금은 인터넷이 없어요</h1>
<p>이 화면은 아직 이 기기에 내려받지 않았습니다. 인터넷이 될 때 과목 화면에서 <b>이 과목 인터넷 없이 쓰기(내려받기)</b>를 누르면 다음부터는 인터넷 없이도 열립니다.</p>
<p><a href="${SCOPE}" style="color:#0f766e;font-weight:700">첫 화면으로</a> · <a href="javascript:location.reload()" style="color:#0f766e;font-weight:700">다시 시도</a></p></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function staleWhileRevalidate(e, req, url) {
  const nav = req.mode === "navigate";
  const hit = await lookup(req, url, nav);
  const net = fetch(req).then(async (res) => {
    if (res.ok && res.type === "basic" && !res.redirected) {
      const c = await caches.open(hit ? hit.name : RUNTIME);
      await c.put(hit ? hit.key : nav ? url.origin + url.pathname : req, res.clone());
    }
    return res;
  });
  if (hit) {
    e.waitUntil(net.catch(() => {}));
    return hit.res;
  }
  try {
    return await net;
  } catch (err) {
    if (nav) return offlinePage();
    return new Response("", { status: 504, statusText: "offline" });
  }
}

async function networkFirst(req, url) {
  try {
    const res = await fetch(req, { cache: "no-store" });
    if (res.ok && res.type === "basic") (await caches.open(RUNTIME)).put(url.origin + url.pathname, res.clone());
    return res;
  } catch (e) {
    const hit = await caches.match(url.origin + url.pathname, { ignoreSearch: true });
    return hit || new Response("", { status: 504 });
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return; /* 바깥 주소: 손대지 않음 */
  if (req.headers.has("range") || url.searchParams.has("_rsc")) return; /* 영상 조각·허브 화면 이동 조각은 그대로 */
  const rel = url.pathname.slice(SCOPE_PATH.length);
  if (NO_CACHE.has(rel)) {
    if (rel === "version.json")
      e.respondWith(fetch(req, { cache: "no-store" }).catch(() => new Response(JSON.stringify({ version: VERSION, offline: true }), { headers: { "Content-Type": "application/json" } })));
    return;
  }
  if (rel.startsWith(META)) return;
  if (NET_FIRST.has(rel)) { e.respondWith(networkFirst(req, url)); return; }
  e.respondWith(staleWhileRevalidate(e, req, url));
});
