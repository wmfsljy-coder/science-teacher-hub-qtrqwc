"use client";

import { useSyncExternalStore, type ReactNode } from "react";

/* 배포판 대문 초록 안내창 전체를 접고 펴는 틀.
   처음 방문하면 펼쳐져 있고, 접으면 이 기기에서는 다음에도 접힌 채로 열린다(localStorage "shn-notice" = "closed"). */
const KEY = "shn-notice";
const EV = "shn-notice-change";
function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EV, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EV, cb);
  };
}
function getOpen() {
  try {
    return localStorage.getItem(KEY) !== "closed";
  } catch {
    return true;
  }
}

export default function NoticeFold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const open = useSyncExternalStore(subscribe, getOpen, () => true);
  const toggle = (next: boolean) => {
    if (next === open) return;
    try {
      if (next) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, "closed");
    } catch {}
    window.dispatchEvent(new Event(EV));
  };
  return (
    <details
      role="note"
      open={open}
      onToggle={(e) => toggle((e.currentTarget as HTMLDetailsElement).open)}
      className="group rounded-2xl border-2 border-teal-300 bg-teal-50 px-4 py-3 text-base font-bold text-teal-900 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-100"
    >
      <summary className="flex min-h-9 cursor-pointer select-none flex-wrap items-center gap-x-2 gap-y-1 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
        {summary}
        <span className="ml-auto rounded-lg border-2 border-teal-300 bg-white px-2 py-0.5 text-xs font-bold text-teal-700 group-open:hidden dark:border-teal-700 dark:bg-teal-950 dark:text-teal-300">
          펼치기 ▾
        </span>
        <span className="ml-auto hidden rounded-lg border-2 border-teal-300 bg-white px-2 py-0.5 text-xs font-bold text-teal-700 group-open:inline dark:border-teal-700 dark:bg-teal-950 dark:text-teal-300">
          접기 ▴
        </span>
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
