<#
.SYNOPSIS
  Keeps the expense tracker running: starts its parts, looks at them every 20 seconds, and starts again what is down.

.DESCRIPTION
  Once installed, Windows starts the watchman a minute after you sign in, without a window. It looks after:

    Database        port 3306. Windows starts MySQL by itself, the watchman only waits for it.
    Server          port 8080
    App             port 5174, the app on this PC: http://localhost:5174
    Public address  port 4174 and its Cloudflare tunnel, if .env.local has a fixed address (see README.md).
                    It shows the last finished build, so a restart never puts half-finished work online.

  With a public address, it also asks GitHub every five minutes for a new version of the Android app, and puts it on
  the tracker's page (see newest-app.mjs).

  A part counts as down when it is gone at two looks in a row, so that you can restart one by hand. It counts as
  stuck when it runs but does not answer three times, a minute apart. The public address is not to blame while the
  rest of the internet is away too. A part that needs a sixth start within ten minutes gets a rest of five minutes first.

  The folder "logs" has it all: watchman.log says what was down and when, and each part writes into a file of its own.

.PARAMETER Install
  Starts the watchman now, and from now on whenever you sign in to Windows.
.PARAMETER Uninstall
  Ends that. The tracker itself keeps running until the PC is turned off.
.PARAMETER Status
  Shows what is up and what is down.
.PARAMETER Pause
  Nothing is started until -Resume or the next sign-in, so that a part you stop yourself stays off.
.PARAMETER Resume
  Ends the pause.
.PARAMETER RestartServer
  For new Java code: stops the server, and the watchman starts it again within a minute.
.PARAMETER Stop
  Stops the watchman. The tracker keeps running.
.PARAMETER StopAll
  Stops the watchman and the tracker, until -Install or the next sign-in.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\watchman.ps1 -Install
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\watchman.ps1 -Status
#>
param(
  [switch]$Install,
  [switch]$Uninstall,
  [switch]$Status,
  [switch]$Pause,
  [switch]$Resume,
  [switch]$RestartServer,
  [switch]$Stop,
  [switch]$StopAll
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # the progress bar makes every web request slow

$LookEverySec = 20
$AskEverySec = 60
$MostMisses = 3
$MostStarts = 5
$RestMin = 5
$AskGitHubEveryMin = 5

$Root = Split-Path -Parent $PSScriptRoot
$Logs = Join-Path $Root 'logs'
$LogFile = Join-Path $Logs 'watchman.log'
$PauseFile = Join-Path $Logs 'watchman.pause'
$PidFile = Join-Path $Logs 'watchman.pid'
$TaskName = 'Expense tracker watchman'
New-Item -ItemType Directory -Force $Logs | Out-Null

# --- The parts. Command: how to start it. SlowestSec: how long that may take.

$Database = @{ Name = 'Database'; Port = 3306 }
$Server = @{
  Name = 'Server'; Port = 8080; Address = 'http://127.0.0.1:8080/api/auth/me'; Needs = $Database
  Folder = $Root; Command = 'mvn -q -f backend/pom.xml spring-boot:run'; Log = 'server.log'; SlowestSec = 180
}
$App = @{
  Name = 'App'; Port = 5174; Address = 'http://localhost:5174/'
  Folder = "$Root\frontend"; Command = "node `"$Root\node_modules\vite\bin\vite.js`" --strictPort"
  Log = 'app.log'; SlowestSec = 90
}
$Parts = @($Database, $Server, $App)

$settings = Join-Path $Root '.env.local'
$fixed = if (Test-Path $settings) { Select-String -Path $settings -Pattern '^PUBLIC_ADDRESS=(.+)$' | Select-Object -First 1 }
if ($fixed) {
  $Parts += @{
    Name = 'Public address'; Port = 4174; IsPublic = $true
    Address = "https://$($fixed.Matches[0].Groups[1].Value.Trim(' "'))/"
    Folder = $Root; Command = "node `"$Root\scripts\share.mjs`" --last-build"; Log = 'public-address.log'; SlowestSec = 120
  }
}
foreach ($part in $Parts) {
  $part.LooksDown = 1 # the first look finds nobody who is restarting it by hand, so there is no need for a second one
  $part.Misses = 0
  $part.Starts = @()
  $part.AskAgain = $part.RestsUntil = [datetime]::MinValue
}

# --- Small helpers

# A file that has grown too long starts anew. The old one stays as <name>.old
function Limit-Log($file, $most) {
  if ((Test-Path $file) -and (Get-Item $file).Length -gt $most) { Move-Item $file "$file.old" -Force }
}

function Write-Log($text) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $text"
  try { Limit-Log $LogFile 1MB; Add-Content $LogFile $line -Encoding utf8 } catch {} # someone has the file open
  Write-Host $line
}

# Says something about a part, but not twice in a row
function Write-News($part, $text) {
  if ($part.Said -ne $text) { Write-Log "$($part.Name): $text" }
  $part.Said = $text
}

function Test-Port($port) {
  [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $port
}

function Test-Address($address) {
  try { $null = Invoke-WebRequest $address -UseBasicParsing -TimeoutSec 15; $true }
  catch {
    # Cloudflare may turn a script away with an error below 500. With 530 it says that there is no tunnel
    $code = [int]$_.Exception.Response.StatusCode
    $address -like 'https:*' -and $code -ge 400 -and $code -lt 500
  }
}

# The program on the port of a part, if there is one
function Get-Owner($part) {
  $listening = Get-NetTCPConnection -LocalPort $part.Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($listening) { Get-CimInstance Win32_Process -Filter "ProcessId = $($listening.OwningProcess)" }
}

# Whether a program belongs to the tracker. All others are left alone, even on one of its ports
function Test-Ours($program) {
  $signs = [regex]::Escape("$Root\"), 'scripts\\share\.mjs', 'ExpenseTrackerApplication'
  ($program.CommandLine -replace '/', '\') -match ($signs -join '|')
}

# The watchman that is running, if any. Windows gives process numbers out again, so the start time has to fit too
function Get-Watchman {
  if (-not (Test-Path $PidFile)) { return }
  $id, $started = Get-Content $PidFile
  Get-Process -Id $id -ErrorAction SilentlyContinue | Where-Object { $_.StartTime.ToFileTimeUtc() -eq $started }
}

function Stop-Watchman {
  $running = Get-Watchman
  if ($running) { Stop-Process -Id $running.Id -Force; Write-Log 'The watchman was stopped.' }
  Remove-Item $PidFile -ErrorAction SilentlyContinue
}

# --- Starting and stopping a part

# Starts a program without a window. What it prints goes into a file of its own
function Start-Hidden($command, $folder, $log) {
  Start-Process cmd.exe "/c $command >> `"$log`" 2>&1" -WorkingDirectory $folder -WindowStyle Hidden -PassThru
}

# Stops what is left of a part
function Stop-Part($part) {
  $ids = @()
  $owner = Get-Owner $part
  if ($owner -and (Test-Ours $owner)) { $ids += $owner.ProcessId }
  if ($part.Process -and -not $part.Process.HasExited) { $ids += $part.Process.Id }
  foreach ($id in $ids) { cmd /c "taskkill /PID $id /T /F >nul 2>&1" }
  for ($i = 0; $i -lt 25 -and $ids -and (Test-Port $part.Port); $i++) { Start-Sleep -Milliseconds 200 }
}

function Start-Part($part) {
  Stop-Part $part
  $log = Join-Path $Logs $part.Log
  try { Limit-Log $log 5MB; Add-Content $log "--- $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -Encoding utf8 } catch {}
  $part.Process = Start-Hidden $part.Command $part.Folder $log
  $part.StartedAt = Get-Date
  $part.Misses = 0
  $part.AskAgain = (Get-Date).AddSeconds($AskEverySec)
}

# --- Looking after a part

function Test-Part($part) {
  if (-not (Test-Port $part.Port)) { return $false }
  if ($part.Address -and (Get-Date) -ge $part.AskAgain) {
    $isFine = (Test-Address $part.Address) -or
      ($part.IsPublic -and -not (Test-Address 'https://www.cloudflare.com/cdn-cgi/trace'))
    $part.Misses = if ($isFine) { 0 } else { $part.Misses + 1 }
    $part.AskAgain = (Get-Date).AddSeconds($AskEverySec)
  }
  $part.Misses -lt $MostMisses
}

function Watch-Part($part) {
  $part.IsUp = Test-Part $part
  if ($part.IsUp) {
    if ($part.Said) { Write-Log "$($part.Name): up." }
    $part.Said = $null
    $part.LooksDown = 0
    return
  }
  $part.LooksDown++
  $now = Get-Date
  $isRunning = $part.Process -and -not $part.Process.HasExited
  $isStarting = $isRunning -and $now -lt $part.StartedAt.AddSeconds($part.SlowestSec)
  if ($part.LooksDown -lt 2 -or $isStarting -or $now -lt $part.RestsUntil) { return }

  if (-not $part.Command) {
    Write-News $part 'down. Only Windows can start it: look for MySQL80 under Services.'
    return
  }
  if ($part.Needs -and -not $part.Needs.IsUp) {
    Write-News $part "down, and waits for the $($part.Needs.Name)."
    return
  }
  $owner = Get-Owner $part
  if ($owner -and -not (Test-Ours $owner)) {
    Write-News $part "can't run. Port $($part.Port) is taken by another program: $($owner.Name), process $($owner.ProcessId)."
    return
  }
  $part.Starts = @($part.Starts | Where-Object { $_ -gt $now.AddMinutes(-10) })
  if ($part.Starts.Count -ge $MostStarts) {
    $part.RestsUntil = $now.AddMinutes($RestMin)
    $part.Starts = @()
    Write-News $part "does not stay up. The next try is in $RestMin minutes. The reason should be in logs\$($part.Log)."
    return
  }
  $part.Starts += $now
  $part.Said = if ($owner) { 'does not answer any more. Starting it again.' } else { 'down. Starting it.' }
  Write-Log "$($part.Name): $($part.Said)"
  Start-Part $part
}

# --- The Android app

# Nobody waits for it: an answer from GitHub can take a while, and the parts need their looks
function Get-NewestApp {
  if ($script:download -and -not $script:download.HasExited) { return }
  $log = Join-Path $Logs 'android-app.log'
  try { Limit-Log $log 1MB } catch {}
  $script:download = Start-Hidden "node `"$Root\scripts\newest-app.mjs`"" $Root $log
}

# --- What to do

if ($Status) {
  $running = Get-Watchman
  $state = if ($running) { "has been running since $($running.StartTime.ToString('d MMM, HH:mm'))" } else { 'is not running' }
  if ($running -and (Test-Path $PauseFile)) { $state += ', but it is paused' }
  $isInstalled = [bool](Get-ScheduledTask $TaskName -ErrorAction SilentlyContinue)
  "The watchman $state. Windows $(if ($isInstalled) { 'starts it when you sign in' } else { 'does not start it by itself' })."
  foreach ($part in $Parts) {
    $state = if (-not (Test-Port $part.Port)) { 'DOWN' }
    elseif ($part.Address -and -not (Test-Address $part.Address)) { 'no answer' }
    else { 'up' }
    '  {0,-15} {1,-10} {2}' -f $part.Name, $state, $part.Address
  }
  $newest = Join-Path $Root 'frontend\public\app\latest.json'
  if (Test-Path $newest) {
    '  {0,-15} {1,-10} {2}' -f 'Android app', (Get-Content $newest -Raw | ConvertFrom-Json).versionName, 'is on the page'
  }
  if (Test-Path $LogFile) { 'The last lines of logs\watchman.log:'; Get-Content $LogFile -Tail 8 | ForEach-Object { "  $_" } }
  return
}

if ($Pause) {
  Set-Content $PauseFile (Get-Date)
  Write-Log 'Paused: nothing is started until -Resume or the next sign-in.'
  return
}

if ($Resume) {
  Remove-Item $PauseFile -ErrorAction SilentlyContinue
  Write-Log 'The pause is over.'
  return
}

if ($RestartServer) {
  Stop-Part $Server
  Write-Log 'Server: stopped by hand, to start again with new code.'
  if (-not (Get-Watchman)) { 'The watchman is not running, so nobody starts it again. That takes -Install.' }
  return
}

if ($Stop -or $StopAll -or $Uninstall) {
  if ($Uninstall -and (Get-ScheduledTask $TaskName -ErrorAction SilentlyContinue)) {
    Unregister-ScheduledTask $TaskName -Confirm:$false
    Write-Log 'Windows does not start the watchman any more.'
  }
  Stop-Watchman
  if ($StopAll) { $Parts | Where-Object { $_.Command } | ForEach-Object { Stop-Part $_ }; Write-Log 'The tracker was stopped.' }
  return
}

if ($Install) {
  Stop-Watchman # an older one would go on with the old script
  $me = "$env:USERDOMAIN\$env:USERNAME"
  $atSignIn = New-ScheduledTaskTrigger -AtLogOn -User $me
  $atSignIn.Delay = 'PT1M' # everything starts at once then, and the tracker is not the most urgent
  $task = @{
    TaskName = $TaskName
    Description = "Starts the expense tracker and keeps it running. $PSCommandPath"
    Trigger = $atSignIn
    Action = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory $Root `
      -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    # As the user, without administrator rights
    Principal = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
    # Priority 5 is that of any other program. Windows gives a task less, and the parts would take that over
    Settings = New-ScheduledTaskSettingsSet -Priority 5 -ExecutionTimeLimit ([timespan]::Zero) -MultipleInstances IgnoreNew `
      -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
      -StartWhenAvailable
  }
  Register-ScheduledTask @task -Force | Out-Null
  Start-ScheduledTask $TaskName
  Write-Log 'Installed: Windows starts the watchman now, and at every sign-in.'
  return
}

# --- The watch itself

$onlyOne = New-Object Threading.Mutex $false, 'Local\ExpenseTrackerWatchman'
if (-not $onlyOne.WaitOne(0)) { 'The watchman is already running.'; return }
try {
  Set-Content $PidFile $PID, (Get-Process -Id $PID).StartTime.ToFileTimeUtc()
  Remove-Item $PauseFile -ErrorAction SilentlyContinue # a pause ends with the next sign-in at the latest
  Write-Log "The watchman is on duty for: $($Parts.Name -join ', ')."
  $askGitHub = Get-Date
  while ($true) {
    if (Test-Path $PauseFile) { foreach ($part in $Parts) { $part.LooksDown = 0 } }
    else {
      foreach ($part in $Parts) {
        try { Watch-Part $part } catch { Write-News $part "the watchman has a problem with it ($($_.Exception.Message))" }
      }
    }
    if ($fixed -and (Get-Date) -ge $askGitHub) {
      $askGitHub = (Get-Date).AddMinutes($AskGitHubEveryMin)
      try { Get-NewestApp } catch { Write-Log "The watchman can't look for a new Android app ($($_.Exception.Message))." }
    }
    Start-Sleep -Seconds $LookEverySec
  }
} finally {
  Remove-Item $PidFile -ErrorAction SilentlyContinue
  $onlyOne.ReleaseMutex()
}
