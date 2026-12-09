# 새 PC에서 과학 수업 허브 이어서 작업하기

## 1. 받기 (한 번)
1. git 설치(Git for Windows, Git Credential Manager 포함). 사이트를 빌드하려면 Node.js 20 이상, 점검 도구용 python 3.
2. 이 파일과 같은 폴더의 `setup_new_pc.ps1` 을 내려받아 실행합니다.
   - 주소: https://github.com/wmfsljy-coder/science-teacher-hub-qtrqwc/blob/main/_tools/setup_new_pc.ps1 → Raw → 저장
   - `powershell -ExecutionPolicy Bypass -File setup_new_pc.ps1 -Site -Extras`
3. 결과 폴더 구조(점검 도구가 이 구조를 전제로 합니다)
```
바탕화면\claude\과학허브\
  science-teacher-hub\            ← 허브(사이트 site/, 점검 도구 _tools/, 공용 assets/, data/videos.json)
    integrated-science-1\ … science-history-culture\   ← 이야기 과목 저장소 12개(각자 git, 허브에는 안 올라감)
    physics\ … genetics\        ← 칠판모드 전용 과목 저장소 9개(물리학·역학과 에너지·전자기와 양자·화학·물질과 에너지·화학 반응의 세계·생명과학·세포와 물질대사·생물의 유전)
  textbook-compare\               ← 교사용 교과서 대조 사이트(-Extras 일 때)
```
이미 있는 폴더(예전 버전)는 건드리지 않고 건너뜁니다. 최신으로 당기고 싶을 때만 `-Update` 를 붙입니다(그때도 커밋 안 한 변경이 있는 저장소는 건너뜀). 예전 버전을 남겨 둔 채 새로 받고 싶으면 `-Root` 로 다른 폴더를 지정하세요.

## 2. 작업 규칙
- 작업 전 항상 `git pull`(다른 PC 에서 올린 것이 먼저 있을 수 있음). push 가 거절되면 `git pull --rebase` 뒤 다시.
- 커밋 이름: PC 에 전역 git 이름이 없으면 `git -c user.name=ungcheon-teacher -c user.email=ungcheon-teacher@users.noreply.github.com commit -m "…"`.
- 작업일지는 `site/문서/작업일지.md` 맨 아래에 날짜별로.
- 학교망(TLS 가로채기)에서 node/npm 이 인증서 오류를 내면 `$env:NODE_OPTIONS='--use-system-ca'`.

## 3. 점검 도구 (허브 폴더에서)
- 칠판·학습지 짝: `node _tools/boardcheck.js` → 「문제 없음」
- SVG id 겹침: `python -X utf8 _tools/check_ids.py <과목>/<단원>`
- 탭 흐름: 허브 폴더를 `python -m http.server 8800` 으로 띄우고 `/_tools/` 에서 tabcheck.js (사용법은 파일 머리말)
- 칠판 만들기 지침: `_tools/BOARD_GUIDE.md`, 사진·영상 기준: `_tools/VISUAL_GUIDE.md` + `python -X utf8 _tools/mediacheck.py`
- 사이트: `site/` 에서 `npm run lint`, `npm run typecheck`, `npm run build`
- 배포: 허브 main 에 push 하면 GitHub Actions 「허브 사이트 빌드와 배포」(약 5~9분). 과목 저장소는 push 하면 각자 GitHub Pages 로 바로 반영.

## 4. 함께 쓰는 곳
- 교사용 교과서 대조 사이트(학생 화면과 분리): https://wmfsljy-coder.github.io/textbook-compare-r4m8tz/ (저장소 textbook-compare-r4m8tz, 자료 data/textbooks.json)
- 출판사별 교과서 PDF 와 대조 작업 원자료(엑셀 대조표, 차례 추출 결과, 다시 만드는 스크립트): Google 드라이브(wmfsljy 계정) 「교과서 PDF (출판사별·개인 수업 준비용)」 폴더. 교과서 PDF 는 개인 수업 준비용이라 공개 저장소에 올리지 않습니다.
- 학교 PC 에 커밋 안 한 채 남아 있던 옛 작업(2026-12-04 백업): 과목 저장소 integrated-science-2 · earth-system-1 · earth-system-2 의 `backup/school-pc-2026-12-04` 브랜치. main 에는 합치지 않았습니다(필요한 파일만 골라 쓰기).

## 5. 칠판모드 전용 과목(물리·화학·생명 계열)
- 이야기 단원 화면 없이 단원 폴더마다 칠판 강의(board)·학습지(sheet)·형성평가(form)만 있습니다. 단원 화면(index.html)과 LESSON.md, 과목 첫 화면은 뼈대 생성기가 과목 구조(spec)에서 만듭니다. 허브 site/lib/courses.json 에 `"boardOnly": true` 로 들어 있고, 허브에서는 📺 칠판모드에만 나옵니다(첫 화면·과목 화면·QR·진도·배포 전 점검에는 안 들어감).
- 점검: boardcheck 는 새 폴더도 저절로 훑습니다. check_ids.py 는 episodes.js 가 없는 칠판모드 전용 단원에서도 돕니다(index.html id 겹침만 확인).

## 6. 2026-12-04 기준 상태
- 허브 145소단원 모두 칠판 강의(board)·개념정리 학습지(sheet)·형성평가(form) 있음.
- 교과서 대조(천재·미래엔·지학사·동아 26권)는 교사용 사이트로만. 학생 단원 화면·허브에는 넣지 않음.
