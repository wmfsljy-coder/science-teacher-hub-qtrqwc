#!/usr/bin/env node
/* 배포판 빌드 결과(out/)를 GitHub Pages 처럼 보여 주는 아주 작은 내 컴퓨터용 서버.
 * 사용: node scripts/serve-open.mjs [포트=4173] [--base /저장소이름] [--dir out]
 *   basePath 는 --base, 없으면 BASE_PATH 환경 변수(빌드 때와 같아야 함), 그것도 없으면 빈칸(/).
 * 폴더 주소 끝에 / 가 없으면 Pages 처럼 / 를 붙여 넘겨줍니다(단원 화면의 상대 주소가 맞게). */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(n);
  if (i < 0) return null;
  const v = args[i + 1];
  return v == null || v.startsWith("--") ? "" : v; /* --base 뒤가 비면(사용자 페이지) 빈칸 */
};
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(HERE, opt("--dir") || "out");
const BASE = (opt("--base") ?? process.env.BASE_PATH ?? "").replace(/\/+$/, "");
const PORT = Number(args.find((a) => /^\d+$/.test(a)) || 4173);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".kml": "application/vnd.google-earth.kml+xml",
};

http
  .createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    let p = decodeURIComponent(u.pathname);
    if (BASE && (p === "/" || p === BASE)) {
      res.writeHead(302, { Location: BASE + "/" });
      return res.end();
    }
    if (BASE && !p.startsWith(BASE + "/")) {
      res.writeHead(404, { "Content-Type": TYPES[".html"] });
      return res.end("not found");
    }
    p = p.slice(BASE.length) || "/";
    let file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) {
      res.writeHead(403);
      return res.end();
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!u.pathname.endsWith("/")) {
        res.writeHead(301, { Location: u.pathname + "/" + u.search });
        return res.end();
      }
      file = path.join(file, "index.html");
    }
    if (!fs.existsSync(file) && fs.existsSync(file + ".html")) file += ".html";
    /* Next 미리 불러오기 조각: __next.c.$d$repo.__PAGE__.txt → __next.c/$d$repo/__PAGE__.txt (Windows 빌드는 폴더로 만듦) */
    if (!fs.existsSync(file)) {
      const m = /^__next\.([^.]+)\.(.+\.txt)$/.exec(path.basename(file));
      if (m) {
        const alt = path.join(path.dirname(file), "__next." + m[1], ...m[2].replace(/\.txt$/, "").split(".")) + ".txt";
        if (fs.existsSync(alt)) file = alt;
      }
    }
    if (!fs.existsSync(file)) {
      res.writeHead(404, { "Content-Type": TYPES[".html"] });
      return res.end(fs.existsSync(path.join(ROOT, "404.html")) ? fs.readFileSync(path.join(ROOT, "404.html")) : "not found");
    }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, () => console.log(`http://localhost:${PORT}${BASE}/  (${ROOT})`));
