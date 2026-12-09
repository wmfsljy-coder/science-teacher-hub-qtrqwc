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

const sims = [...byUrl.values()];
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
console.log(`data/sims.json: 시뮬레이션 ${sims.length}개(${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(" · ")}), 표 링크 ${fromTable}개, 소단원 ${keys.size}곳`);
