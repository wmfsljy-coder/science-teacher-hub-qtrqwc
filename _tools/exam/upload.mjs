#!/usr/bin/env node
/*
 * 수업용 기출 올리기 — 비공개 드라이브 폴더의 manifest.json + 문항 그림(webp)을 '우리 반 공유' 시트(뒷단 exam.gs)에 넣고,
 * 공개 색인 exam/index.json(문항 그림·정답 없이 '몇 년 몇 월 몇 번 + 공식 원문 주소'만)을 만든다.
 *
 *   node _tools/exam/upload.mjs --dir "G:\내 드라이브\클로드 작업\1_학교문서\과학허브_수업용기출_비공개" [--index-only] [--dry]
 *
 * 열쇠는 파일·명령줄·명령 기록에 남기지 않는다. 실행하면 교사 열쇠(시트 설정 B1)와 관리 열쇠(B5)를 화면에 보이지 않게 묻는다.
 *
 * 문항 그림은 절대 이 저장소에 두지 않는다(공개 저장소 — 누구나 내려받을 수 있음). 이 스크립트도 그림을 저장소에 쓰지 않는다.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DIR = opt("--dir");
const INDEX_ONLY = args.includes("--index-only"), DRY = args.includes("--dry");
if (!DIR) { console.error("--dir <비공개 폴더> 가 필요합니다"); process.exit(1); }
{ const rel = path.relative(fs.realpathSync(HUB), fs.realpathSync(path.resolve(DIR))); if (!rel || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel))) { console.error("비공개 폴더가 저장소 안에 있으면 안 됩니다"); process.exit(1); } }

const ID = /^[a-z0-9][a-z0-9-]{2,39}$/, UNIT = /^[a-z]{2,5}[0-9]?-[0-9]{1,2}(-[0-9]{1,2})?$/;
const man = JSON.parse(fs.readFileSync(path.join(DIR, "manifest.json"), "utf8"));
if (!Array.isArray(man)) { console.error("manifest.json 은 배열이어야 합니다"); process.exit(1); }
/* id·단원은 서버의 열람 범위를 정하므로 자료형부터 검사한다(배열·객체를 String() 으로 바꿔 통과시키지 않게) — 비어 있지 않은 문자열이 아닌 값이 있으면 멈춘다 */
{ const wrong = [];
  man.forEach((m, i) => {
    if (!m || typeof m !== "object" || Array.isArray(m)) { wrong.push(`${i}번째: 항목이 객체가 아님`); return; }
    for (const k of ["id", "unit", "alt"]) { const v = m[k]; if (v != null && v !== "" && typeof v !== "string") wrong.push(`${m.id || i}: ${k} 가 문자열이 아님(${Array.isArray(v) ? "배열" : typeof v})`); }
  });
  if (wrong.length) { console.error("manifest 에 잘못된 값이 있어 멈춥니다(아무것도 쓰거나 보내지 않음):\n  " + wrong.slice(0, 20).join("\n  ")); process.exit(1); } }
const unitsOf = (m) => [m.unit, m.alt].filter((x) => typeof x === "string" && UNIT.test(x));   /* 색인과 업로드가 같은 단원 목록을 쓴다 */
const items = man.filter((m) => typeof m.id === "string" && ID.test(m.id) && unitsOf(m).length);
console.log(`manifest ${man.length}개 중 단원이 붙은 문항 ${items.length}개`);
{ const seenId = new Set(), dup = new Set(); for (const m of man) { const k = String((m && m.id) || ""); if (seenId.has(k)) dup.add(k); seenId.add(k); }
  if (dup.size) { console.error("manifest 에 같은 id 가 여러 번 있습니다:", [...dup].join(", ")); process.exit(1); } }

/* ---- 그림 파일 검사(색인·업로드보다 먼저, 전부): 비공개 폴더 안(링크를 따라간 실제 위치 기준)의 .webp 이고 내용도 WebP 인 것만 ---- */
const ROOT = fs.realpathSync(path.resolve(DIR));
const fileOf = (m) => {
  const f = path.resolve(ROOT, String(m.file || `문항/${m.id}.webp`));
  const no = (why) => { console.error(`그림 파일을 쓸 수 없습니다(${why}): ${m.id} — 아무것도 넣지 않고 멈춥니다`); process.exit(1); };
  if (!fs.existsSync(f)) no("없음");
  const real = fs.realpathSync(f), rel = path.relative(ROOT, real);
  if (!rel || rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel)) no("비공개 폴더 밖");
  if (!/\.webp$/i.test(real) || !fs.statSync(real).isFile()) no("webp 파일 아님");
  /* 파일 전체를 한 번 읽어 검사하고, 업로드 때는 이 내용을 그대로 보낸다(그사이 파일이 바뀌어도 검사한 것만 나감) */
  const buf = fs.readFileSync(real);
  if (!isWebp(buf)) no("내용이 WebP 아님");
  return buf.toString("base64");
};
const isWebp = (b) => b.length > 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP"
  && ["VP8 ", "VP8L", "VP8X"].includes(b.toString("latin1", 12, 16)) && b.readUInt32LE(4) + 8 === b.length;
const FILES = new Map(items.map((m) => [m.id, fileOf(m)]));

const official = (s) => { try { const x = new URL(String(s || "")); return x.protocol === "https:" && !x.username && !x.password && /^(www\.)?(suneung\.re\.kr|kice\.re\.kr|ebsi\.co\.kr|(sen|goe|ice|pen|dge|gen|dje|use|sje|kwe|cbe|cne|jbe|jne|gbe|gne|jje)\.go\.kr)$/.test(x.hostname); } catch { return false; } };
/* ---- 공개 색인: 출처·번호·핵심(우리가 쓴 말)·공식 주소만. 그림·정답·발문은 넣지 않는다 ---- */
/* 공개 저장소에 올라가는 칸이므로 원본 값의 자료형·형식·길이를 먼저 검사하고(자르기·바꾸기 전에), 검사한 값만 넣는다.
   하나라도 어긋나면 색인을 쓰기 전에 멈춘다(그림 데이터·해설이 실수로 섞이지 않게) */
const LONGRUN = /[A-Za-z0-9+/=_-]{40,}/;   /* base64 같은 긴 덩어리 */
const bad = [];
const txt = (m, k, max) => {
  const v = m[k];
  if (v == null || v === "") return "";
  if (typeof v !== "string") { bad.push(`${m.id}: ${k} 가 문자열이 아님(${Array.isArray(v) ? "배열" : typeof v})`); return ""; }
  if (LONGRUN.test(v)) bad.push(`${m.id}: ${k} 에 긴 데이터 덩어리`);
  if (max && v.length > max) bad.push(`${m.id}: ${k} ${v.length}자(${max}자까지)`);
  return v;
};
const pub = [], CHECKED = new Map();   /* 검사를 마친 값 — 업로드 요청도 이것을 쓴다 */
for (const m of items) {
  const sec = m.sec == null || m.sec === "" ? "" : (typeof m.sec === "string" || typeof m.sec === "number") && /^\d{1,2}$/.test(String(m.sec)) ? String(m.sec) : (bad.push(`${m.id}: 소단원(sec) 형식`), "");
  const no = m.no == null || m.no === "" ? 0 : (typeof m.no === "string" || typeof m.no === "number") && /^\d{1,2}$/.test(String(m.no)) ? Number(m.no) : (bad.push(`${m.id}: 번호(no) 형식`), 0);
  const src = `${txt(m, "exam", 40)} ${txt(m, "subject", 20)}`.trim();
  const topic = txt(m, "topic", 0).slice(0, 40);   /* 검사는 원본 전체로, 자르기는 그 뒤 */
  const su = txt(m, "srcUrl", 300);
  const url = su && official(su) ? su : "";
  CHECKED.set(m.id, { sec, src, no });
  for (const u of unitsOf(m)) pub.push({ unit: u, sec, src, no, topic, url });
}
pub.sort((a, b) => (a.unit + a.sec + a.src).localeCompare(b.unit + b.sec + b.src) || a.no - b.no);
if (bad.length) { console.error("공개 색인에 넣을 수 없는 값이 있어 멈춥니다(아무것도 쓰지 않음):\n  " + bad.slice(0, 20).join("\n  ")); process.exit(1); }
const idxPath = path.join(HUB, "exam", "index.json");
/* 항목마다 따로 직렬화해 줄로 잇는다(문자열 안의 '},{' 를 건드리지 않게) */
if (!DRY) fs.writeFileSync(idxPath, "[" + pub.map((x) => JSON.stringify(x)).join(",\n") + "]\n");
console.log(`공개 색인 ${pub.length}줄 → ${path.relative(HUB, idxPath)}${DRY ? " (--dry: 쓰지 않음)" : ""}`);
if (INDEX_ONLY) process.exit(0);

/* ---- 시트에 넣기 ---- */
const cfg = fs.readFileSync(path.join(HUB, "assets", "share-config.js"), "utf8");
const URL_ = (/STH_SHARE_URL\s*=\s*"([^"]+)"/.exec(cfg) || [])[1];
const ask = (q) => new Promise((ok) => {   /* 입력한 글자를 화면에 보이지 않게 묻는다 */
  process.stdout.write(q); const inp = process.stdin; let s = "";
  inp.setRawMode && inp.setRawMode(true); inp.resume(); inp.setEncoding("utf8");
  const on = (c) => { for (const ch of c) { if (ch === "\r" || ch === "\n") { inp.removeListener("data", on); inp.setRawMode && inp.setRawMode(false); inp.pause(); process.stdout.write("\n"); return ok(s.trim()); } if (ch === "\u0003") process.exit(1); if (ch === "\u007f" || ch === "\b") s = s.slice(0, -1); else s += ch; } };
  inp.on("data", on);
});
const KEY = DRY ? "" : await ask("교사 열쇠(시트 설정 B1): "), ADMIN = DRY ? "" : await ask("관리 열쇠(시트 설정 B5): ");
if (!DRY && (!URL_ || !KEY || !ADMIN)) { console.error("공유 주소 또는 열쇠가 없습니다"); process.exit(1); }

const body = (m) => {
  const data = FILES.get(m.id);   /* 위에서 검사한 내용 그대로 */
  const c = CHECKED.get(m.id);
  return { id: m.id, unit: unitsOf(m).join(" "), sec: c.sec, src: c.src,
    no: c.no, ans: m.ans == null ? null : String(m.ans), pts: m.pts || null, topic: m.topic || "", w: m.w || 0, h: m.h || 0,
    /* 해설(공식 정답 및 해설을 그대로 옮긴 것) — 로그인한 수업 반 학생이 '정답·해설 보기'를 누를 때만 보인다 */
    aim: String(m.aim || ""), expl: String(m.expl || ""), explSrc: String(m.explSrc || ""),
    explUrl: /^https:\/\//.test(String(m.explUrl || "")) ? String(m.explUrl) : "", data };
};
let sent = 0, bytes = 0;
for (let i = 0; i < items.length; ) {
  const batch = []; let size = 0;
  while (i < items.length && batch.length < 12 && size < 1.5e6) { const b = body(items[i++]); size += (b.data || "").length; batch.push(b); }
  bytes += size;
  if (DRY) { console.log(`  (dry) ${batch.length}개 ${Math.round(size / 1024)}KB`); continue; }
  const r = await fetch(URL_, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "examPut", key: KEY, admin: ADMIN, items: batch }), redirect: "follow" });
  const j = await r.json().catch(() => ({ ok: false, error: "답을 읽지 못함 " + r.status }));
  if (!j.ok) { console.error("  ✗", j.error, j.bad || "", j.failed ? "못 쓴 문항: " + j.failed.join(", ") : ""); process.exit(1); }
  sent += j.put; console.log(`  ✓ ${sent}/${items.length}`);
}
console.log(`끝: ${sent}개 넣음, 그림 ${Math.round(bytes / 1024)}KB`);
