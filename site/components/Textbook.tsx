"use client";

/*
 * 다른 교과서 대조(교사 전용) — 허브 사이트 공용 조각.
 * 고른 출판사는 localStorage "sth-textbook" 하나로 나눠 씁니다(단원 화면의 assets/textbook-teacher.js 와 같은 값, 기본 비상).
 * - PubPicker: 우리 학교 교과서 고르기 단추(비상·천재·미래엔·지학사·동아)
 * - UnitTextbook: 과목 화면(c/[repo]) 단원 카드의 '📚 교과서 쪽수' 단추 → 소단원별 고른 출판사 쪽수 펼침
 * - BoardTextbookLine: 칠판모드 과목 화면 소단원 카드의 작은 줄(비상이 아닐 때만)
 */
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { TbMatch } from "@/lib/content";

const KEY = "sth-textbook";
const EVT = "sth-textbook";
export const BASE_PUB = "비상";

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVT, cb);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVT, cb);
  };
}
function readPub() {
  try {
    return localStorage.getItem(KEY) || BASE_PUB;
  } catch {
    return BASE_PUB;
  }
}

export function useTextbookPub(): [string, (p: string) => void] {
  const pub = useSyncExternalStore(subscribe, readPub, () => BASE_PUB);
  const set = (p: string) => {
    try {
      localStorage.setItem(KEY, p);
    } catch {
      /* 저장이 막힌 기기: 이 화면에서만 */
    }
    window.dispatchEvent(new Event(EVT));
  };
  return [pub, set];
}

const FIT: Record<string, string> = {
  같음: "bg-green-100 text-green-800 dark:bg-green-900/60 dark:text-green-200",
  일부: "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200",
  없음: "bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200",
  확인불가: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
};
export function FitChip({ fit }: { fit?: string }) {
  if (!fit) return null;
  return <span className={`inline-block rounded-md px-1.5 py-0.5 align-middle text-xs font-extrabold ${FIT[fit] || FIT["확인불가"]}`}>{fit}</span>;
}

/** 쪽 표시: 숫자로 끝나면 '쪽'을 붙임 */
export const pageText = (p?: string) => (p ? `${p}${/[0-9]$/.test(p) ? "쪽" : ""}` : "");

export function TeacherOnlyTag() {
  return <span className="inline-block rounded-full bg-blue-900 px-2 py-0.5 align-middle text-xs font-extrabold text-white dark:bg-blue-600">교사만 보임</span>;
}

export function PubPicker({ publishers, className = "" }: { publishers: string[]; className?: string }) {
  const [pub, setPub] = useTextbookPub();
  return (
    <div role="group" aria-label="우리 학교 교과서 고르기" className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="mr-1 text-sm font-bold text-slate-600 dark:text-slate-300">우리 학교 교과서</span>
      {publishers.map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={p === pub}
          onClick={() => setPub(p)}
          className={`inline-flex min-h-11 min-w-16 items-center justify-center rounded-xl border-2 px-3 text-base font-extrabold transition focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
            p === pub
              ? "border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600"
              : "border-slate-400 bg-white text-slate-900 hover:border-blue-900 dark:border-slate-500 dark:bg-slate-900 dark:text-slate-100"
          }`}
        >
          {p}
          {p === BASE_PUB && <span className="ml-1 text-xs font-bold opacity-80">(기준)</span>}
        </button>
      ))}
    </div>
  );
}

export type UnitTbSub = { n: string; name: string; pubs: Record<string, TbMatch>; extra: number };

/** 과목 화면 단원 카드: '📚 교과서 쪽수' — 펼치면 소단원별 고른 출판사 대응 */
export function UnitTextbook({ id, publishers, subs, noBook, href }: { id: string; publishers: string[]; subs: UnitTbSub[]; noBook: string[]; href: string }) {
  const [open, setOpen] = useState(false);
  const [pub] = useTextbookPub();
  const panelId = `tb-${id}`;
  if (!subs.length) return null;
  return (
    <div className="px-4 pb-4 sm:px-5 sm:pb-5" data-teacher>
      <button
        type="button"
        onClick={() => setOpen((x) => !x)}
        aria-expanded={open}
        aria-controls={panelId}
        className={`inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl border-2 px-3 text-base font-bold transition focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-amber-500 active:scale-[.98] ${
          open
            ? "border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600"
            : "border-blue-900 bg-white text-blue-900 hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-200 dark:hover:bg-blue-950/40"
        }`}
      >
        📚 교과서 쪽수 <span className="text-sm font-extrabold">· {pub}</span>
        <span aria-hidden className="text-sm">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div id={panelId} className="mt-3 rounded-2xl border-2 border-blue-900/30 bg-slate-50 p-3 dark:border-blue-500/40 dark:bg-slate-950">
          <p className="mb-2 flex flex-wrap items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
            <TeacherOnlyTag /> 다른 출판사 교과서의 대응 소단원·쪽수(학생 화면에는 보이지 않음)
          </p>
          <PubPicker publishers={publishers} className="mb-3" />
          {pub === BASE_PUB ? (
            <p className="rounded-xl bg-white p-3 text-base font-semibold dark:bg-slate-900">비상(기준 교과서) — 허브 단원·소단원 순서와 용어가 그대로입니다. 다른 출판사를 고르면 쪽수가 보입니다.</p>
          ) : noBook.includes(pub) ? (
            <p className="rounded-xl bg-white p-3 text-base font-semibold dark:bg-slate-900">
              이 과목은 {pub} 교과서가 없습니다{pub === "지학사" ? "(지학사 고등 과학은 통합과학만 발행)" : ""}.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {subs.map((s) => {
                const m = s.pubs[pub];
                return (
                  <li key={s.n} className="rounded-xl bg-white p-2.5 dark:bg-slate-900">
                    <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                      {s.n} {s.name}
                    </p>
                    {m ? (
                      <p className="mt-0.5 text-base font-semibold leading-snug break-keep">
                        {m.t} <span className="whitespace-nowrap font-extrabold text-blue-900 dark:text-blue-300">{pageText(m.p)}</span> <FitChip fit={m.fit} />
                      </p>
                    ) : (
                      <p className="mt-0.5 text-sm text-slate-500">대응 정보 없음</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <Link href={href} className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-blue-900 underline underline-offset-4 hover:text-blue-700 dark:text-blue-300">
            용어·심화·다른 교과서에만 있는 내용 자세히 → 📚 교과서 대조
          </Link>
        </div>
      )}
    </div>
  );
}

/** 칠판모드 소단원 카드: 고른 출판사가 비상이 아니면 '📚 천재 146~151쪽' 한 줄 */
export function BoardTextbookLine({ pubs, noBook }: { pubs?: Record<string, TbMatch>; noBook: string[] }) {
  const [pub] = useTextbookPub();
  if (pub === BASE_PUB) return null;
  const m = pubs?.[pub];
  return (
    <p className="mt-2 text-sm font-bold text-blue-900 dark:text-blue-300" data-teacher>
      📚 {pub}{" "}
      {m ? (
        <>
          <span className="font-semibold text-slate-700 dark:text-slate-300">{m.t}</span> <span className="whitespace-nowrap">{pageText(m.p)}</span> <FitChip fit={m.fit} />
        </>
      ) : noBook.includes(pub) ? (
        <span className="font-semibold text-slate-500">이 과목 교과서 없음</span>
      ) : (
        <span className="font-semibold text-slate-500">대응 정보 없음</span>
      )}
    </p>
  );
}
