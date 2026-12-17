#!/usr/bin/env node
/*
 * 수업용 기출 올리기 — 비공개 드라이브 폴더의 manifest.json + 문항 그림(webp)을 '우리 반 공유' 시트(뒷단 exam.gs)에 넣고,
 * 공개 색인 exam/index.json(문항 그림·정답 없이 '몇 년 몇 월 몇 번 + 공식 원문 주소'만)을 만든다.
 *
 *   node _tools/exam/upload.mjs --dir "G:\내 드라이브\클로드 작업\1_학교문서\과학허브_수업용기출_비공개" [--index-only] [--dry]
 *
 * 열쇠는 파일·명령줄에 적지 않는다. 실행할 때 환경 변수로만 준다(교사 열쇠 = 시트 설정 B1, 관리 열쇠 = B5):
 *   $env:STH_KEY = '…'; $env:STH_ADMIN = '…'; node _tools/exam/upload.mjs --dir …; Remove-Item Env:STH_KEY, Env:STH_ADMIN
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
if (path.resolve(DIR).startsWith(HUB)) { console.error("비공개 폴더가 저장소 안에 있으면 안 됩니다"); process.exit(1); }

const ID = /^[a-z0-9][a-z0-9-]{2,39}$/, UNIT = /^[a-z]{2,5}[0-9]?-[0-9]{1,2}(-[0-9]{1,2})?$/;
const man = JSON.parse(fs.readFileSync(path.join(DIR, "manifest.json"), "utf8"));
const items = man.filter((m) => m && ID.test(String(m.id || "")) && (UNIT.test(String(m.unit || "")) || UNIT.test(String(m.alt || ""))));
console.log(`manifest ${man.length}개 중 단원이 붙은 문항 ${items.length}개`);

/* ---- 공개 색인: 출처·번호·핵심(우리가 쓴 말)·공식 주소만. 그림·정답·발문은 넣지 않는다 ---- */
const pub = [];
for (const m of items) {
  for (const u of [m.unit, m.alt].filter((x) => UNIT.test(String(x || "")))) {
    pub.push({ unit: u, sec: String(m.sec || ""), src: `${m.exam} ${m.subject}`.trim(), no: +m.no || 0, topic: String(m.topic || "").slice(0, 40),
      url: /^https:\/\/[^\s"'<>]+$/.test(String(m.srcUrl || "")) ? m.srcUrl : "" });
  }
}
pub.sort((a, b) => (a.unit + a.sec + a.src).localeCompare(b.unit + b.sec + b.src) || a.no - b.no);
const idxPath = path.join(HUB, "exam", "index.json");
if (!DRY) fs.writeFileSync(idxPath, JSON.stringify(pub, null, 0).replace(/\},\{/g, "},\n{") + "\n");
console.log(`공개 색인 ${pub.length}줄 → ${path.relative(HUB, idxPath)}${DRY ? " (--dry: 쓰지 않음)" : ""}`);
if (INDEX_ONLY) process.exit(0);

/* ---- 시트에 넣기 ---- */
const cfg = fs.readFileSync(path.join(HUB, "assets", "share-config.js"), "utf8");
const URL_ = (/STH_SHARE_URL\s*=\s*"([^"]+)"/.exec(cfg) || [])[1];
const KEY = process.env.STH_KEY, ADMIN = process.env.STH_ADMIN;
if (!URL_ || !KEY || !ADMIN) { console.error("공유 주소 또는 환경 변수 STH_KEY·STH_ADMIN 이 없습니다"); process.exit(1); }

const body = (m) => {
  const f = path.join(DIR, m.file || `문항/${m.id}.webp`);
  const data = fs.existsSync(f) ? fs.readFileSync(f).toString("base64") : null;
  return { id: m.id, unit: [m.unit, m.alt].filter((x) => UNIT.test(String(x || ""))).join(" "), sec: m.sec || "", src: `${m.exam} ${m.subject}`.trim(),
    no: m.no, ans: m.ans == null ? null : String(m.ans), pts: m.pts || null, topic: m.topic || "", w: m.w || 0, h: m.h || 0, data };
};
let sent = 0, bytes = 0;
for (let i = 0; i < items.length; ) {
  const batch = []; let size = 0;
  while (i < items.length && batch.length < 12 && size < 1.5e6) { const b = body(items[i++]); size += (b.data || "").length; batch.push(b); }
  bytes += size;
  if (DRY) { console.log(`  (dry) ${batch.length}개 ${Math.round(size / 1024)}KB`); continue; }
  const r = await fetch(URL_, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "examPut", key: KEY, admin: ADMIN, items: batch }), redirect: "follow" });
  const j = await r.json().catch(() => ({ ok: false, error: "답을 읽지 못함 " + r.status }));
  if (!j.ok) { console.error("  ✗", j.error, j.bad || ""); process.exit(1); }
  sent += j.put; console.log(`  ✓ ${sent}/${items.length}`);
}
console.log(`끝: ${sent}개 넣음, 그림 ${Math.round(bytes / 1024)}KB`);
