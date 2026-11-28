#!/usr/bin/env node
/* 단원 id 검사 — episodes.js 가 찾는 id 가 index.html 에 모두 있는지, 같은 id 가 두 번 쓰이지 않았는지 봅니다.
 * 사용: node _tools/check_ids.mjs integrated-science-2/2-2
 * (원본 허브의 _tools/check_ids.py 와 같은 검사를 Node 로 옮긴 것) */
import fs from "node:fs";

const d = (process.argv[2] || "").replace(/[\\/]+$/, "");
if (!d || !fs.existsSync(`${d}/index.html`)) {
  console.error("사용: node _tools/check_ids.mjs <과목 폴더>/<단원>");
  process.exit(2);
}
const html = fs.readFileSync(`${d}/index.html`, "utf8");
const js = fs.existsSync(`${d}/episodes.js`) ? fs.readFileSync(`${d}/episodes.js`, "utf8") : "";
const all = (s, re) => [...s.matchAll(re)].map((m) => m[1]);

const ids = all(html, /\bid="([^"]+)"/g);
const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))].sort();
const want = new Set([
  ...all(js, /\$\("([^"]+)"\)/g),
  ...all(js, /getElementById\("([^"]+)"\)/g),
  ...all(js, /\b(?:mount|gate|root|veil):\s*"([^"]+)"/g),
  ...all(js, /(?:sthMission|done)\("([^"]+)"/g),
]);
const made = new Set([...all(js, /id='([^']+)'/g), ...all(js, /id=\\"([^"\\]+)\\"/g)]);
const has = new Set(ids);
const missing = [...want].filter((i) => !has.has(i) && !made.has(i) && !i.endsWith("-recap")).sort();

let bad = false;
if (dup.length) { console.log("중복 id:", dup); bad = true; }
if (missing.length) { console.log("HTML에 없는 id:", missing); bad = true; }
for (const need of ["../assets/theme.js", "../assets/story.js", "../assets/share-config.js", "../assets/share.js", "episodes.js", "../assets/story.css"]) {
  if (!html.includes(need)) { console.log("빠진 파일 참조:", need); bad = true; }
}
if (js.includes("requestAnimationFrame")) { console.log("requestAnimationFrame 사용 금지(setTimeout 사용)"); bad = true; }
console.log(bad ? "↑ 고쳐야 함" : "문제 없음", "| id", ids.length, "개, JS 참조", want.size, "개");
process.exit(bad ? 1 : 0);
