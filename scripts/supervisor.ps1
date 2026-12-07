$ErrorActionPreference = "Stop"
$OpsRoot = Split-Path -Parent $PSScriptRoot
$AgentConfig = Join-Path $OpsRoot ".secrets\agent.env"

function Get-EnvValue([string]$Path, [string]$Name) {
  if (-not (Test-Path -LiteralPath $Path)) { return $null }
  $line = Select-String -LiteralPath $Path -Pattern ("^\s*{0}\s*=" -f [regex]::Escape($Name)) -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $line) { return $null }
  $value = ($line.Line -replace ("^\s*{0}\s*=\s*" -f [regex]::Escape($Name)), "").Trim()
  return $value.Trim('"').Trim("'")
}

$BackendEnvPath = Get-EnvValue -Path $AgentConfig -Name "OPS_LOCAL_BACKEND_ENV_PATH"
if (-not $BackendEnvPath) { throw "OPS_LOCAL_BACKEND_ENV_PATH no esta definido en .secrets\agent.env." }
$BackendRoot = Split-Path -Parent $BackendEnvPath
$BackendLauncher = Join-Path $BackendRoot "start_backend.bat"
$BackendPort = Get-EnvValue -Path $BackendEnvPath -Name "BACKEND_PORT"
if (-not $BackendPort) { $BackendPort = "8000" }

# Baileys (WhatsApp, optional): only watched when the backend is actually
# configured to use it - WHATSAPP_ENGINE=playwright (the default) means no
# such service is expected to be running at all, and "recovering" it then
# would just be noise/wrong. See WebApp_HolaSalta/CLAUDE.md's "Motor de
# WhatsApp" section. This mirrors the backend health-check loop below, but
# recovery here is "the PM2 daemon and/or the app under it isn't there at
# all" (start-pm2.ps1's `pm2 resurrect`, same script
# install-pm2-task.ps1 wires into AtLogOn) - PM2 itself already handles the
# underlying Node process crash-looping (ecosystem.config.js's
# min_uptime/max_restarts/restart_delay), so this supervisor only needs to
# step in when there's no PM2 daemon left to do that job (observed
# 2026-09-04: the daemon itself died, silently, with nothing watching it).
$BaileysEnabled = ((Get-EnvValue -Path $BackendEnvPath -Name "WHATSAPP_ENGINE") -eq "baileys")
$BaileysPort = Get-EnvValue -Path $BackendEnvPath -Name "WPP_BAILEYS_PORT"
if (-not $BaileysPort) { $BaileysPort = "8791" }
$BaileysServiceRoot = Join-Path $BackendRoot "whatsapp\baileys-service"
$BaileysStartScript = Join-Path $BaileysServiceRoot "scripts\start-pm2.ps1"
if ($BaileysEnabled -and -not (Test-Path -LiteralPath $BaileysStartScript)) {
  Write-Warning "WHATSAPP_ENGINE=baileys pero no se encontro $BaileysStartScript - el supervisor no va a poder recuperar ese servicio."
  $BaileysEnabled = $false
}
# Recovery is a full `pm2 resurrect`/`pm2 start`, not a cheap check - and if
# something genuinely needs a human (corrupted auth/, pm2 itself missing),
# retrying every 10s would just spam supervisor.log and burn CPU for no
# benefit. One attempt per cooldown window is enough; a real recovery is
# visible again well within it.
$BaileysRecoveryCooldownSeconds = 60
$baileysLastRecoveryAttempt = $null
# start-pm2.ps1 now serializes itself against concurrent callers via a
# named mutex with its own 3-minute WaitOne (see its comments) - two
# legitimate callers (this supervisor + the "HolaSalta Baileys Service"
# logon task) queuing up within that window is the expected, designed
# case, not a hang. This bound must stay above those 3 minutes, or the
# supervisor would Stop-Job a caller that's just waiting its turn on the
# lock - exactly the race the mutex exists to prevent. It's defense in
# depth against genuine hangs only: a synchronous `&` call here previously
# froze this ENTIRE loop - meaning backend and agent monitoring too, not
# just Baileys - for hours when start-pm2.ps1 hung (observed 2026-09-06).
# Running it as a job with a hard timeout means a stuck recovery can never
# take the rest of this supervisor down with it.
#
# The job is NOT waited on any more: it's started and checked on the next
# loop iterations. The old Wait-Job of up to 200s still froze backend/agent
# supervision for that long - 2026-11-26 19:08 the backend hang was only
# killed after 383s instead of 180s because the loop sat waiting on a
# start-pm2.ps1 that never finished.
$BaileysRecoveryTimeoutSeconds = 600
$baileysJob = $null
$baileysJobStartedAt = $null
# A single slow /health is not "down": 2026-11-26 the service was connected
# and logging the whole afternoon, but 22 single 4s timeouts each triggered a
# full recovery. Connection refused (nothing listening) is acted on after 2
# checks in a row; a timeout (alive but slow) only after 6 (~2 min).
$BaileysHealthTimeoutSeconds = 8
$BaileysRefusedChecksBeforeRecovery = 2
$BaileysTimeoutChecksBeforeRecovery = 6
$baileysFailStreak = 0

# Ephemeral ports: Windows has logged UDP/TCP ephemeral-port exhaustion
# (Tcpip events 4266/4231/4227) almost daily since 2026-11-14 - no DNS, no new
# sockets, so WhatsApp, X and /health checks all fail together until a reboot.
# Whatever leaks them is only visible WHILE it happens, so every 5 min this
# checks for new such events / high usage and logs the top port owners.
$PortCheckIntervalSeconds = 300
$PortWarnThreshold = 10000   # of the 16384 in the default dynamic range
$lastPortCheck = Get-Date

# PM2 never rotates baileys-service-{out,error}-0.log (found at 124MB/251MB).
$Pm2LogDir = Join-Path $env:USERPROFILE ".pm2\logs"
$Pm2LogMaxBytes = 50MB
$Pm2LogKeepBytes = 20MB
$lastPm2LogCheck = (Get-Date).AddHours(-2)

$AgentEntry = Join-Path $OpsRoot "dist\agent\main.js"
$StateDir = Join-Path $OpsRoot "agent-state"
$SupervisorLog = Join-Path $StateDir "supervisor.log"
$AgentStdoutLog = Join-Path $StateDir "agent.stdout.log"
$AgentStderrLog = Join-Path $StateDir "agent.stderr.log"

New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

function Write-SafeLog([string]$Message) {
  $line = "{0} {1}" -f (Get-Date -Format "yyyy-MM-ddTHH:mm:ssK"), $Message
  Add-Content -LiteralPath $SupervisorLog -Value $line -Encoding UTF8
}

# Start-Process -RedirectStandardOutput/-Error truncates its target, so every
# agent restart (reboot, deploy, crash) used to wipe the previous run's log -
# and with it the evidence of Hostinger 504s/timeouts (HS-INCIDENT-0003).
# Append the finished run to a .history file (rotated at 5MB) first.
function Archive-AgentLog([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path) -or (Get-Item -LiteralPath $Path).Length -eq 0) { return }
  $history = "$Path.history"
  try {
    Rotate-Log $history
    Add-Content -LiteralPath $history -Value ("----- run archived {0} -----" -f (Get-Date -Format "yyyy-MM-ddTHH:mm:ssK")) -Encoding UTF8
    Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | Add-Content -LiteralPath $history -Encoding UTF8
  } catch {
    Write-SafeLog ("No se pudo archivar {0}: {1}" -f $Path, $_.Exception.GetType().Name)
  }
}

function Rotate-Log([string]$Path) {
  if ((Test-Path -LiteralPath $Path) -and (Get-Item -LiteralPath $Path).Length -gt 5MB) {
    $archive = "$Path.1"
    if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive -Force }
    Move-Item -LiteralPath $Path -Destination $archive -Force
  }
}

# "ok", "refused" (nothing listening), "timeout" (alive but slow) or another
# short reason - the distinction decides how long to wait before recovering.
function Test-HttpHealth([string]$Url, [int]$TimeoutSec) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec $TimeoutSec
    if ($r.StatusCode -eq 200) { return "ok" }
    return "http_$($r.StatusCode)"
  } catch {
    $ex = $_.Exception
    while ($ex -and -not ($ex -is [System.Net.WebException])) { $ex = $ex.InnerException }
    if (-not $ex) { return $_.Exception.GetType().Name }
    if ($ex.Response) { return "http_$([int]$ex.Response.StatusCode)" }
    switch ($ex.Status) {
      "ConnectFailure" { return "refused" }
      "Timeout" { return "timeout" }
      default { return [string]$ex.Status }
    }
  }
}

function Get-PortUsageSummary {
  $udp = @(Get-NetUDPEndpoint -ErrorAction SilentlyContinue)
  $tcp = @(Get-NetTCPConnection -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -ge 49152 })
  $top = @($udp + $tcp) | Group-Object OwningProcess | Sort-Object Count -Descending | Select-Object -First 5 | ForEach-Object {
    $procId = [int]$_.Name
    $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -ErrorAction SilentlyContinue
    $hint = ""
    if ($cim -and $cim.CommandLine) {
      # Enough of the command line to tell which python/node it is.
      $cmd = $cim.CommandLine
      $hint = " [" + $cmd.Substring([Math]::Max(0, $cmd.Length - 70)) + "]"
    }
    "{0}({1})={2}{3}" -f $(if ($cim) { $cim.Name } else { "?" }), $procId, $_.Count, $hint
  }
  return [pscustomobject]@{ Udp = $udp.Count; Tcp = $tcp.Count; Top = ($top -join "; ") }
}

function Watch-EphemeralPorts {
  $since = $script:lastPortCheck
  $script:lastPortCheck = Get-Date
  $events = @(Get-WinEvent -FilterHashtable @{ LogName = "System"; ProviderName = "Tcpip"; Id = 4227, 4231, 4266; StartTime = $since } -ErrorAction SilentlyContinue)
  $usage = Get-PortUsageSummary
  if ($events.Count -gt 0) {
    $ids = ($events | ForEach-Object { $_.Id } | Sort-Object -Unique) -join ","
    Write-SafeLog ("Puertos efimeros agotados: Windows reporto {0} evento(s) Tcpip {1}. UDP={2} TCP={3}. Top: {4}" -f $events.Count, $ids, $usage.Udp, $usage.Tcp, $usage.Top)
  } elseif ($usage.Udp -ge $PortWarnThreshold -or $usage.Tcp -ge $PortWarnThreshold) {
    Write-SafeLog ("Puertos efimeros en riesgo: UDP={0} TCP={1} (de 16384). Top: {2}" -f $usage.Udp, $usage.Tcp, $usage.Top)
  }
}

# Keeps the last $Pm2LogKeepBytes of each oversized PM2 log in <log>.1 and
# truncates the live file through `pm2 flush` (PM2 holds it open, so it can't
# be moved on Windows). The flush runs with a deadline like every pm2 call.
function Rotate-Pm2Logs {
  if (-not (Test-Path -LiteralPath $Pm2LogDir)) { return }
  $big = @(Get-ChildItem -LiteralPath $Pm2LogDir -Filter "baileys-service-*-0.log" -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt $Pm2LogMaxBytes })
  if ($big.Count -eq 0) { return }
  foreach ($file in $big) {
    try {
      $in = [System.IO.File]::Open($file.FullName, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
      try {
        [void]$in.Seek([Math]::Max(0, $in.Length - $Pm2LogKeepBytes), [System.IO.SeekOrigin]::Begin)
        $out = [System.IO.File]::Create("$($file.FullName).1")
        try { $in.CopyTo($out) } finally { $out.Dispose() }
      } finally { $in.Dispose() }
    } catch {
      Write-SafeLog ("No se pudo archivar {0}: {1}" -f $file.Name, $_.Exception.Message)
      return
    }
  }
  $flush = Start-Job -ScriptBlock { & pm2 flush baileys-service 2>&1 | Out-Null }
  if (Wait-Job -Job $flush -Timeout 30) {
    Write-SafeLog ("Logs de PM2 rotados ({0}); se conservan los ultimos {1}MB en *.log.1." -f (($big | ForEach-Object { "{0} {1:N0}MB" -f $_.Name, ($_.Length / 1MB) }) -join ", "), ($Pm2LogKeepBytes / 1MB))
  } else {
    Stop-Job -Job $flush -ErrorAction SilentlyContinue
    Write-SafeLog "pm2 flush no respondio en 30s; los logs de PM2 quedan sin rotar por ahora."
  }
  Remove-Job -Job $flush -Force -ErrorAction SilentlyContinue
}

function Get-AgentProcesses {
  # $agentProcess only tracks a process this *script instance* started. If
  # the supervisor task gets stopped and restarted (a fresh PowerShell
  # process, $agentProcess starts back at $null), the previous instance's
  # agent child is still alive but now orphaned from any tracking — the old
  # "always spawn when $agentProcess is null" logic would launch a second
  # one on top of it every time, silently, with no error (found running in
  # pairs after a routine task restart on 2026-08-06). Same fix as
  # Get-BackendProcesses: check the OS directly, not an in-memory variable.
  return @(Get-CimInstance Win32_Process | Where-Object {
    $_.Name -eq "node.exe" -and
    $_.CommandLine -match [regex]::Escape($AgentEntry)
  })
}

function Get-BackendProcesses {
  # Matches both the venv launcher (python.exe running the venv's
  # Scripts\python.exe path) and the interpreter it spawns to actually run
  # uvicorn on some venv layouts — either can end up as the CommandLine's
  # process name here since Win32_Process.Name is just the image file name.
  return @(Get-CimInstance Win32_Process | Where-Object {
    $_.Name -eq "python.exe" -and
    $_.CommandLine -match "uvicorn\s+main:app" -and
    $_.CommandLine -match ("--port\s+{0}" -f [regex]::Escape($BackendPort))
  })
}

# How long the backend is allowed to sit "process exists but /health doesn't
# respond" before we treat it as hung rather than just slow to start, and
# force-kill it so the next loop iteration launches a clean replacement.
# Without this, a genuinely deadlocked backend (observed for 18+ minutes on
# 2026-08-03, per supervisor.log) sits unrecovered forever: the existing
# "don't start a duplicate" guard is correct for a slow-starting process but
# has no expiry, so it never distinguishes "still starting" from "hung."
$BackendUnhealthyGraceSeconds = 180
$backendUnhealthySince = $null

if (-not (Test-Path -LiteralPath $AgentConfig)) { throw "Falta .secrets\agent.env. Ejecute npm run secrets:generate." }
if (-not (Test-Path -LiteralPath $AgentEntry)) { throw "Falta dist\agent\main.js. Ejecute npm run build." }
if (-not (Test-Path -LiteralPath $BackendLauncher)) { throw "No se encontro el lanzador del backend local." }

$env:OPS_AGENT_CONFIG_PATH = $AgentConfig
$agentProcess = $null
$backendUnhealthyLogged = $false
Write-SafeLog "Supervisor iniciado."

while ($true) {
  try {
    Rotate-Log $SupervisorLog
    $backendReady = $false
    try {
      $health = Invoke-WebRequest -UseBasicParsing -Uri ("http://127.0.0.1:{0}/health" -f $BackendPort) -TimeoutSec 4
      $backendReady = $health.StatusCode -eq 200
    } catch { $backendReady = $false }

    if (-not $backendReady) {
      $backendProcesses = @(Get-BackendProcesses)
      if ($backendProcesses.Count -eq 0) {
        Write-SafeLog "Backend local no disponible y sin proceso; iniciando."
        $backendUnhealthySince = $null
        $env:BACKEND_PORT = $BackendPort
        # WhatsApp/X runtime comes up with the backend instead of waiting for
        # someone to press "start" in Ops: every reboot/deploy/hang-restart
        # used to leave it "stopped" and publishing silently halted. The
        # backend loads .env with override=False, so this wins over the
        # AUTOMATION_AUTOSTART=false still sitting in backend/.env. A manual
        # stop from Ops still holds until the next backend restart.
        $env:AUTOMATION_AUTOSTART = "true"
        Start-Process -FilePath "cmd.exe" -ArgumentList @("/c", $BackendLauncher) -WindowStyle Hidden | Out-Null
      } else {
        if ($null -eq $backendUnhealthySince) { $backendUnhealthySince = Get-Date }
        $unhealthyFor = (Get-Date) - $backendUnhealthySince
        if ($unhealthyFor.TotalSeconds -ge $BackendUnhealthyGraceSeconds) {
          Write-SafeLog ("Backend local colgado desde hace {0:N0}s (proceso vivo, /health no responde); forzando reinicio." -f $unhealthyFor.TotalSeconds)
          foreach ($proc in $backendProcesses) {
            try { Stop-Process -Id $proc.ProcessId -Force -ErrorAction Stop } catch { Write-SafeLog ("No se pudo terminar PID {0}: {1}" -f $proc.ProcessId, $_.Exception.Message) }
          }
          $backendUnhealthySince = $null
          $backendUnhealthyLogged = $false
        } elseif (-not $backendUnhealthyLogged) {
          Write-SafeLog "Backend local sin respuesta pero con proceso existente; no se inicia duplicado."
          $backendUnhealthyLogged = $true
        }
      }
    } else {
      $backendUnhealthySince = $null
      $backendUnhealthyLogged = $false
    }

    if ($BaileysEnabled) {
      # A recovery started on an earlier iteration: collect it or give up on
      # it, never wait for it here.
      if ($null -ne $baileysJob) {
        if ($baileysJob.State -in @("Completed", "Failed", "Stopped")) {
          Receive-Job -Job $baileysJob -ErrorAction SilentlyContinue | Out-Null
          Remove-Job -Job $baileysJob -Force -ErrorAction SilentlyContinue
          $baileysJob = $null
        } elseif (((Get-Date) - $baileysJobStartedAt).TotalSeconds -ge $BaileysRecoveryTimeoutSeconds) {
          Write-SafeLog ("start-pm2.ps1 no termino en {0}s; se corta (puede seguir corriendo en 2do plano)." -f $BaileysRecoveryTimeoutSeconds)
          Stop-Job -Job $baileysJob -ErrorAction SilentlyContinue
          Remove-Job -Job $baileysJob -Force -ErrorAction SilentlyContinue
          $baileysJob = $null
        }
      }

      # Any 200 means the process itself is up and answering - "ready" vs.
      # "needs_auth"/"connecting" is a WhatsApp-session concern (needs a
      # human for QR/pairing), not something restarting the process fixes.
      $baileysState = Test-HttpHealth ("http://127.0.0.1:{0}/health" -f $BaileysPort) $BaileysHealthTimeoutSeconds
      if ($baileysState -eq "ok") {
        if ($baileysFailStreak -gt 0 -and $null -eq $baileysLastRecoveryAttempt) {
          Write-SafeLog ("Baileys volvio a responder solo tras {0} chequeo(s) fallido(s); no hizo falta recuperarlo." -f $baileysFailStreak)
        }
        $baileysFailStreak = 0
        $baileysLastRecoveryAttempt = $null
      } else {
        $baileysFailStreak++
        $needed = if ($baileysState -eq "refused") { $BaileysRefusedChecksBeforeRecovery } else { $BaileysTimeoutChecksBeforeRecovery }
        if ($baileysFailStreak -eq 1) {
          Write-SafeLog ("Baileys sin respuesta en 127.0.0.1:{0} ({1}); se vuelve a chequear antes de recuperarlo." -f $BaileysPort, $baileysState)
        }
        $now = Get-Date
        $cooledDown = $null -eq $baileysLastRecoveryAttempt -or ((New-TimeSpan -Start $baileysLastRecoveryAttempt -End $now).TotalSeconds -ge $BaileysRecoveryCooldownSeconds)
        if ($baileysFailStreak -ge $needed -and $null -eq $baileysJob -and $cooledDown) {
          # Same wording as before on purpose: the Ops monitor counts real
          # recoveries by matching "Baileys ... no responde".
          Write-SafeLog ("Servicio Baileys (WhatsApp) no responde en 127.0.0.1:{0} ({1} chequeos seguidos, {2}); ejecutando start-pm2.ps1 para recuperarlo." -f $BaileysPort, $baileysFailStreak, $baileysState)
          $usage = Get-PortUsageSummary
          Write-SafeLog ("Puertos al fallar Baileys: UDP={0} TCP={1}. Top: {2}" -f $usage.Udp, $usage.Tcp, $usage.Top)
          $baileysLastRecoveryAttempt = $now
          try {
            $baileysJob = Start-Job -ScriptBlock {
              param($ScriptPath, $LogPath)
              # Not `*>> $LogPath`: in Windows PowerShell 5.1 that appends
              # UTF-16LE into this UTF-8 log ("b a i l e y s ..." lines that
              # the monitor then reads as garbage).
              & $ScriptPath *>&1 | ForEach-Object { "$_" } | Add-Content -LiteralPath $LogPath -Encoding UTF8
            } -ArgumentList $BaileysStartScript, $SupervisorLog
            $baileysJobStartedAt = $now
          } catch {
            Write-SafeLog ("Fallo al recuperar el servicio Baileys: " + $_.Exception.Message)
            $baileysJob = $null
          }
        }
      }

      if (((Get-Date) - $lastPm2LogCheck).TotalSeconds -ge 3600) {
        $lastPm2LogCheck = Get-Date
        Rotate-Pm2Logs
      }
    }

    if (((Get-Date) - $lastPortCheck).TotalSeconds -ge $PortCheckIntervalSeconds) {
      Watch-EphemeralPorts
    }

    if ($null -eq $agentProcess -or $agentProcess.HasExited) {
      # @() at the call site too: a function's return unrolls a one-element
      # array into a bare CimInstance, whose .Count is $null - so exactly one
      # surviving agent read as "none" and a duplicate got started (seen
      # 2026-10-21 after a supervisor task restart).
      $existingAgents = @(Get-AgentProcesses)
      if ($existingAgents.Count -gt 0) {
        $adopted = $existingAgents[0]
        Write-SafeLog ("Agente ya en ejecucion (PID {0}); no se inicia duplicado." -f $adopted.ProcessId)
        $agentProcess = Get-Process -Id $adopted.ProcessId -ErrorAction SilentlyContinue
      } else {
        Write-SafeLog "Agente no disponible; iniciando."
        Archive-AgentLog $AgentStdoutLog
        Archive-AgentLog $AgentStderrLog
        $agentProcess = Start-Process -FilePath "node.exe" -ArgumentList @($AgentEntry) -WorkingDirectory $OpsRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $AgentStdoutLog -RedirectStandardError $AgentStderrLog
      }
    }
  } catch {
    Write-SafeLog ("Error de supervision: " + $_.Exception.GetType().Name)
  }
  Start-Sleep -Seconds 10
}
