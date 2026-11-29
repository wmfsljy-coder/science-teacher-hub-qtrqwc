import type { MetadataRoute } from "next";
import { BASE, OPEN } from "@/lib/content";

/* 홈 화면 아이콘(2026-11-08): 지구 + 원자 궤도, 청록. 원본 그림은 app/icon.svg */
export const dynamic = "force-static";
export default function manifest(): MetadataRoute.Manifest {
  /* 배포판(OPEN): 설치하는 앱. 주소는 이 파일(manifest.webmanifest) 위치 기준 상대 주소라 basePath(/science-hub-open/, /, 복사본)와 상관없이 같음.
   * 서비스 워커는 뿌리 sw.js(pwa.js 가 등록). 원본 허브는 아래 값 그대로(서비스 워커 없음) */
  if (OPEN)
    return {
      id: "./",
      name: "과학 수업 허브",
      short_name: "과학 허브",
      description: "고등학교 과학 12과목 44단원 인터랙티브 수업 모음 — 설치하면 내려받은 과목은 인터넷 없이도 씁니다",
      start_url: "./",
      scope: "./",
      display: "standalone",
      orientation: "any",
      background_color: "#f8fafc",
      theme_color: "#0B5E58",
      lang: "ko",
      categories: ["education"],
      icons: [
        { src: "icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    };
  return {
    name: "과학 수업 허브",
    short_name: "과학 허브",
    description: "고등학교 과학 12과목 44단원 인터랙티브 수업 모음",
    start_url: `${BASE}/`,
    scope: `${BASE}/`,
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0B5E58",
    lang: "ko",
    icons: [
      { src: `${BASE}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${BASE}/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${BASE}/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}