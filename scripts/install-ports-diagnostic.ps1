# Scheduled task "HolaSalta Ports Diagnostic": runs ports-snapshot.ps1 the
# moment Windows logs Tcpip 4231 (TCP) or 4266 (UDP) ephemeral port exhaustion.
# It does not change any TCP setting.
#
# By default it only writes the task XML (nothing is installed):
#   .\scripts\install-ports-diagnostic.ps1                 -> exports XML, prints it
#   .\scripts\install-ports-diagnostic.ps1 -Install        -> registers the task (needs authorization; admin shell)
#   .\scripts\install-ports-diagnostic.ps1 -Uninstall      -> removes it
#   .\scripts\install-ports-diagnostic.ps1 -Test           -> one snapshot now, same as the task would take

param(
  [switch]$Install,
  [switch]$Uninstall,
  [switch]$Test,
  [string]$XmlOut = (Join-Path (Split-Path -Parent $PSScriptRoot) "agent-state\ports-diag\task.xml")
)

$ErrorActionPreference = "Stop"
$TaskName = "HolaSalta Ports Diagnostic"
$OpsRoot = Split-Path -Parent $PSScriptRoot
$Snapshot = Join-Path $PSScriptRoot "ports-snapshot.ps1"

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Tarea quitada (si existia)."
  return
}
if ($Test) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Snapshot -Reason "prueba"
  return
}

$user = "{0}\{1}" -f $env:COMPUTERNAME, $env:USERNAME
$query = "<QueryList><Query Id=`"0`" Path=`"System`"><Select Path=`"System`">*[System[Provider[@Name='Tcpip'] and (EventID=4231 or EventID=4266)]]</Select></Query></QueryList>"
$escapedQuery = [System.Security.SecurityElement]::Escape($query)
$taskArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Snapshot`" -Reason evento"
$xml = @"
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>HolaSalta: captura de puertos por proceso al agotarse los puertos efimeros (Tcpip 4231/4266). Solo lectura.</Description>
  </RegistrationInfo>
  <Triggers>
    <EventTrigger>
      <Enabled>true</Enabled>
      <Subscription>$escapedQuery</Subscription>
    </EventTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <UserId>$([System.Security.SecurityElement]::Escape($user))</UserId>
      <LogonType>S4U</LogonType>
      <RunLevel>HighestAvailable</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT2M</ExecutionTimeLimit>
    <Priority>4</Priority>
    <Enabled>true</Enabled>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>powershell.exe</Command>
      <Arguments>$([System.Security.SecurityElement]::Escape($taskArgs))</Arguments>
      <WorkingDirectory>$([System.Security.SecurityElement]::Escape($OpsRoot))</WorkingDirectory>
    </Exec>
  </Actions>
</Task>
"@

[void][xml]$xml  # fails here if the XML is malformed
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $XmlOut) | Out-Null
Set-Content -LiteralPath $XmlOut -Value $xml -Encoding Unicode
Write-Host "XML de la tarea: $XmlOut"

if (-not $Install) {
  Write-Host "No se instalo nada (usar -Install con autorizacion)."
  return
}
Register-ScheduledTask -TaskName $TaskName -Xml $xml -Force | Out-Null
Write-Host "Tarea '$TaskName' registrada: se dispara con Tcpip 4231/4266." -ForegroundColor Green
