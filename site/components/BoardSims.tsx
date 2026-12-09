"use client";

/*
 * 칠판모드 소단원 카드의 '🧪 시뮬레이션' 단추(▶️ 영상 모음 옆).
 * 그 소단원에 연결된 시뮬레이션(허브 data/sims.json: 단원 본문 PhET·다른 시뮬레이션 + CSAi)을 이 화면 위에 크게 띄워
 * 교사가 바로 조작합니다. 여러 개면 오른쪽 목록에서 바꿉니다. 학교 망에서 안 뜨면 '새 창에서 열기'.
 */
import { useEffect, useRef, useState } from "react";
import type { BoardSim } from "@/lib/content";

const btn =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-teal-600 bg-white px-3 text-sm font-bold text-teal-800 transition hover:bg-teal-50 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-teal-500 dark:border-teal-400 dark:bg-slate-900 dark:text-teal-200 dark:hover:bg-teal-950/40";

export default function BoardSims({ sims, name }: { sims: BoardSim[]; name: string }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  /* 책 모양 CSAi(화학·생명·전기)는 띄울 자리가 950px 이상일 때 왼쪽 목차·위 머리글을 잘라 실험 화면만 크게 */
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const ro = new ResizeObserver(() => setWide(el.clientWidth >= 950));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!sims.length) return null;
  const cur = sims[Math.min(i, sims.length - 1)];
  const many = sims.length > 1;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setI(0);
          setOpen(true);
        }}
        className={btn}
        title={sims.map((s) => `${s.title} (${s.site})`).join("\n")}
      >
        🧪 시뮬레이션{many ? ` ${sims.length}` : ""}
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-label={`${name} 시뮬레이션`} className="fixed inset-0 z-50 flex flex-col gap-3 bg-slate-950 p-3 sm:flex-row sm:p-4">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pr-16 text-white">
              <p className="text-lg font-extrabold">{cur.title}</p>
              <span className="text-sm font-bold text-slate-400">
                {cur.site} · {name}
              </span>
              <a href={cur.open} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-teal-300 underline underline-offset-4">
                새 창에서 열기 ↗
              </a>
            </div>
            <div ref={box} className="relative min-h-0 w-full flex-1 overflow-hidden rounded-2xl bg-white">
              <iframe
                key={cur.url}
                src={cur.url}
                title={cur.title}
                allow="fullscreen; autoplay"
                allowFullScreen
                className="absolute border-0"
                style={
                  cur.crop && wide
                    ? { left: -cur.crop.l, top: -cur.crop.t, width: `calc(100% + ${cur.crop.l}px)`, height: `calc(100% + ${cur.crop.t}px)` }
                    : { left: 0, top: 0, width: "100%", height: "100%" }
                }
              />
            </div>
          </div>
          {many && (
            <div className="flex max-h-[28vh] shrink-0 flex-col gap-2 overflow-auto sm:max-h-none sm:w-72 sm:pt-14">
              {sims.map((s, k) => (
                <button
                  key={s.url}
                  type="button"
                  onClick={() => setI(k)}
                  aria-pressed={k === i}
                  className={`rounded-xl border-2 px-3 py-2 text-left text-sm font-bold leading-snug transition focus-visible:outline-4 focus-visible:outline-teal-400 ${
                    k === i ? "border-teal-400 bg-teal-900 text-white" : "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                  }`}
                >
                  {s.title}
                  <span className="mt-0.5 block text-xs text-slate-400">{s.site}</span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => setOpen(false)}
            aria-label="닫기"
            className="absolute right-4 top-3 grid h-12 w-12 place-items-center rounded-full bg-slate-800 text-2xl text-white hover:bg-slate-700 focus-visible:outline-4 focus-visible:outline-teal-400"
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
}
