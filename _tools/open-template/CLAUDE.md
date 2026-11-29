# CLAUDE.md — AI 로 이 저장소를 고칠 때 지킬 것

이 저장소는 고등학교 과학 수업 자료 **배포판 템플릿**입니다. 선생님이 'Use this template' 으로 복사해 각자 고쳐 씁니다.
반 연결·로그인·공유는 기본으로 **꺼져 있고**(뿌리 `class-config.js` 가 비어 있음), 학생 기록은 학생 기기(localStorage)에만 남습니다. 켜는 법은 `KIT.md`(우리 학교 연결 키트).
답과 설명은 한국어로, 쉬운 말로.

## 구조

```
<과목 폴더>/                 예: integrated-science-1/ … climate-change-ecology/ (목록: site/lib/courses.json)
  index.html                과목 첫 화면(단원 카드)
  assets/                   이 과목의 공용 엔진(theme.js·story.js·share.js·account.js·quiz.js·lab.js·kit.js·board.js·formative.js …)
  <단원>/                   예: 1-1/ (과학사·융합·기후 과목은 1/ 2/ 3/)
    index.html              학생 수업 화면(탭: 들어가기·이야기·수준별 문제·응용 실험실·실제 자료·정리하기·우리 반·칠판모드)
    episodes.js             이야기 장면·미션 (맨 위 sthUnit("열쇠") = 진도 저장 열쇠)
    precheck-items.js · quiz-items.js · lab-cases.js · real-cases.js · obs-cases.js · worked.js · try-items.js …  내용 자료
    board-0N.html · sheet-0N.html · form-0N.html   소단원 N 의 칠판 강의 · 개념정리 학습지 · 형성평가
    game-*.html/.js         퍼즐·게임(있는 단원만)
    data/ · img/            실제 자료 사본 · 그림(webp)
    LESSON.md               지도안(허브 화면 '지도안'에 그대로 보임)
integrated-science/ science-inquiry/ earth-system/ planet-space/   묶음 첫 화면
assets/                     여러 과목이 함께 부르는 파일(아이콘, video-links.js·course-videos.js, review-*.js 복습 은행, unit-items-all.js …)
data/videos.json            유튜브 영상 ↔ 소단원 연결(targets: repo·pages·unit·n — pages 는 과목 폴더 이름)
data/sections.js            소단원 목록(QR 모음용, 열쇠 "과목 폴더/단원")
resources/index.html        자료실 원본 표(화면은 허브가 만듦)
maps/plates.kml             판 경계 지도
site/                       허브 화면(Next.js) 소스 — Actions 가 빌드. site/README.md
.github/workflows/pages.yml 빌드·배포(고칠 일 거의 없음)
.github/workflows/update-from-original.yml  복사본에 원본 업데이트 승인 요청(PR) — 복사본에서만 돎(아래 '업데이트')
_tools/original-update.mjs  위 작업 흐름의 실제 일(바뀐 파일 고르기·선생님 파일 지키기·요청 본문)
.original-sync.json         복사본에 마지막으로 넣은 원본 배포판 커밋(위 작업 흐름이 씀, 고치지 않음)
.github/workflows/sync-upstream.yml  원본 수업 저장소 → 배포판 승인 요청 — 원본 배포판 저장소에서만 돎
upstream.json               배포판에 마지막으로 반영한 원본 수업 저장소 커밋(sync-upstream.yml 이 씀)
```

## 업데이트(update-from-original.yml — 복사본)

- 원본에 새 내용이 생기면 내 저장소에 '원본 업데이트 승인 요청'이 저절로 와요(메일 알림). 초록 단추 두 번(Merge pull request → Confirm merge)이면 끝, 몇 분 뒤 pages.yml 이 사이트에 반영(학생 기록은 그대로).
- 매일 07:00(한국 시각) 원본 배포판 main 을 받아 `.original-sync.json` 의 원본 커밋(없으면 내 첫 커밋과 파일이 같은 원본 커밋) 뒤로 바뀐 파일만 3갈래 비교로 넣습니다. 선생님도 같은 곳을 고친 파일은 내 것을 그대로 두고 요청 본문에 목록으로 알립니다.
- `class-config.js`·`.original-sync.json`·`.github/workflows/*` 는 바꾸지 않습니다. 작업의 `if: github.repository != '…'` 줄은 원본 배포판 저장소에서 건너뛰게 하는 것이니 고치지 마세요.
- 처음 한 번: Settings → Actions → General → Workflow permissions → 'Allow GitHub Actions to create and approve pull requests' 켜기(기본은 꺼짐). 그만 받으려면 Actions → 원본 업데이트 받기 → Disable workflow.
- AI 로 고칠 때: 바뀐 내용을 시험하려면 `node _tools/original-update.mjs --original-ref <원본 커밋> --dry-run`(아무것도 쓰지 않고 셈만).

## 원본 쪽 업데이트(sync-upstream.yml — 원본 배포판 저장소 전용)

- 원저작자 저장소에서 매일 21:00(한국 시각) 원본 수업 저장소들을 받아 배포판을 다시 만들고, main 과 다르면 `update/날짜` 가지로 승인 요청(PR)을 엽니다(승인 전에는 사이트 그대로).
- 작업의 `if: github.repository == '…'` 줄 때문에 **템플릿으로 복사한 저장소에서는 돌지 않습니다**(회색 '건너뜀'). 복사본에서 이 줄을 내 저장소 이름으로 바꾸지 마세요 — 내가 고친 내용을 원본으로 덮는 요청이 생깁니다. 필요 없으면 파일을 지워도 됩니다(복사본의 업데이트는 위 update-from-original.yml 이 맡음).
- `upstream.json` 과 `CHANGELOG.md` 의 '… 원본 업데이트' 항목은 작업 흐름이 씁니다. 손으로 고치지 않습니다.

## 주소 규칙

- 단원·과목 쪽은 **모두 상대 주소**입니다(`../assets/theme.js`, `../../assets/hub-icon.svg`). 사이트 주소는 저장소 이름마다 다르므로 `/저장소이름/…` 같은 절대 경로나 `https://…github.io/…` 를 넣지 마세요.
- JS 안에서 사이트 뿌리가 필요하면 `window.STH_ROOT`(share-config.js·공용 JS 가 그 파일 위치로 계산)를 씁니다. 예: `STH_ROOT + "qr/?s=통합과학"`.
- 허브 화면(site/) 안 링크는 `next/link` 또는 `BASE`(basePath) 를 붙입니다. basePath 는 빌드 때 정해집니다.

## 공용 엔진

- `<과목>/assets/` 의 엔진 파일(theme.js·story.js·share.js·account.js·quiz.js·lab.js·kit.js·board.js·board.css·formative.js 등)은 12과목이 **같은 파일**을 하나씩 갖고 있습니다. 하나를 고치면 12과목 모두에 같은 내용을 복사하세요(과목마다 달라지면 다음에 고칠 때 헷갈림).
- 단원 모양을 바꾸고 싶으면 엔진을 고치기보다 그 단원 `index.html` 의 `<style>` 에 더하세요.
- 반 연결 설정은 뿌리 **`class-config.js` 하나**입니다(`STH_SHARE_URL`·`STH_CLASSES`·`STH_LOGIN`). 비워 두면 공유 없이 동작합니다.
  단원·교사 화면 index.html 은 `class-config.js` 를 `assets/share-config.js` 바로 앞에서 부릅니다(새 단원을 만들 때도 같은 차례). `share-config.js` 는 그 값을 정리만 하므로 고치지 않습니다.
  뒷단 코드는 `class-kit/backend/`(붙여 넣기용 한 파일 `과학허브_반연결.gs`), 교사 화면은 `class/`·`records/` 입니다.
  파일을 고치지 않는 선생님은 `connect/`(우리 반 연결하기)에서 기기별로 연결합니다(localStorage `sth-class-conn`, `class-config.js` 주소가 있으면 그것이 먼저).
- 앱(PWA): 모든 화면이 뿌리 `pwa.js` 를 `<script defer>` 로 부릅니다(새 단원·새 HTML 에도 같은 줄을 넣으세요). `sw.js`·`version.json`·`offline-manifest.json` 은 빌드가 만들고,
  저장소에 올릴 때마다 Actions 가 버전을 새로 찍어 모든 기기가 새 버전을 받습니다. 바뀐 점은 `CHANGELOG.md` 맨 위에 쉬운 말로 한 줄씩.
  서비스 워커는 localStorage(학생 기록)를 건드리지 않고, 바깥 주소(구글 웹 앱·유튜브·지도)는 저장하지 않습니다.

## 바꾸면 안 되는 것(학생 기록이 사라지거나 화면이 깨짐)

- 진도 열쇠: `episodes.js` 의 `sthUnit("…")` 값 → localStorage `sth-<열쇠>`. 그 밖의 저장 키 `sth-…`(예: `sth-game-…`, `sth-pv-…`, `sth-teacher`, `shn-theme`, `shn-fs`).
- 문항·사례 id: `quiz-items.js`·`precheck-items.js`·`lab-cases.js`·`real-cases.js` 의 `id:` 값, 미션 이름(`sthMission("…")`, `done("…")`), 장면 순서와 `ep.clear` 번호, `sthState`/`sthGate`/`sthWork` 키.
- HTML 의 `id="…"`: episodes.js 가 찾는 id(슬라이더·캔버스·버튼). id 를 바꾸거나 같은 id 를 두 번 쓰지 마세요(SVG 그라데이션·marker id 도 파일 안에서 하나뿐이게).
- 탭 `data-tab` 번호, `board-0N`·`sheet-0N`·`form-0N` 의 N(소단원 번호와 같아야 함), 학습지 빈칸 번호(칠판 대본과 같음).
- 단원 폴더 이름(1-1 등)과 과목 폴더 이름: 바꾸면 허브 목록·QR·영상 연결·학생 기록이 끊깁니다. 바꿔야 하면 `site/lib/courses.json`·`data/videos.json`·`data/sections.js` 도 함께.
- 움직임은 `setTimeout` 으로(`requestAnimationFrame` 금지 — 숨은 탭에서 멈춤).

## 고친 뒤 확인

1. JS 문법: `node --check <파일>.js`
2. id 검사: `node _tools/check_ids.mjs <과목>/<단원>` → '문제 없음'
3. 브라우저로 열어 보기: 단원 `index.html` 을 열고 개발자 도구 콘솔에 빨간 오류가 없는지, 탭을 하나씩 눌러 보기.
4. 허브까지 보려면 `site/README.md` 대로 빌드 → `npm run serve`.
5. 저장소에 올리면 Actions 가 빌드합니다. 실패하면 Actions 탭의 빨간 줄 로그를 AI 에게 보여 주세요.

## 하지 말 것

- 학생 이름·학번 같은 개인정보를 코드나 자료에 넣지 않기. 외부로 학생 기록을 보내는 코드를 몰래 더하지 않기.
- API 키·비밀번호를 저장소에 넣지 않기(공개 저장소입니다).
- 이야기 글·문항의 과학 내용을 바꿀 때는 교육과정 성취기준(LESSON.md 위쪽)과 맞는지 확인.
