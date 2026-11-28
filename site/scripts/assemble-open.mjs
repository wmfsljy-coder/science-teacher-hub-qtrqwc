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
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(ROOT, process.env.REPO_DIR || "..");
const OUT = path.resolve(ROOT, process.env.OUT_DIR || "out");
const SKIP_TOP = new Set(["site", "resources", "README.md", "CLAUDE.md", "node_modules"]);
const skip = (name) => SKIP_TOP.has(name) || name.startsWith(".") || name.startsWith("_");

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
for (const n of tops) copy(path.join(REPO, n), path.join(OUT, n), n);
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

/* 과목 폴더가 모두 들어갔는지 */
const courses = JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "courses.json"), "utf8"));
for (const c of courses) {
  if (!fs.existsSync(path.join(OUT, c.repo, "index.html"))) errors.push(`과목 첫 화면이 없습니다: ${c.repo}/index.html`);
}

console.log(`조립(배포판): 저장소 뿌리 ${tops.length}곳(${tops.join(", ")})에서 파일 ${files}개를 out/ 에 더함`);
if (errors.length) {
  for (const e of errors.slice(0, 50)) console.error("  ✗ " + e);
  process.exit(1);
}
console.log("  ✓ 과목 " + courses.length + "개 폴더와 허브 화면이 out/ 에 함께 있음");
