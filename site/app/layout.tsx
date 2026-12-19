import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import ThemeToggle from "@/components/ThemeToggle";
import FontSize from "@/components/FontSize";
import { ClassOnly, ClassStatus } from "@/components/ClassConnect";
import { BASE, GITHUB, KIT_URL, OPEN, SOURCES_URL } from "@/lib/content";

/* 위쪽 메뉴(늘 보이는 큰 버튼 한 줄). class/·records/ 는 옛 화면을 옮겨 담은 정적 파일이라 일반 <a>
 * 배포판(OPEN)은 뒷단이 필요한 교사 화면(class/·records/) 메뉴를, 브라우저에서 class-config.js 에 웹 앱 주소가 있을 때만 보여 줍니다(ClassOnly). */
const NAV_ALL: { href: string; label: string; next?: boolean; backend?: boolean; hubOnly?: boolean }[] = [
  { href: "/board/", label: "📺 칠판모드", next: true },
  { href: "/videos/", label: "▶️ 영상 모음", next: true },
  { href: "/resources/", label: "🔎 자료실", next: true },
  /* 수업용 기출(exam/, 우리 학교 학생 로그인 뒤 문항 그림) — 저작권법 25조 3항(수업 목적)이라 이 허브에만 있고 배포판(OPEN)에는 없다 */
  { href: `${BASE}/exam/`, label: "📝 기출 문항", hubOnly: true },
  { href: "/qr/", label: "📱 QR 모음", next: true },
  { href: `${BASE}/class/`, label: "📊 우리 반(교사)", backend: true },
  { href: `${BASE}/records/`, label: "🗂 학생 기록", backend: true },
  { href: "/maps/", label: "🗺 판 구조 지도", next: true },
];
const NAV = OPEN ? NAV_ALL.filter((n) => !n.hubOnly) : NAV_ALL;
const navCls =
  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 hover:border-teal-600 hover:text-teal-800 focus-visible:outline-4 focus-visible:outline-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-400";

export const metadata: Metadata = {
  title: { default: "과학 수업 허브", template: "%s · 과학 수업 허브" },
  description: "고등학교 과학 12과목 44단원의 인터랙티브 수업을 한곳에서 찾고, 지도안을 보고, 바로 여는 사이트",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

/* 화면이 그려지기 전에 다크 모드를 정해 깜빡임을 막습니다. */
const themeScript = `try{var f=localStorage.getItem('shn-fs');document.documentElement.style.fontSize=(f&&/^(87.5|93.75|100|112.5)%$/.test(f))?f:'93.75%'}catch(e){document.documentElement.style.fontSize='93.75%'}try{var t=localStorage.getItem('shn-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

/* 배포판(OPEN): 학생 연결 QR(사이트 주소?c=…)로 첫 화면을 연 기기는 이번에 교사 기기(sth-teacher)로 표시하지 않음(TeacherMark 보다 먼저 실행).
 * 이미 교사 기기인 경우는 그대로. 학생 기록 키는 건드리지 않음 */
const studentEntryScript = `try{if(/[?&]c=/.test(location.search)&&localStorage.getItem('sth-teacher')==null){var o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(this===localStorage&&k==='sth-teacher')return;return o.apply(this,arguments)}}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" suppressHydrationWarning className="h-full antialiased">
      <head>
        {/* 배포판(OPEN): 앱으로 쓰기(설치·인터넷 없이·새 버전 알림)와 ?c= 반 연결 — 저장소 뿌리 pwa.js(build_open.mjs 가 씀).
            원본 허브는 예전과 똑같은 한 줄(빌드 결과가 바뀌지 않게 자식 구조까지 그대로) */}
        {OPEN ? (
          <>
            <script dangerouslySetInnerHTML={{ __html: themeScript }} />
            <script dangerouslySetInnerHTML={{ __html: studentEntryScript }} />
            <script src={`${BASE}/pwa.js`} defer />
          </>
        ) : (
          <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        )}
      </head>
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-teal-700 focus:px-4 focus:py-3 focus:font-bold focus:text-white"
        >
          본문으로 건너뛰기
        </a>
        <header className="no-print z-30 sm:sticky sm:top-0 border-b border-slate-200 bg-slate-50/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
          <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:px-6">
            <Link
              href="/"
              className="flex min-h-12 items-center gap-2 whitespace-nowrap rounded-xl pr-2 text-base font-extrabold tracking-tight sm:text-lg focus-visible:outline-4 focus-visible:outline-teal-500"
            >
              <span aria-hidden className="text-2xl">🔭</span>
              <span>과학 수업 허브</span>
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <FontSize />
          <ThemeToggle />
            </div>
          </div>
          <nav aria-label="교사 도구" data-teacher className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-3 sm:flex-wrap sm:overflow-visible sm:px-6">
            {NAV.map((n) =>
              n.next ? (
                <Link key={n.href} href={n.href} className={navCls}>
                  {n.label}
                </Link>
              ) : OPEN && n.backend ? (
                <ClassOnly key={n.href} base={BASE}>
                  <a href={n.href} className={navCls}>
                    {n.label}
                  </a>
                </ClassOnly>
              ) : (
                <a key={n.href} href={n.href} className={navCls}>
                  {n.label}
                </a>
              ),
            )}
          </nav>
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="no-print border-t border-slate-200 py-8 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 sm:px-6">
            {OPEN ? (
              <p>
                44단원 수업 화면·칠판모드·자료실·QR 모음이 모두 이 사이트 안에 있습니다. 학생 기록은 학생 기기에 남습니다(우리 학교 연결 키트를 켜면 선생님 구글 시트에도).
              </p>
            ) : (
              <p>
                44단원 수업 화면·자료실·QR 모음·교사 화면이 모두 이 사이트 안에 있습니다. 학생 진도는 옛 단원 주소와 이어집니다.
              </p>
            )}
            {OPEN ? (
              <>
              <p>
                코드는 MIT, 학습 내용은 CC BY-NC-SA 4.0 · 선생님 누구나 고쳐 쓸 수 있는 배포판
                {" · "}
                <a className="underline underline-offset-2 hover:text-teal-700 dark:hover:text-teal-300" href={SOURCES_URL}>
                  자료 출처(SOURCES.md)
                </a>
                {GITHUB ? (
                  <>
                    {" · "}
                    <a className="underline underline-offset-2 hover:text-teal-700 dark:hover:text-teal-300" href={GITHUB}>
                      GitHub 저장소
                    </a>
                  </>
                ) : null}
              </p>
              <ClassStatus base={BASE} kitUrl={KIT_URL} />
              <p>
                <a className="underline underline-offset-2 hover:text-teal-700 dark:hover:text-teal-300" href={`${BASE}/connect/`}>
                  우리 반 연결하기(선택)
                </a>
                {" · "}
                <a className="underline underline-offset-2 hover:text-teal-700 dark:hover:text-teal-300" href={`${BASE}/changelog/`}>
                  바뀐 점
                </a>
                <span data-pwa-conn="" dangerouslySetInnerHTML={{ __html: "" }} />
              </p>
              </>
            ) : (
              <p>
                코드는 MIT, 학습 내용은 CC BY-NC-SA 4.0 ·{" "}
                <a className="underline underline-offset-2 hover:text-teal-700 dark:hover:text-teal-300" href={GITHUB}>
                  GitHub 저장소
                </a>{" "}
              </p>
            )}
          </div>
        </footer>
      </body>
    </html>
  );
}
