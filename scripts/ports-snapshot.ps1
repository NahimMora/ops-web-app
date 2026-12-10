# Snapshot of TCP/UDP port usage by process, for the Windows ephemeral port
# exhaustion events (Tcpip 4231 = TCP, 4266 = UDP). Read-only: it only lists
# connections and processes. Meant to be started BY the event itself (see
# install-ports-diagnostic.ps1), because a 5-minute poll arrives after the
# burst is over and the process that caused it has already exited.
#
# Usage: .\scripts\ports-snapshot.ps1 [-OutDir <folder>] [-Reason <text>] [-Keep 200]
# Output: one JSON per snapshot in OutDir (default agent-state\ports-diag) and
# one summary line in OutDir\ports-diag.log. No secrets: command lines are cut
# to 160 characters and tokens/passwords in them are masked.

param(
  [string]$OutDir = (Join-Path (Split-Path -Parent $PSScriptRoot) "agent-state\ports-diag"),
  [string]$Reason = "manual",
  [int]$Keep = 200
)

$ErrorActionPreference = "Continue"
$started = Get-Date
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# 1) Counters first: the burst may be gone in seconds.
$tcp = @(Get-NetTCPConnection -ErrorAction SilentlyContinue)
$udp = @(Get-NetUDPEndpoint -ErrorAction SilentlyContinue)
$captured = Get-Date

function Get-SafeCmd([string]$Cmd) {
  if (-not $Cmd) { return "" }
  $c = $Cmd -replace '(?i)((token|password|passwd|secret|key|cookie)[^\s=:]*[\s=:]+)\S+', '$1***'
  if ($c.Length -gt 160) { $c = $c.Substring(0, 160) }
  return $c
}

$procs = @{}
foreach ($p in @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue)) { $procs[[int]$p.ProcessId] = $p }
function Get-ProcLabel([int]$ProcId) {
  $p = $procs[$ProcId]
  if ($ProcId -eq 0) { return @{ name = "System Idle (TIME_WAIT huerfanos)"; cmd = "" } }
  if (-not $p) { return @{ name = "(termino)"; cmd = "" } }
  return @{ name = $p.Name; cmd = (Get-SafeCmd $p.CommandLine) }
}

$byState = @{}
foreach ($c in $tcp) { $k = [string]$c.State; $byState[$k] = 1 + [int]$byState[$k] }

$tcpByProc = $tcp | Group-Object OwningProcess | Sort-Object Count -Descending | Select-Object -First 15 | ForEach-Object {
  $id = [int]$_.Name
  $label = Get-ProcLabel $id
  $states = @{}
  foreach ($c in $_.Group) { $k = [string]$c.State; $states[$k] = 1 + [int]$states[$k] }
  [ordered]@{ pid = $id; name = $label.name; total = $_.Count; states = $states; cmd = $label.cmd }
}
$udpByProc = $udp | Group-Object OwningProcess | Sort-Object Count -Descending | Select-Object -First 15 | ForEach-Object {
  $id = [int]$_.Name
  $label = Get-ProcLabel $id
  [ordered]@{ pid = $id; name = $label.name; total = $_.Count; cmd = $label.cmd }
}
$timeWaitByRemote = $tcp | Where-Object { [string]$_.State -eq "TimeWait" } | Group-Object RemotePort |
  Sort-Object Count -Descending | Select-Object -First 10 | ForEach-Object { [ordered]@{ remote_port = [int]$_.Name; count = $_.Count } }

$range = @{}
foreach ($proto in @("tcp", "udp")) {
  $out = (& netsh int ipv4 show dynamicport $proto 2>$null) -join " "
  if ($out -match "(\d+)\D+(\d+)\s*$") { $range[$proto] = @{ start = [int]$Matches[1]; count = [int]$Matches[2] } }
}

# The event(s) that triggered this run, if any, from the last 10 minutes.
$events = @(Get-WinEvent -FilterHashtable @{ LogName = "System"; ProviderName = "Tcpip"; Id = 4231, 4266; StartTime = $started.AddMinutes(-10) } -ErrorAction SilentlyContinue |
  Select-Object -First 5 | ForEach-Object { [ordered]@{ id = $_.Id; time = $_.TimeCreated.ToString("s") } })

$snapshot = [ordered]@{
  taken = $captured.ToString("yyyy-MM-ddTHH:mm:ss.fffK")
  seconds_to_capture = [math]::Round(($captured - $started).TotalSeconds, 2)
  reason = $Reason
  computer = $env:COMPUTERNAME
  tcp_total = $tcp.Count
  udp_total = $udp.Count
  tcp_by_state = $byState
  dynamic_range = $range
  tcp_top_processes = @($tcpByProc)
  udp_top_processes = @($udpByProc)
  time_wait_by_remote_port = @($timeWaitByRemote)
  events = $events
}

$name = "ports_{0}.json" -f $captured.ToString("yyyyMMdd_HHmmss_fff")
$snapshot | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $OutDir $name) -Encoding UTF8
$topTcp = ($tcpByProc | Select-Object -First 3 | ForEach-Object { "{0}({1})={2}" -f $_.name, $_.pid, $_.total }) -join "; "
$topUdp = ($udpByProc | Select-Object -First 3 | ForEach-Object { "{0}({1})={2}" -f $_.name, $_.pid, $_.total }) -join "; "
$line = "{0} {1} TCP={2} UDP={3} TimeWait={4} TopTCP: {5} | TopUDP: {6}" -f $captured.ToString("s"), $Reason, $tcp.Count, $udp.Count, [int]$byState["TimeWait"], $topTcp, $topUdp
Add-Content -LiteralPath (Join-Path $OutDir "ports-diag.log") -Value $line -Encoding UTF8

# Bounded: keep the newest $Keep snapshots.
Get-ChildItem -LiteralPath $OutDir -Filter "ports_*.json" | Sort-Object Name -Descending | Select-Object -Skip $Keep | Remove-Item -Force -ErrorAction SilentlyContinue
Write-Output $line
