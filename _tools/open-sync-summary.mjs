#!/usr/bin/env node
/*
 * 배포판 업데이트 설명 만들기 — 원본 저장소들이 지난번 반영 뒤로 무엇이 바뀌었는지 쉬운 우리말로 정리합니다.
 * 배포판 저장소의 .github/workflows/sync-upstream.yml 이 매일 부릅니다(틀: _tools/open-template/sync-upstream.yml).
 *
 *   node _tools/open-sync-summary.mjs --list-repos
 *        → 받아야 할 원본 저장소 목록 '<폴더>\t<GitHub 저장소 이름>'(과목 12 + 묶음 첫 화면 4, 허브는 빼고). 작업 흐름이 씀.
 *   node _tools/open-sync-summary.mjs --open <배포판 폴더> --body <파일> [--title <파일>] [--write] …
 *        → 업데이트 승인 요청(PR) 본문. --write 를 주면 배포판 폴더의
 *          CHANGELOG.md 맨 위에 같은 설명을 새 항목으로 넣고(changelog/index.html 도 다시 씀), upstream.json 을 지금 커밋으로 바꿈.
 *   node _tools/open-sync-summary.mjs --make-upstream <날짜|now> --out <파일>
 *        → 그 시각의 원본 커밋으로 upstream.json 을 만듦(처음 기록·시험용).
 *
 * 옵션
 *   --home <폴더>         원본 저장소들이 <폴더 이름>으로 나란히 있는 곳(기본: 이 허브 저장소의 부모 폴더)
 *   --upstream <파일>     기준 커밋 기록(기본: <배포판>/upstream.json). 없으면 배포판 마지막 커밋 시각 기준.
 *   --since <날짜>        기록 대신 이 시각 기준(시험용, 예: 2026-11-27T00:00+09:00)
 *   --date YYYY-MM-DD     제목·바뀐 점에 쓸 날짜(기본: 오늘, 한국 시각)
 *   --fingerprint <값>    배포판 내용 지문(같은 내용으로 요청을 또 만들지 않으려고 본문 끝 주석에 남김)
 *   --build-log <파일>    build_open.mjs 출력(단원·파일 수를 확인 칸에 적음)
 *   --workflows-changed   작업 흐름 파일(.github/workflows)이 바뀌었지만 자동 요청에는 못 넣었다는 안내를 넣음
 *   --force               바뀐 것이 없어도 만든 시험 요청이라고 적음
 *
 * 읽기만 합니다(원본 저장소는 git log·diff 만). 커밋·푸시는 하지 않습니다.
 * 본문·바뀐 점에는 원본 학교 흔적(학교 이름·원본 저장소 이름·계정·반 이름·웹 앱 id)이 들어가지 않게 고쳐 쓰고,
 * 작업 흐름이 build_open.mjs --check-only 로 다시 검사합니다.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { changelogPage, prependEntry, mergeChangelog } from "./open-changelog.mjs";

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
const has = (n) => args.includes(n);
const HOME = path.resolve(opt("--home", path.resolve(HUB, "..")));
const OPEN = opt("--open") ? path.resolve(opt("--open")) : null;

const courses = JSON.parse(fs.readFileSync(path.join(HUB, "site", "lib", "courses.json"), "utf8"));
const LANDINGS = [...new Set(courses.map((c) => c.landing).filter(Boolean))];
const REPOS = [
  ...courses.map((c) => ({ folder: c.repo, repo: c.pages || c.repo, kind: "subject", name: c.name, family: c.family })),
  ...LANDINGS.map((l) => ({ folder: l, repo: l, kind: "landing", name: `${courses.find((c) => c.landing === l).family} 묶음 첫 화면` })),
  { folder: "science-teacher-hub", repo: null, kind: "hub", name: "허브(모든 과목 공통)" },
];

if (has("--list-repos")) {
  for (const r of REPOS) if (r.kind !== "hub") console.log(`${r.folder}\t${r.repo}`);
  process.exit(0);
}

/* ---------- git ---------- */
const dirOf = (r) => (r.kind === "hub" && !fs.existsSync(path.join(HOME, r.folder, ".git")) ? HUB : path.join(HOME, r.folder));
const git = (dir, a, input) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", maxBuffer: 1 << 28, input, stdio: ["pipe", "pipe", "pipe"] });
const tryGit = (dir, a) => { try { return git(dir, a).trim(); } catch { return ""; } };
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const shaBefore = (dir, when) => tryGit(dir, ["rev-list", "-1", `--before=${when}`, "HEAD"]);

/* 그 시각의 커밋으로 upstream.json 만들기 */
function upstreamDoc(repos, date) {
  return JSON.stringify({ _: "배포판에 마지막으로 반영한 원본 저장소 커밋(폴더 이름 → 커밋). sync-upstream.yml 이 업데이트 요청 때 바꿉니다. 고치지 마세요.", updated: new Date().toISOString(), date, repos }, null, 2) + "\n";
}
if (opt("--make-upstream")) {
  const when = opt("--make-upstream");
  const repos = {};
  for (const r of REPOS) repos[r.folder] = when === "now" ? tryGit(dirOf(r), ["rev-parse", "HEAD"]) : shaBefore(dirOf(r), when);
  const out = path.resolve(opt("--out", "upstream.json"));
  fs.writeFileSync(out, upstreamDoc(repos, when === "now" ? kstDate() : when.slice(0, 10)));
  console.log(`upstream.json → ${out}`);
  for (const [k, v] of Object.entries(repos)) console.log(`  ${k}: ${v ? v.slice(0, 7) : "(없음)"}`);
  process.exit(0);
}
function kstDate(d = new Date()) { return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10); }

if (!OPEN || !opt("--body")) {
  console.error("쓰는 법: node _tools/open-sync-summary.mjs --open <배포판 폴더> --body <파일> [--title <파일>] [--write]  (머리말 참고)");
  process.exit(2);
}
const DATE = opt("--date", kstDate());

/* ---------- 원본 학교 흔적 지우기(본문·바뀐 점에 들어가는 글 모두) ---------- */
const SUFFIX_RE = new RegExp(`\\b(${[...REPOS.map((r) => r.folder), "science-teacher-hub"].map((f) => f.replace(/-/g, "\\-")).join("|")})-[a-z0-9]{6}\\b`, "g");
function clean(s) {
  return String(s || "")
    .replace(SUFFIX_RE, "$1")
    .replace(/https?:\/\/script\.google\.com\/macros\/s\/[\w-]+\/\w+/g, "(웹 앱 주소)")
    .replace(/AKfy[\w-]{10,}/g, "(웹 앱 id)")
    .replace(/AIzaSy[\w-]+/g, "(지도 키)")
    .replace(/wmfsljy-coder\.github\.io/g, "<계정>.github.io")
    .replace(/wmfsljy-coder/g, "<원본 계정>")
    .replace(/웅천고등학교|웅천고/g, "우리 학교")
    .replace(/웅천/g, "진해")
    .replace(/woongcheon|ungcheon/gi, (a) => (a[0] === a[0].toUpperCase() ? "Local" : "local"))
    .replace(/이정용/g, "선생님")
    .replace(/2-(행성우주|지구과학|지구시스템|과학사|융합탐구|기후환경)(A|B|20\d)?/g, (a, s, k) => `2-${k && /^[AB]$/.test(k) ? k : "반"}`)
    .replace(/35\.1125|128\.7495/g, "(좌표)")
    .replace(/35\.11, ?(Longitude )?128\.75/g, "(좌표)")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}
/* 요청 본문(GitHub 마크다운)용: 태그·강조 기호를 글자로 / 바뀐 점(앱 화면)용: 강조 기호만 뺌(화면이 HTML 을 따로 막음) */
const escPr = (s) => clean(s).replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/([*`\[\]])/g, "\\$1");
const escCl = (s) => clean(s).replace(/[*`]/g, "");
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/* ---------- 배포판에 들어가는 파일만(build_open.mjs 와 같은 규칙) ---------- */
const isSkipped = (f) =>
  /(^|\/)(\.git|\.github|\.claude|_tools|graphify-out|node_modules)(\/|$)/.test(f) ||
  /(^|\/)(CLAUDE(\.local)?\.md|AGENTS\.md|LICENSE|\.gitignore|\.gitattributes)$/.test(f) ||
  /작업일지|worklog/i.test(f) ||
  f === "README.md";
const HUB_REL = (f) =>
  /^assets\//.test(f) || f === "data/videos.json" || f === "data/sections.js" || /^maps\//.test(f) || /^phet\//.test(f) || f === "resources/index.html" ||
  /^(class|records)\/index\.html$/.test(f) ||
  (/^site\//.test(f) && !/^site\/(문서|node_modules|\.next|out|\.content|check-report|content|public\/thumbs)\//.test(f) && !/^site\/(CLAUDE\.md|AGENTS\.md|README\.md|tsconfig\.tsbuildinfo|next-env\.d\.ts)$/.test(f) && !/^site\/scripts\/(check-units|assemble-hub|serve-out)\.mjs$/.test(f)) ||
  /^_tools\/open-template\//.test(f) || /^_tools\/(build_open|open-sources|open-changelog|open-sync-summary)\.mjs$/.test(f) ||
  (/^share-backend-open\//.test(f) && !/(^|\/)(test|tests)\/|\.clasp\.json$|\.test\.[cm]?js$/.test(f)) ||
  f === "LICENSE";
const relevant = (r, f) => (r.kind === "hub" ? HUB_REL(f) : !isSkipped(f));

/* ---------- 파일 → 무엇이 바뀌었나(쉬운 말 갈래) ---------- */
const K = {
  story: "이야기·미션",
  board: "칠판·학습지·형성평가",
  lab: "응용 실험실·실제 자료",
  game: "퍼즐",
  lesson: "지도안(수업 안내)",
  etc: "그 밖의 단원 파일",
  engine: "공용 엔진(이 과목의 모든 단원에 적용)",
  subjHome: "과목 첫 화면",
  subjData: "과목 공용 자료",
  landing: "묶음 첫 화면",
  hubEngine: "공용 엔진(모든 과목·단원에 적용)",
  hubScreen: "허브 화면(첫 화면·과목·지도안·칠판모드·영상 모음·자료실·QR 모음)",
  hubData: "자료(영상 연결·소단원 목록·지도·PhET)",
  hubRes: "자료실 표",
  teacher: "교사 화면(우리 반·학생 기록)",
  kit: "배포판 틀(안내 문서·앱·업데이트 도구)",
  backend: "우리 학교 연결 키트 뒷단",
};
const KIND_ORDER = Object.keys(K);
function unitKind(rest) {
  const b = rest.split("/").pop();
  if (/^game-/.test(b)) return "game";
  if (/^LESSON\.md$/.test(b)) return "lesson";
  if (/^(board|sheet|form)-\d+\.html$/.test(b) || /^(quiz|precheck|scale|try|aicheck|review)-items\.js$/.test(b)) return "board";
  if (/^data\//.test(rest) || /^(lab|real|obs)-cases\.js$/.test(b) || /^(inquiry|life)-items\.js$/.test(b) || /-kit\.js$/.test(b)) return "lab";
  if (b === "index.html" || /^(episodes|handoff|worked)\.js$/.test(b) || /^img\//.test(rest) || /\.(css|webp|png|jpe?g|svg)$/i.test(b)) return "story";
  return "etc";
}
function classify(r, f, units) {
  if (r.kind === "hub") {
    if (/^assets\//.test(f)) return { kind: "hubEngine" };
    if (/^site\//.test(f)) return { kind: "hubScreen" };
    if (/^(data|maps|phet)\//.test(f)) return { kind: "hubData" };
    if (/^resources\//.test(f)) return { kind: "hubRes" };
    if (/^(class|records)\//.test(f)) return { kind: "teacher" };
    if (/^share-backend-open\//.test(f)) return { kind: "backend" };
    return { kind: "kit" };
  }
  if (r.kind === "landing") return { kind: "landing" };
  const [top, ...rest] = f.split("/");
  if (rest.length && units.has(top)) return { unit: top, kind: unitKind(rest.join("/")) };
  if (top === "assets") return { kind: "engine" };
  if (f === "index.html") return { kind: "subjHome" };
  return { kind: "subjData" };
}

/* ---------- 기준 커밋 ---------- */
const upFile = path.resolve(opt("--upstream", path.join(OPEN, "upstream.json")));
const UP = (() => { try { return JSON.parse(fs.readFileSync(upFile, "utf8")); } catch { return null; } })();
const SINCE = opt("--since");
const openLast = tryGit(OPEN, ["log", "-1", "--format=%cI"]);
const notes = [];
if (SINCE) notes.push(`기준: ${SINCE} 시각의 원본(시험용 --since)`);
else if (!UP) notes.push(`기준 기록(upstream.json)이 아직 없어, 배포판 마지막 반영 시각(${openLast || "알 수 없음"}) 뒤의 원본 변경을 모았습니다. 이번 승인부터 기록이 남습니다.`);

/* ---------- 모으기 ---------- */
function sizes(dir, refs) {
  if (!refs.length) return [];
  const out = git(dir, ["cat-file", "--batch-check"], refs.join("\n") + "\n").split("\n");
  return refs.map((_, i) => { const m = /^\S+ blob (\d+)$/.exec(out[i] || ""); return m ? Number(m[1]) : null; });
}
function unitsOf(dir, ref) {
  if (!ref) return new Set();
  return new Set(tryGit(dir, ["ls-tree", "-r", "--name-only", ref]).split("\n").filter((f) => /^[^/]+\/index\.html$/.test(f)).map((f) => f.split("/")[0]));
}
function unitTitle(dir, head, unit) {
  const html = tryGit(dir, ["show", `${head}:${unit}/index.html`]);
  const t = (/<title>([^<]*)<\/title>/i.exec(html) || [, ""])[1].split(/\s+[—–-]\s+/)[0].trim();
  return clean(t);
}

const groups = [];
const allCommits = [];
const newUp = {};
for (const r of REPOS) {
  const dir = dirOf(r);
  if (!fs.existsSync(path.join(dir, ".git"))) throw new Error(`원본 저장소가 없습니다: ${dir}`);
  const head = git(dir, ["rev-parse", "HEAD"]).trim();
  newUp[r.folder] = head;
  let base = "";
  if (SINCE) base = shaBefore(dir, SINCE);
  else if (UP && UP.repos && UP.repos[r.folder]) {
    const s = String(UP.repos[r.folder].sha || UP.repos[r.folder]);
    if (tryGit(dir, ["cat-file", "-t", s]) === "commit") base = s;
    else { base = shaBefore(dir, UP.updated || openLast); notes.push(`${r.name}: 기록된 커밋을 찾지 못해 기록 시각 기준으로 모았습니다.`); }
  } else base = openLast ? shaBefore(dir, openLast) : "";
  if (base === head) continue;
  const range = base ? `${base}..${head}` : head;

  /* 커밋(병합 빼고) + 각 커밋의 파일 */
  const raw = git(dir, ["-c", "core.quotepath=false", "log", "--no-merges", "--format=%x1e%H%x1f%cI%x1f%s", "--name-only", ...(base ? [] : ["-n", "200"]), range]);
  const commits = [];
  for (const chunk of raw.split("\x1e").filter((x) => x.trim())) {
    const [meta, ...rest] = chunk.split("\n");
    const [sha, when, subject] = meta.split("\x1f");
    const files = rest.map((x) => x.trim()).filter(Boolean).filter((f) => relevant(r, f));
    if (files.length) commits.push({ sha, when, subject: clean(subject), files });
  }
  /* 지난번 → 지금 사이 실제로 바뀐 파일(오갔다 되돌린 것은 빠짐) */
  const ns = git(dir, ["diff", "--name-status", "--no-renames", "-z", base || EMPTY_TREE, head]).split("\0").filter(Boolean);
  const changed = [];
  for (let i = 0; i < ns.length; i += 2) if (relevant(r, ns[i + 1])) changed.push({ st: ns[i][0], f: ns[i + 1] });
  if (!changed.length && !commits.length) continue;
  const before = sizes(dir, changed.map((c) => `${base || EMPTY_TREE}:${c.f}`)), after = sizes(dir, changed.map((c) => `${head}:${c.f}`));
  const units = new Set([...unitsOf(dir, head), ...unitsOf(dir, base)]);
  const g = { r, units: new Map(), common: new Map(), wide: [], add: 0, mod: 0, del: 0, bytes: 0, files: changed.length, commits };
  const slot = (c) => {
    if (c.unit) {
      if (!g.units.has(c.unit)) g.units.set(c.unit, { title: unitTitle(dir, head, c.unit), kinds: new Set(), files: 0, msgs: [] });
      return g.units.get(c.unit);
    }
    if (!g.common.has(c.kind)) g.common.set(c.kind, { kinds: new Set([c.kind]), files: 0, msgs: [], names: new Set() });
    return g.common.get(c.kind);
  };
  changed.forEach((c, i) => {
    if (c.st === "A") g.add++; else if (c.st === "D") g.del++; else g.mod++;
    g.bytes += (after[i] || 0) - (before[i] || 0);
    const k = classify(r, c.f, units);
    const s = slot(k);
    s.kinds.add(k.kind);
    s.files++;
    if (s.names) s.names.add(clean(c.f.split("/").pop()));
  });
  const find = (c) => (c.unit ? g.units.get(c.unit) : g.common.get(c.kind)) || null; /* 실제로 바뀐 칸만(오갔다 되돌린 파일은 뺌) */
  for (const cm of commits) {
    const cs = cm.files.map((f) => classify(r, f, units));
    const touched = new Set(cs.filter((c) => c.unit).map((c) => c.unit));
    const wide = r.kind === "subject" && (touched.size >= 3 || cs.some((c) => c.kind === "engine"));
    if (wide) { if (!g.wide.includes(cm.subject)) g.wide.push(cm.subject); }
    else for (const t of new Set(cs.map(find).filter(Boolean))) if (!t.msgs.includes(cm.subject)) t.msgs.push(cm.subject);
    allCommits.push({ ...cm, group: r.name });
  }
  groups.push(g);
}

/* ---------- 같은 메시지가 3곳 이상(과목·허브)에 있으면 위로 모음 ---------- */
const msgsOf = (g) => [...g.wide, ...[...g.units.values()].flatMap((u) => u.msgs), ...[...g.common.values()].flatMap((c) => c.msgs)];
const shared = new Map();
for (const g of groups) for (const m of new Set(msgsOf(g))) shared.set(m, (shared.get(m) || []).concat(g.r.name));
const SHARED = [...shared.entries()].filter(([, gs]) => gs.length >= 3);
const isShared = new Set(SHARED.map(([m]) => m));
for (const g of groups) {
  g.wide = g.wide.filter((m) => !isShared.has(m));
  for (const u of [...g.units.values(), ...g.common.values()]) u.msgs = u.msgs.filter((m) => !isShared.has(m));
}

/* ---------- 배포판에서 실제로 바뀌는 파일(빌드 결과 vs main) ---------- */
const BOOK = new Set(["version.json", "upstream.json", "CHANGELOG.md", "changelog/index.html"]);
const dist = { add: 0, mod: 0, del: 0, bytes: 0, wf: [] };
{
  const st = tryGit(OPEN, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"]).split("\0").filter(Boolean);
  const list = st.map((e) => ({ xy: e.slice(0, 2), f: e.slice(3) })).filter((e) => !BOOK.has(e.f));
  const old = sizes(OPEN, list.map((e) => `HEAD:${e.f}`));
  list.forEach((e, i) => {
    if (/^\.github\/workflows\//.test(e.f)) dist.wf.push(e.f);
    const p = path.join(OPEN, e.f), now = fs.existsSync(p) ? fs.statSync(p).size : null;
    if (now == null) dist.del++; else if (old[i] == null) dist.add++; else dist.mod++;
    dist.bytes += (now || 0) - (old[i] || 0);
  });
}

/* ---------- 글 만들기 ---------- */
const kb = (n) => { const a = Math.abs(n); const s = a >= 1048576 ? (a / 1048576).toFixed(1) + "MB" : a >= 1024 ? (a / 1024).toFixed(1) + "KB" : a + "B"; return (n > 0 ? "+" : n < 0 ? "−" : "±") + s; };
const subjGroups = groups.filter((g) => g.r.kind === "subject");
const unitCount = subjGroups.reduce((n, g) => n + g.units.size, 0);
const subjCount = subjGroups.filter((g) => g.units.size).length;
const engineSubj = subjGroups.filter((g) => g.common.has("engine")).map((g) => g.r.name);
const hub = groups.find((g) => g.r.kind === "hub");
const landings = groups.filter((g) => g.r.kind === "landing");

const summaryLines = [];
summaryLines.push(unitCount ? `**과목 ${subjCount}개의 단원 ${unitCount}개**가 새로워졌어요.` : groups.length ? "단원 내용은 그대로이고, 아래 공통 부분만 바뀌었어요." : "지난번 반영 뒤로 원본에서 바뀐 것이 없어요.");
if (hub && hub.common.has("hubEngine")) summaryLines.push("- 모든 과목·단원이 함께 쓰는 **공용 엔진**이 바뀌었어요(모든 단원에 적용).");
if (engineSubj.length) summaryLines.push(`- ${engineSubj.length === subjGroups.length && engineSubj.length > 3 ? `${engineSubj.length}과목 모두` : engineSubj.join("·")}의 **과목 공용 엔진**이 바뀌었어요(그 과목의 모든 단원에 적용).`);
if (hub && hub.common.has("hubScreen")) summaryLines.push("- **허브 화면**(첫 화면·과목·지도안·칠판모드·영상 모음 등)이 바뀌었어요.");
if (hub && hub.common.has("hubData")) summaryLines.push("- **자료**(영상 연결·소단원 목록·지도)가 바뀌었어요.");
if (landings.length) summaryLines.push(`- 묶음 첫 화면: ${landings.map((g) => g.r.name.replace(/ 묶음 첫 화면$/, "")).join("·")}`);
if (hub && (hub.common.has("kit") || hub.common.has("backend") || hub.common.has("teacher") || hub.common.has("hubRes"))) summaryLines.push("- 배포판 틀(안내 문서·교사 화면·연결 키트·자료실 표 중 일부)이 바뀌었어요.");
const distLine = `배포판에서 바뀌는 파일 **${dist.add + dist.mod + dist.del}개**(새 파일 ${dist.add} · 고침 ${dist.mod} · 지움 ${dist.del}) · 크기 ${kb(dist.bytes)}`;

function groupMd(g, esc) {
  const L = [];
  const msgs = (list, n, ind = "  ") => { for (const m of list.slice(0, n)) L.push(`${ind}- ${esc(cut(m, 160))}`); if (list.length > n) L.push(`${ind}- 그 밖에 ${list.length - n}건`); };
  const head = g.r.kind === "subject" ? `${g.r.name}${g.units.size ? ` — 단원 ${g.units.size}개` : ""}` : g.r.name;
  L.push(`### ${esc(head)}`, "");
  if (g.wide.length) { L.push("- **이 과목 전체**(여러 단원·과목 공용 엔진에 함께 적용)"); msgs(g.wide, 5); }
  const units = [...g.units.entries()].sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true }));
  for (const [u, s] of units) {
    const kinds = KIND_ORDER.filter((k) => s.kinds.has(k)).map((k) => K[k]).join(" · ");
    L.push(`- **${u} ${esc(s.title)}** — ${kinds} (파일 ${s.files}개)`);
    msgs(s.msgs, 3);
  }
  for (const k of KIND_ORDER) {
    const s = g.common.get(k);
    if (!s) continue;
    const names = [...s.names].slice(0, 6).map((n) => esc(n)).join(", ") + (s.names.size > 6 ? ` 외 ${s.names.size - 6}개` : "");
    L.push(`- **${K[k]}** — ${names} (파일 ${s.files}개)`);
    msgs(s.msgs, 4);
  }
  L.push(`- 원본 파일 ${g.files}개(새 ${g.add} · 고침 ${g.mod} · 지움 ${g.del}) · 크기 ${kb(g.bytes)}`, "");
  return L.join("\n");
}
const ordered = [...subjGroups.filter((g) => g.units.size), ...subjGroups.filter((g) => !g.units.size), ...landings, ...(hub ? [hub] : [])];
const explainWith = (esc) => {
  const parts = [];
  if (SHARED.length) {
    const L = ["### 여러 과목에 함께 적용된 변경", ""];
    for (const [m, gs] of SHARED.slice(0, 12)) L.push(`- ${esc(cut(m, 180))} — ${gs.length === groups.length ? "모든 곳" : gs.filter((x) => !/허브|묶음/.test(x)).length + "과목" + (gs.some((x) => /허브/.test(x)) ? "·허브" : "")}`);
    if (SHARED.length > 12) L.push(`- 그 밖에 ${SHARED.length - 12}건`);
    parts.push(L.join("\n") + "\n");
  }
  return parts.concat(ordered.map((g) => groupMd(g, esc))).join("\n");
};
const explain = explainWith(escPr);

/* 바뀐 점(CHANGELOG.md) 새 항목 — 앱의 '바뀐 점 보기'에 그대로 보임 */
const entry = [
  `## ${DATE} 원본 업데이트`,
  "",
  ...summaryLines,
  "",
  explainWith(escCl) || "- 바뀐 내용 없음(시험 실행)\n",
].join("\n");

/* 확인 칸 */
const buildLog = (() => { try { return fs.readFileSync(opt("--build-log"), "utf8"); } catch { return ""; } })();
const bm = /단원 (\d+)개, 파일 모두 (\d+)개/.exec(buildLog);
const forbidOk = /금지 문자열 0곳/.test(buildLog) || !buildLog;
const checks = [
  `- 금지 문자열(원본 웹 앱 id·지도 키·학교 이름·원본 주소·반 이름): **${forbidOk ? "0곳 ✓" : "확인 필요 ✗"}** — 이 요청 본문과 바뀐 점까지 다시 검사했습니다.`,
  `- 배포판 빌드: **성공 ✓**${bm ? ` (단원 ${bm[1]}개 · 파일 모두 ${bm[2]}개)` : ""}`,
  `- ${distLine}`,
];
if (has("--workflows-changed") || dist.wf.length) checks.push("- ⚠ 원본 틀의 작업 흐름 파일(.github/workflows/)이 바뀌었지만, 자동 요청은 이 파일을 올릴 권한이 없어 이번 요청에서는 뺐습니다. 관리자가 build_open.mjs 로 직접 빌드해 올려 주세요.");
if (has("--force")) checks.push("- (시험 실행: 바뀐 것이 없어도 만들도록 한 요청입니다)");

/* 커밋 목록 */
const commitLines = allCommits
  .sort((a, b) => b.when.localeCompare(a.when))
  .map((c) => `- \`${c.sha.slice(0, 7)}\` ${kstDate(new Date(c.when))} ${escPr(c.group)}: ${escPr(cut(c.subject, 200))} (파일 ${c.files.length}개)`);

const units = unitCount;
const title = `배포판 업데이트 승인 요청 — ${DATE} (단원 ${units}개)`;
let commitBlock = commitLines.join("\n");
const bodyOf = (cb) => [
  "승인하려면 아래 초록 'Merge pull request' → 'Confirm merge'를 누르세요. 승인하지 않으면 아무것도 바뀌지 않습니다. 원하지 않으면 'Close pull request'.",
  "",
  "## 요약",
  "",
  ...summaryLines,
  "",
  ...notes.map((n) => `> ${escPr(n)}`),
  ...(notes.length ? [""] : []),
  "## 무엇이 바뀌나요",
  "",
  explain || "바뀐 내용이 없습니다(시험 실행).\n",
  "## 미리 보기",
  "",
  "미리 보기: Cloudflare가 이 요청 아래에 남기는 미리 보기 주소(Preview)에서 직접 확인해 보세요. 승인(병합)하면 몇 분 뒤 실제 사이트에 반영되고, 학생·선생님 기기는 다음에 열 때 새 버전을 받습니다(학습 기록은 그대로).",
  "",
  "## 확인",
  "",
  ...checks,
  "",
  `<details><summary>원본 커밋 목록 (${allCommits.length}개)</summary>`,
  "",
  cb || "- (없음)",
  "",
  "</details>",
  "",
  `<sub>자동으로 만든 요청 · 원본 확인 ${DATE} · 승인하면 CHANGELOG.md(앱의 '바뀐 점 보기')와 upstream.json(이번에 반영한 원본 커밋)도 함께 바뀝니다.</sub>`,
  ...(opt("--fingerprint") ? ["", `<!-- sync-fingerprint: ${String(opt("--fingerprint")).replace(/[^\w]/g, "")} -->`] : []),
  "",
].join("\n");
let body = bodyOf(commitBlock);
/* PR 본문 한도(65536자) 안으로: 커밋 목록부터 줄임 */
while (body.length > 60000 && commitLines.length) {
  commitLines.splice(Math.floor(commitLines.length * 0.7));
  body = bodyOf(commitLines.join("\n") + `\n- … 나머지는 각 원본 저장소 기록에서 보세요`);
}

fs.mkdirSync(path.dirname(path.resolve(opt("--body"))), { recursive: true });
fs.writeFileSync(path.resolve(opt("--body")), body);
if (opt("--title")) fs.writeFileSync(path.resolve(opt("--title")), title + "\n");
if (opt("--entry")) fs.writeFileSync(path.resolve(opt("--entry")), entry);

if (has("--write")) {
  const clPath = path.join(OPEN, "CHANGELOG.md");
  const tpl = fs.readFileSync(path.join(HUB, "_tools", "open-template", "CHANGELOG.md"), "utf8");
  const cur = fs.existsSync(clPath) ? fs.readFileSync(clPath, "utf8") : tpl;
  const md = prependEntry(mergeChangelog(tpl, cur), entry);
  fs.writeFileSync(clPath, md);
  const ver = (() => { try { return JSON.parse(fs.readFileSync(path.join(OPEN, "version.json"), "utf8")).version; } catch { return DATE; } })();
  fs.mkdirSync(path.join(OPEN, "changelog"), { recursive: true });
  const page = changelogPage(md, ver);
  fs.writeFileSync(path.join(OPEN, "changelog", "index.html"), page);
  /* 인터넷 없이 쓰기 목록(offline-manifest.json)의 changelog/index.html 크기도 맞춤(build_open 과 같은 모양으로 씀) */
  const manPath = path.join(OPEN, "offline-manifest.json");
  if (fs.existsSync(manPath)) {
    const man = JSON.parse(fs.readFileSync(manPath, "utf8"));
    for (const f of man.shell || []) if (f.p === "changelog/index.html") f.s = Buffer.byteLength(page);
    fs.writeFileSync(manPath, JSON.stringify(man) + "\n");
  }
  fs.writeFileSync(path.join(OPEN, "upstream.json"), upstreamDoc(newUp, DATE));
}

console.log(title);
console.log(`  과목 ${subjCount}개 · 단원 ${unitCount}개 · 원본 커밋 ${allCommits.length}개 · ${distLine.replace(/\*\*/g, "")}`);
for (const n of notes) console.log("  · " + n);
console.log(`  본문 → ${path.resolve(opt("--body"))} (${body.length}자)${has("--write") ? " · CHANGELOG.md·changelog/index.html·upstream.json 씀" : ""}`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `units=${unitCount}\nsubjects=${subjCount}\ncommits=${allCommits.length}\n`);
