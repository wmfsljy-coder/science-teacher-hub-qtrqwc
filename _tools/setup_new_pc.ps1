# 과학 수업 허브 · 새 PC 준비 스크립트
# 허브 저장소와 과목 저장소 21개(이야기 과목 12 + 칠판모드 전용 9)를 한 폴더 구조로 받아 둡니다.
# 이미 있는 폴더(예전 버전)는 그대로 둡니다 — 건드리지 않고 건너뜀. 최신으로 당기려면 -Update.
#   powershell -ExecutionPolicy Bypass -File setup_new_pc.ps1                (기본 위치: 바탕화면\claude\과학허브)
#   powershell -ExecutionPolicy Bypass -File setup_new_pc.ps1 -Root D:\work  (다른 위치)
#   ... -Site     : 허브 사이트(site/) 빌드 도구까지 설치(npm ci)
#   ... -Extras   : 교사용 교과서 대조 사이트 저장소도 받기
#   ... -Update   : 이미 받아 둔 깨끗한 저장소를 최신으로 당기기(커밋 안 한 변경이 있으면 그래도 건너뜀)
# 필요한 것: git, (사이트 빌드할 때) Node.js 20 이상, python 3(점검 도구).
# GitHub 로그인: 처음 push 할 때 Git Credential Manager 창이 뜨면 wmfsljy-coder 계정으로 로그인합니다.
param(
  [string]$Root = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'claude\과학허브'),
  [switch]$Site,
  [switch]$Extras,
  [switch]$Update
)
$ErrorActionPreference = 'Stop'
$GH = 'https://github.com/wmfsljy-coder'
$HUBREPO = 'science-teacher-hub-qtrqwc'
# 허브 안 폴더 이름 = 저장소 이름(뒤 꼬리 뺀 것). 점검 도구(_tools)와 사이트 빌드가 이 이름을 씁니다.
$SUBJ = [ordered]@{
  'integrated-science-1'        = 'integrated-science-1-m5s9xt'
  'integrated-science-2'        = 'integrated-science-2-yt735f'
  'science-inquiry-1'           = 'science-inquiry-1-ha7iz5'
  'science-inquiry-2'           = 'science-inquiry-2-wc25wp'
  'earth-science-2'             = 'earth-science-2-vm2vds'
  'earth-system-1'              = 'earth-system-1-n87d3q'
  'earth-system-2'              = 'earth-system-2-yd8mc7'
  'planet-space-1'              = 'planet-space-1-89nvyr'
  'planet-space-2'              = 'planet-space-2-v7c45w'
  'climate-change-ecology'      = 'climate-change-ecology-ux3gtk'
  'convergence-science-inquiry' = 'convergence-science-inquiry-t8ryq8'
  'science-history-culture'     = 'science-history-culture-unsp9m'
  # 칠판모드 전용 과목(이야기 단원 화면 없음, 2026-12-04~): 물리·화학·생명 계열
  'physics'                       = 'physics-nmx36j'
  'mechanics-energy'              = 'mechanics-energy-vhaq76'
  'electromagnetism-quantum'      = 'electromagnetism-quantum-gxpvcp'
  'chemistry'                     = 'chemistry-h63hzw'
  'matter-energy'                 = 'matter-energy-5yefva'
  'chemical-reactions'            = 'chemical-reactions-waukts'
  'life-science'                  = 'life-science-z5chas'
  'cell-metabolism'               = 'cell-metabolism-jzjcia'
  'genetics'                      = 'genetics-atn995'
}

function Get-Repo([string]$url, [string]$dir) {
  if (Test-Path $dir) {
    if (-not $Update -or -not (Test-Path (Join-Path $dir '.git'))) { Write-Host "  · 이미 있어 그대로 둠: $dir"; return }
    $dirty = git -C $dir status --porcelain
    if ($dirty) { Write-Host "  ! $dir : 커밋 안 한 변경이 있어 당기지 않았습니다(먼저 정리하세요)." -ForegroundColor Yellow; return }
    git -C $dir pull --ff-only -q
    Write-Host "  = 최신으로 당김: $dir"
  } else {
    git clone -q $url $dir
    if ($LASTEXITCODE -ne 0) { Write-Host "  ! 받지 못함(저장소가 아직 없거나 비어 있음): $url" -ForegroundColor Yellow; return }
    Write-Host "  + 받음: $dir"
  }
}

New-Item -ItemType Directory -Force $Root | Out-Null
$HUB = Join-Path $Root 'science-teacher-hub'
$fresh = -not (Test-Path $HUB)
Write-Host "허브 → $HUB"
Get-Repo "$GH/$HUBREPO.git" $HUB

Write-Host "과목 저장소 $($SUBJ.Count)개 → 허브 폴더 안"
foreach ($k in $SUBJ.Keys) { Get-Repo "$GH/$($SUBJ[$k]).git" (Join-Path $HUB $k) }

# 과목 폴더는 허브 저장소에 올라가지 않게(허브 .gitignore 가 아니라 이 PC 의 .git/info/exclude 에)
if ($fresh -or $Update) {
$ex = Join-Path $HUB '.git\info\exclude'
$have = if (Test-Path $ex) { Get-Content $ex } else { @() }
$add = @($SUBJ.Keys | ForEach-Object { "/$_/" } | Where-Object { $have -notcontains $_ })
if ($add.Count) { Add-Content -Path $ex -Value $add; Write-Host "  허브 .git/info/exclude 에 과목 폴더 $($add.Count)개 추가" }
}

if ($Extras) {
  Write-Host "교사용 교과서 대조 사이트 → $Root\textbook-compare"
  Get-Repo "$GH/textbook-compare-r4m8tz.git" (Join-Path $Root 'textbook-compare')
}

if ($Site) {
  Write-Host "허브 사이트 빌드 도구 설치(site/npm ci)"
  # 학교망처럼 TLS 를 가로채는 곳에서는 Windows 인증서 저장소를 쓰게 한다(strict-ssl 은 끄지 않음)
  $env:NODE_OPTIONS = '--use-system-ca'
  Push-Location (Join-Path $HUB 'site'); npm ci; Pop-Location
}

Write-Host ""
Write-Host "끝. 다음은 _tools\새PC_시작하기.md 를 보세요(커밋 이름, 점검 도구, 배포 확인)." -ForegroundColor Green
