# 이 PC(한국 IP)에서 수집 → 바뀐 데이터만 커밋 → GitHub에 푸시 (푸시되면 GitHub Pages 자동 배포)
# 작업 스케줄러가 주기적으로 실행한다. 등록: scripts\install-task.ps1
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)  # node 출력(UTF-8) 한글 깨짐 방지
$repo = Split-Path -Parent $PSScriptRoot
$log  = Join-Path $repo 'collect.log'
$node = 'C:\Program Files\nodejs\node.exe'
$git  = 'C:\Program Files\Git\cmd\git.exe'

# 동시에 두 번 돌지 않게
$lock = Join-Path $repo '.collect.lock'
try { $fs = [System.IO.File]::Open($lock, 'OpenOrCreate', 'ReadWrite', 'None') } catch { exit 0 }

function Write-Log($msg) { Add-Content -Path $log -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg) -Encoding utf8 }

try {
  Set-Location $repo
  # 로그가 너무 커지지 않게 (1MB 넘으면 비움)
  if ((Test-Path $log) -and (Get-Item $log).Length -gt 1MB) { Clear-Content $log }

  & $git pull -q --rebase origin main 2>&1 | ForEach-Object { Write-Log "git: $_" }
  $out = & $node scripts/collect.mjs 2>&1
  $out | ForEach-Object { Write-Log $_ }

  & $git add site/data site/img
  & $git diff --cached --quiet
  if ($LASTEXITCODE -ne 0) {
    $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm'
    & $git -c user.name=lotto-bot -c user.email=lotto-bot@users.noreply.github.com commit -q -m "데이터 갱신 $stamp" 2>&1 | ForEach-Object { Write-Log "git: $_" }
    & $git push -q origin main 2>&1 | ForEach-Object { Write-Log "git: $_" }
    Write-Log '푸시 완료'
  } else {
    Write-Log '변경 없음'
  }
} finally {
  $fs.Close()
}
