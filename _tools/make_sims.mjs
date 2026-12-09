/*
 * 소단원별 시뮬레이션 목록 만들기 → data/sims.json
 *   node _tools/make_sims.mjs
 * 읽는 것(읽기만):
 *   _tools/sims-csai.json   CSAi 과학 가상실험실(csai.kr) ↔ 소단원 짝(사람이 열어 보고 고른 것)
 *   resources/index.html    자료실 표의 PhET · 다른 시뮬레이션 줄(단원 본문에 이미 붙은 것)
 *   site/lib/courses.json   저장소 ↔ 사이트 주소(pages)
 * 쓰는 곳:
 *   assets/video-links.js   칠판 강의 화면(board-0N.html) 왼쪽 아래 '🧪 시뮬레이션' 단추, 단원 화면 칠판 탭 줄
 *   site/scripts/fetch-content.mjs  칠판모드 목록(/board/…)의 '🧪 시뮬레이션' 단추, 자료실 CSAi 줄과 단원 바로가기
 * 같은 주소가 한 소단원에 두 번 들어가지 않게 합니다. 순서: 본문 PhET → 본문 다른 시뮬레이션 → CSAi.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(HUB, p), "utf8");
const courses = JSON.parse(read("site/lib/courses.json"));
const repoOf = Object.fromEntries(courses.map((c) => [c.pages, c.repo]));
const pagesOf = Object.fromEntries(courses.map((c) => [c.repo, c.pages]));
const unent = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const strip = (h) => unent(h.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

const byUrl = new Map(); /* url → sim */
function add(sim, tg) {
  let s = byUrl.get(sim.url);
  if (!s) byUrl.set(sim.url, (s = { ...sim, targets: [] }));
  if (!s.targets.some((t) => t.repo === tg.repo && t.unit === tg.unit && t.n === tg.n)) s.targets.push(tg);
}

/* 1) 자료실 표: PhET · 다른 시뮬레이션 */
const html = read("resources/index.html");
let fromTable = 0;
for (const m of html.matchAll(/<tr data-s="([^"]*)" data-g="(PhET|다른 시뮬레이션)">([\s\S]*?)<\/tr>/g)) {
  const cells = [...m[3].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]);
  const ua = cells[1].match(/<a href="(?:\.\.\/)+([\w-]+)\/([\w-]+)\/?"/);
  const n = (strip((cells[1].match(/<div class="sub">([\s\S]*?)<\/div>/) || [])[1] || "").match(/^(\d\d)/) || [])[1];
  if (!ua || !n || !repoOf[ua[1]]) continue;
  const tg = { repo: repoOf[ua[1]], pages: ua[1], unit: ua[2], n };
  for (const a of cells[4].matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = unent(a[1]);
    const host = new URL(url).host;
    const site = host.includes("phet.") ? "PhET" : host.includes("sciencessaem") ? "과학쌤과학실" : host.includes("javalab") ? "자바실험실" : host.replace(/^www\./, "");
    add({ id: url, site, title: strip(a[2]).replace(/^PhET\s*/, ""), url, open: url, note: strip(cells[5]).split(" / ")[0].slice(0, 160) }, tg);
    fromTable++;
  }
}

/* 2) CSAi */
const csai = JSON.parse(read("_tools/sims-csai.json"));
for (const [key, ids] of Object.entries(csai.map)) {
  const [repo, unit, n] = key.split("/");
  if (!pagesOf[repo]) throw new Error(`courses.json 에 없는 저장소: ${key}`);
  for (const id of ids) {
    const s = csai.sims[id];
    if (!s) throw new Error(`sims-csai.json sims 에 없는 실험: ${id}`);
    add({ id: `csai:${id}`, site: "CSAi", title: s.title, url: s.url, open: s.page, note: s.note }, { repo, pages: pagesOf[repo], unit, n });
  }
}

/* ── 품질 규칙(2026-12-10 선생님 "중복되거나 퀄리티가 떨어지면 탑재하지마") ──
 * embed: 칠판 위에 띄울 수 있는 것(CSAi·PhET). 다른 사이트는 메뉴·광고가 같이 떠서 자료실에서 새 창으로만.
 * crop: CSAi 책 모양(화학·생명·전기)은 왼쪽 목차·위 머리글을 잘라 실험 화면만(틀 너비 1250px 이상에서 목차 너비가 일정함을 재서 정함).
 * hide: 같은 소단원에 같은 개념의 더 깔끔한 것이 있어 모아 보기·칠판에서 뺀 본문 링크(본문·자료실 전체 목록에는 그대로).
 * off: 본문 설명 없이 떼어 놓으면 주제와 안 맞아 보이는 것 — 칠판 단추에서만 뺀다.
 * board: 소단원마다 칠판에 띄울 최대 3개(CSAi ↔ PhET 번갈아, 짝 목록에 적은 순서). */
const CROP = { "/sim/molecule/": { l: 250, t: 73 }, "/sim/BIOME/": { l: 238, t: 72 }, "/sim/electric-lab/": { l: 250, t: 75 } };
const HIDE = [
  "earth-science-2/3-1/03|일식과 월식", "earth-science-2/3-1/01|화성의 시운동", "earth-system-1/1-2/02|판의 경계 대탐사", "integrated-science-1/3-1/03|판의 경계 대탐사",
  "science-history-culture/1/04|케플러의 법칙", "science-inquiry-1/1-4/02|빛의 굴절 시뮬레이션", "planet-space-1/1-1/02|태양 관측", "planet-space-2/2-1/01|태양 관측",
  "planet-space-2/2-1/02|연주 시차 시뮬레이션", "climate-change-ecology/1/02|지구계 마스터", "integrated-science-1/3-1/01|지구계 마스터", "integrated-science-2/2-2/02|자바실험실 · 교류 발전기",
  "earth-system-2/2-1/04|기조력",
];
const OFF = [
  "climate-change-ecology/2/01|부력", "earth-science-2/1-1/02|부력", "earth-science-2/3-2/02|기체의 성질", "integrated-science-1/2-1/03|기체의 성질", "earth-system-2/2-1/01|가압",
  "science-history-culture/1/03|면적 모형", "science-history-culture/2/04|자연선택", "science-history-culture/3/01|발사체 표집", "science-history-culture/3/01|수소 원자 모형",
  "science-inquiry-1/1-1/02|최소자승회귀", "science-history-culture/2/02|색상 보기",
];
const hit = (list, s, t) => s.site !== "CSAi" && list.some((x) => { const [k, w] = x.split("|"); return k === `${t.repo}/${t.unit}/${t.n}` && s.title.includes(w); });
const sims = [...byUrl.values()];
for (const s of sims) {
  s.embed = s.site === "CSAi" || s.site === "PhET";
  const c = Object.entries(CROP).find(([p]) => s.url.includes(p));
  if (c) s.crop = c[1];
  for (const t of s.targets) {
    if (hit(HIDE, s, t)) t.hide = true;
    if (hit(OFF, s, t)) t.off = true;
  }
}
const BOARD_MAX = 3;
const secKeys = [...new Set(sims.flatMap((s) => s.targets.map((t) => `${t.repo}/${t.unit}/${t.n}`)))];
for (const k of secKeys) {
  const tg = (s) => s.targets.find((t) => `${t.repo}/${t.unit}/${t.n}` === k);
  const ok = (s) => s.embed && !tg(s).hide && !tg(s).off;
  const [repo, unit, n] = k.split("/");
  const cs = (csai.map[k] || []).map((id) => byUrl.get(csai.sims[id].url)).filter((s) => s && ok(s));
  const ph = sims.filter((s) => s.site === "PhET" && tg(s) && ok(s));
  const pick = [];
  for (let i = 0; pick.length < BOARD_MAX && (i < cs.length || i < ph.length); i++) for (const s of [cs[i], ph[i]]) if (s && pick.length < BOARD_MAX && !pick.includes(s)) pick.push(s);
  pick.forEach((s, i) => { tg(s).board = i + 1; });
  void repo; void unit; void n;
}
const order = { PhET: 0, CSAi: 2 };
sims.sort((a, b) => (order[a.site] ?? 1) - (order[b.site] ?? 1));
const keys = new Set(sims.flatMap((s) => s.targets.map((t) => `${t.repo}/${t.unit}/${t.n}`)));
const out = {
  about:
    "소단원별 시뮬레이션(_tools/make_sims.mjs 가 만듦 — 손으로 고치지 말고 _tools/sims-csai.json 이나 단원 본문을 고친 뒤 다시 실행). site: PhET · 과학쌤과학실 · 자바실험실 · CSAi 등. url 은 화면에 띄울 주소, open 은 새 창 주소. CSAi 는 수업용으로만(판매물·견본 금지).",
  generatedAt: new Date().toISOString().slice(0, 10),
  sims,
};
fs.writeFileSync(path.join(HUB, "data", "sims.json"), JSON.stringify(out, null, 1) + "\n");
const by = {};
for (const s of sims) by[s.site] = (by[s.site] || 0) + 1;
const onBoard = sims.reduce((m, s) => m + s.targets.filter((t) => t.board).length, 0);
console.log(`칠판에 띄울 것 ${onBoard}개(소단원당 최대 ${BOARD_MAX}), 모아 보기에서 뺀 본문 중복 ${sims.reduce((m, s) => m + s.targets.filter((t) => t.hide).length, 0)}개, 칠판에서만 뺀 것 ${sims.reduce((m, s) => m + s.targets.filter((t) => t.off).length, 0)}개`);
console.log(`data/sims.json: 시뮬레이션 ${sims.length}개(${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(" · ")}), 표 링크 ${fromTable}개, 소단원 ${keys.size}곳`);
