"use client";

import { useEffect, useState } from "react";

/* 배포판(OPEN) 전용: 학생 QR 주소에 붙일 반 연결 꼬리(?c=연결 · &cls=반) — pwa.js 의 ?c= 규칙과 같음.
 * 연결은 뿌리 class-config.js(STH_SHARE_URL, 먼저) 또는 이 기기의 '우리 반 연결하기'(localStorage sth-class-conn).
 * 원본 허브(open 아님)는 늘 null — 화면이 바뀌지 않음. 이 훅은 아무것도 저장하지 않음(교사 기기 표시도 안 함). */
export type ClassConn = { id: string; from: "config" | "device"; classes: { v: string; t: string }[] };

const URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/(AKfy[0-9A-Za-z_-]{20,200})\/exec$/;
const ID_RE = /^AKfy[0-9A-Za-z_-]{20,200}$/;

type W = Window & { STH_SHARE_URL?: string; STH_CLASSES?: unknown };
const norm = (list: unknown) =>
  (Array.isArray(list) ? list : [])
    .map((c) => (typeof c === "string" ? { v: c, t: c } : { v: String((c as { v?: string })?.v || ""), t: String((c as { t?: string; v?: string })?.t || (c as { v?: string })?.v || "") }))
    .filter((c) => c.v);

function read(): ClassConn | null {
  const w = window as W;
  const cfg = typeof w.STH_SHARE_URL === "string" ? URL_RE.exec(w.STH_SHARE_URL.trim()) : null;
  if (cfg) return { id: cfg[1], from: "config", classes: norm(w.STH_CLASSES) };
  try {
    const c = JSON.parse(localStorage.getItem("sth-class-conn") || "null");
    if (c && ID_RE.test(c.id || "")) return { id: c.id, from: "device", classes: norm(c.classes) };
    if (c && URL_RE.test(c.url || "")) return { id: URL_RE.exec(c.url)![1], from: "device", classes: norm(c.classes) };
  } catch {}
  return null;
}

export function useClassConn(open: boolean, base: string): ClassConn | null {
  const [conn, setConn] = useState<ClassConn | null>(null);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const upd = () => alive && setConn(read());
    /* class-config.js 를 아직 안 읽었으면 읽은 뒤 다시(ClassConnect·pwa.js 와 같은 <script data-class-config> 하나) */
    if (typeof (window as W).STH_SHARE_URL !== "string") {
      let s = document.querySelector<HTMLScriptElement>("script[data-class-config]");
      if (!s) {
        s = document.createElement("script");
        s.src = `${base}/class-config.js`;
        s.dataset.classConfig = "1";
        const el = s;
        el.addEventListener("load", () => (el.dataset.state = "load"));
        el.addEventListener("error", () => (el.dataset.state = "error"));
        document.head.appendChild(el);
      }
      if (!s.dataset.state) {
        s.addEventListener("load", upd);
        s.addEventListener("error", upd);
      }
    }
    queueMicrotask(upd);
    window.addEventListener("storage", upd);
    return () => {
      alive = false;
      window.removeEventListener("storage", upd);
    };
  }, [open, base]);
  return conn;
}

/* 학생 주소 + 반 연결 꼬리. 이 기기 연결(device)은 늘 c, 설정 파일 연결(config)은 반을 골랐을 때만 c+cls */
export function withConn(url: string, conn: ClassConn | null, cls: string): string {
  if (!conn || (conn.from !== "device" && !cls)) return url;
  const q = `c=${encodeURIComponent(conn.id)}${cls ? `&cls=${encodeURIComponent(cls)}` : ""}`;
  return url + (url.includes("?") ? "&" : "?") + q;
}
