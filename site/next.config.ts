import type { NextConfig } from "next";
import ORIGIN from "./lib/origin.json";

/* GitHub Pages 주소가 https://wmfsljy-coder.github.io/science-teacher-hub-qtrqwc/ 이므로 basePath 를 붙입니다.
 * 배포판 모드(NEXT_PUBLIC_OPEN=1, 또는 lib/origin.json 의 open:true)는 basePath 를 빌드 때 BASE_PATH 로 정합니다
 * (GitHub Actions 가 /<저장소 이름>, <계정>.github.io 저장소면 빈칸). */
const OPEN = process.env.NEXT_PUBLIC_OPEN === "1" || ORIGIN.open === true;
const basePath = OPEN ? (process.env.BASE_PATH ?? "").replace(/\/+$/, "") : process.env.BASE_PATH || ORIGIN.basePath;

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: OPEN ? { NEXT_PUBLIC_BASE_PATH: basePath, NEXT_PUBLIC_OPEN: "1" } : { NEXT_PUBLIC_BASE_PATH: basePath },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;