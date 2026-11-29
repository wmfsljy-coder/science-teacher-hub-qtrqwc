#!/usr/bin/env node
/*
 * 배포판(science-hub-open) 결과물 조립 — 배포판 모드 `npm run build` 다음에 실행합니다.
 *
 * out/ (허브 화면: 첫 화면·과목·지도안/QR·칠판모드·자료실·QR 모음·판 구조 지도) 에 저장소 뿌리의 수업 파일을 그대로 더합니다.
 *   더하는 것: 과목 폴더(lib/courses.json 의 repo), 묶음 첫 화면 폴더, assets/(허브 공용 파일), data/, maps/, phet/ …
 *              = 저장소 뿌리에서 아래 '빼는 것'을 뺀 전부
 *   빼는 것: site/, .github/, 점(.)이나 밑줄(_)로 시작하는 것, README.md, CLAUDE.md,
 *            resources/(자료실 원본 표 — 화면은 Next 가 resources/index.html 로 새로 만듦)
 * 단원 쪽은 모두 상대 주소라 basePath 가 무엇이든(/<저장소 이름>/ 또는 빈칸) 그대로 열립니다.
 * Next 결과와 이름이 겹치면 실패합니다.
 *
 *   node scripts/assemble-open.mjs            (저장소 뿌리 = site/ 의 위)
 *   REPO_DIR=<폴더> node scripts/assemble-open.mjs
 *   node scripts/assemble-open.mjs --stamp-only   (파일은 그대로 두고 out/version.json 의 버전을 sw.js·목록에 다시 찍기 — 시험용)
 *
 * 앱으로 쓰기(PWA, 뿌리 pwa.js·sw.js·version.json·offline-manifest.json 은 build_open.mjs 가 만듦):
 *   - Actions(GITHUB_SHA)·Cloudflare Pages(CF_PAGES_COMMIT_SHA) 에서는 버전을 '빌드 시각 + 이 저장소 커밋'으로 다시 찍음
 *     → 저장소에 올릴 때마다 모든 기기가 새 버전을 받음(STH_VERSION 환경 변수로 정할 수도 있음). 내 컴퓨터에서는 build_open 의 버전 그대로.
 *   - 허브 화면(Next) 파일을 offline-manifest.json 에 더함: 과목 화면(c/·board/·u/<과목>/)은 그 과목 내려받기에, 나머지는 미리 받기(shell)에.
 *   - Cloudflare Pages 용 _headers(sw.js·version.json 은 저장하지 말 것). GitHub Pages 는 이 파일을 쓰지 않음(무해).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(ROOT, process.env.REPO_DIR || "..");
const OUT = path.resolve(ROOT, process.env.OUT_DIR || "out");
const SKIP_TOP = new Set(["site", "resources", "README.md", "CLAUDE.md", "node_modules"]);
const skip = (name) => SKIP_TOP.has(name) || name.startsWith(".") || name.startsWith("_");
const STAMP_ONLY = process.argv.includes("--stamp-only");

if (!fs.existsSync(path.join(OUT, "index.html"))) {
  console.error("out/ 이 없습니다. 먼저 배포판 모드로 npm run build (NEXT_PUBLIC_OPEN=1)");
  process.exit(1);
}

const errors = [];
let files = 0;
function copy(src, dest, rel) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    if (fs.existsSync(dest) && !fs.statSync(dest).isDirectory()) return errors.push(`겹침(파일↔폴더): ${rel}`);
    fs.mkdirSync(dest, { recursive: true });
    for (const n of fs.readdirSync(src)) {
      if (n === ".git" || n === ".DS_Store") continue;
      copy(path.join(src, n), path.join(dest, n), `${rel}/${n}`);
    }
    return;
  }
  if (fs.existsSync(dest)) return errors.push(`Next 결과와 겹치는 파일: ${rel}`);
  fs.copyFileSync(src, dest);
  files++;
}

const tops = fs.readdirSync(REPO).filter((n) => !skip(n));
if (!STAMP_ONLY) for (const n of tops) copy(path.join(REPO, n), path.join(OUT, n), n);
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

/* 과목 폴더가 모두 들어갔는지 */
const courses = JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "courses.json"), "utf8"));
for (const c of courses) {
  if (!fs.existsSync(path.join(OUT, c.repo, "index.html"))) errors.push(`과목 첫 화면이 없습니다: ${c.repo}/index.html`);
}

/* ---------- 앱으로 쓰기(PWA): 버전 찍기 · 허브 화면 파일을 목록에 · Cloudflare 머리말 ---------- */
const pwaLog = [];
{
  const vPath = path.join(OUT, "version.json"), swPath = path.join(OUT, "sw.js"), mPath = path.join(OUT, "offline-manifest.json");
  if (!fs.existsSync(vPath) || !fs.existsSync(swPath) || !fs.existsSync(mPath)) {
    pwaLog.push("! sw.js·version.json·offline-manifest.json 이 없어 앱(PWA) 단계를 건너뜀(build_open.mjs 로 다시 만드세요)");
  } else {
    const ver = JSON.parse(fs.readFileSync(vPath, "utf8"));
    const ciSha = process.env.GITHUB_SHA || process.env.CF_PAGES_COMMIT_SHA || "";
    if (!STAMP_ONLY && (process.env.STH_VERSION || ciSha)) {
      const kst = new Date(Date.now() + 9 * 3600e3).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 13);
      ver.content = ver.content || ver.version;
      ver.version = process.env.STH_VERSION || `${kst}-${ciSha.slice(0, 7)}`;
      ver.built = new Date().toISOString();
      ver.sha = ciSha.slice(0, 7) || ver.sha;
      ver.by = process.env.CF_PAGES ? "cloudflare-pages" : process.env.GITHUB_ACTIONS ? "github-actions" : "assemble-open";
      fs.writeFileSync(vPath, JSON.stringify(ver, null, 2) + "\n");
    }
    const sw = fs.readFileSync(swPath, "utf8");
    if (!/const VERSION = "[^"]*";/.test(sw)) errors.push("sw.js 에 VERSION 줄이 없음");
    fs.writeFileSync(swPath, sw.replace(/const VERSION = "[^"]*";/, `const VERSION = ${JSON.stringify(ver.version)};`));

    /* 허브 화면 파일 = out/ 에서 저장소 뿌리에서 복사한 것을 모두 뷔 나머지. Next 이동 조각(.txt)·자료실(크고 자주 안 씀)은 뺌 */
    const man = JSON.parse(fs.readFileSync(mPath, "utf8"));
    const repoTop = new Set(tops);
    const fromRepo = (rel) => {
      const top = rel.split("/")[0];
      if (!repoTop.has(top)) return false;
      return fs.existsSync(path.join(REPO, rel)); /* maps/ 처럼 Next 와 폴더를 나눠 쓰는 경우 파일로 가름 */
    };
    const walk = (rel) => {
      const p = path.join(OUT, rel);
      if (fs.statSync(p).isFile()) return [{ p: rel, s: fs.statSync(p).size }];
      return fs.readdirSync(p).flatMap((n) => walk(rel ? `${rel}/${n}` : n));
    };
    const nextFiles = walk("").filter((f) => !fromRepo(f.p) && !/\.txt$/.test(f.p) && !/(^|\/)(\.nojekyll|_headers)$/.test(f.p) && !/^(resources|_not-found)\//.test(f.p));
    const subjRe = new RegExp(`^(?:c|board|u)/(${courses.map((c) => c.repo.replace(/-/g, "\\-")).join("|")})/`);
    const shellSet = new Set(man.shell.map((f) => f.p));
    let addShell = 0, addSubj = 0;
    for (const f of nextFiles) {
      const m = subjRe.exec(f.p);
      if (m && man.subjects[m[1]]) {
        const sub = man.subjects[m[1]];
        if (!sub.files.some((x) => x.p === f.p)) { sub.files.push(f); sub.bytes += f.s; addSubj++; }
      } else if (!shellSet.has(f.p)) { man.shell.push(f); shellSet.add(f.p); addShell++; }
    }
    man.version = ver.version;
    fs.writeFileSync(mPath, JSON.stringify(man) + "\n");
    const shellMB = man.shell.reduce((n, f) => n + f.s, 0) / 1048576;
    pwaLog.push(`앱(PWA): 버전 ${ver.version} · 미리 받기 ${man.shell.length}개 ${shellMB.toFixed(1)}MB(허브 화면 +${addShell}) · 과목 내려받기에 허브 과목 화면 +${addSubj}`);
    if (!fs.existsSync(path.join(OUT, "manifest.webmanifest"))) errors.push("manifest.webmanifest 없음(app/manifest.ts)");
    if (!fs.existsSync(path.join(OUT, "pwa.js"))) errors.push("pwa.js 없음");
  }
  fs.writeFileSync(path.join(OUT, "_headers"), [
    "# Cloudflare Pages 머리말(GitHub Pages 는 쓰지 않음). 앱 새 버전이 바로 퍼지도록 sw.js·version.json 은 저장하지 않음",
    "/sw.js", "  Cache-Control: no-cache",
    "/version.json", "  Cache-Control: no-store",
    "/offline-manifest.json", "  Cache-Control: no-cache",
    "/class-config.js", "  Cache-Control: no-cache",
    "",
  ].join("\n"));
}

console.log(STAMP_ONLY ? "버전만 다시 찍음(--stamp-only)" : `조립(배포판): 저장소 뿌리 ${tops.length}곳(${tops.join(", ")})에서 파일 ${files}개를 out/ 에 더함`);
for (const l of pwaLog) console.log("  " + l);
if (errors.length) {
  for (const e of errors.slice(0, 50)) console.error("  ✗ " + e);
  process.exit(1);
}
console.log("  ✓ 과목 " + courses.length + "개 폴더와 허브 화면이 out/ 에 함께 있음");
