# 윈도우 작업 스케줄러에 "복권 데이터 수집" 작업을 등록한다 (다시 실행하면 덮어씀).
#   평소: 20분마다
#   토요일 20:40~22:10 (로또 추첨 직후): 5분마다
#   목요일 19:10~20:40 (연금복권 추첨 직후): 5분마다
# 창이 뜨지 않도록 conhost --headless 로 실행한다. PC를 켜고 로그인한 동안 동작한다.
$name   = '복권 데이터 수집'
$script = Join-Path $PSScriptRoot 'run-windows.ps1'
$action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" `
  -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$script`""

$every20 = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 20)
$sat = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Saturday -At '20:40'
$sat.Repetition = (New-ScheduledTaskTrigger -Once -At '20:40' -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Minutes 90)).Repetition
$thu = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Thursday -At '19:10'
$thu.Repetition = (New-ScheduledTaskTrigger -Once -At '19:10' -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Minutes 90)).Repetition

$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 15) -MultipleInstances IgnoreNew

Register-ScheduledTask -TaskName $name -Action $action -Trigger @($every20, $sat, $thu) -Settings $settings `
  -Description '동행복권 당첨 정보를 수집해 lotto-dashboard 저장소에 올림' -Force | Out-Null
Write-Output "등록 완료: $name"
