"use client";

import { useEffect, useState, type ReactNode } from "react";

/* 배포판(OPEN) 전용: '우리 학교 연결 키트' 설정 파일(저장소 뿌리 class-config.js)을 화면이 열린 뒤 읽어,
 * 웹 앱 주소(window.STH_SHARE_URL)가 있으면 교사 화면(class/·records/) 메뉴를 보여 줍니다.
 * Next 빌드는 정적이라 빌드 때가 아니라 브라우저에서 정합니다(선생님이 GitHub 에서 class-config.js 만 고치면 됨).
 * 원본 허브(OPEN 아님)에서는 쓰지 않습니다. */
declare global {
  interface Window {
    STH_SHARE_URL?: string;
  }
}

function connected(): boolean {
  return typeof window.STH_SHARE_URL === "string" && window.STH_SHARE_URL.trim() !== "";
}

/* class-config.js 를 한 번만 불러옴(여러 곳에서 불러도 <script> 하나). 결과: true 연결됨 · false 꺼짐/못 읽음 · null 읽는 중 */
function useConnected(base: string): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const set = (v: boolean) => {
      if (alive) setOn(v);
    };
    if (typeof window.STH_SHARE_URL === "string") {
      set(connected());
      return () => {
        alive = false;
      };
    }
    let s = document.querySelector<HTMLScriptElement>("script[data-class-config]");
    if (s && s.dataset.state) {
      set(s.dataset.state === "load" && connected());
      return () => {
        alive = false;
      };
    }
    if (!s) {
      s = document.createElement("script");
      s.src = `${base}/class-config.js`;
      s.dataset.classConfig = "1";
      const el = s;
      el.addEventListener("load", () => (el.dataset.state = "load"));
      el.addEventListener("error", () => (el.dataset.state = "error"));
      document.head.appendChild(el);
    }
    const onLoad = () => set(connected());
    const onError = () => set(false);
    s.addEventListener("load", onLoad);
    s.addEventListener("error", onError);
    const el = s;
    return () => {
      alive = false;
      el.removeEventListener("load", onLoad);
      el.removeEventListener("error", onError);
    };
  }, [base]);
  return on;
}

/* 연결됐을 때만 children(교사 화면 메뉴 링크)을 보여 줌 */
export function ClassOnly({ base, children }: { base: string; children: ReactNode }) {
  const on = useConnected(base);
  return on ? <>{children}</> : null;
}

/* 아래쪽 한 줄: 연결 상태 + 연결 키트 안내 */
export function ClassStatus({ base, kitUrl }: { base: string; kitUrl: string }) {
  const on = useConnected(base);
  const link = (
    <a className="underline underline-offset-2 hover:text-teal-700 dark:hover:text-teal-300" href={kitUrl}>
      연결 키트 안내(KIT.md)
    </a>
  );
  if (on === null) return null;
  return on ? (
    <p data-class-status="on">
      우리 학교 연결: 켜짐(class-config.js) · 학생 기록은 선생님 구글 시트에 모입니다 · 끄려면 {link}
    </p>
  ) : (
    <p data-class-status="off">우리 학교 연결: 아직 연결하지 않았습니다 — {link}</p>
  );
}
