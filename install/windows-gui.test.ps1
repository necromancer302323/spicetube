# Opens Install-Spicetube.cmd and uses its windows as a person would: ticks browsers, presses the buttons, and saves a picture of each window in shots\
param($tick, $expect)
$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force shots | Out-Null
$A = [Windows.Automation.AutomationElement]; $root = $A::RootElement; $all = [Windows.Automation.Condition]::TrueCondition
$cmd = Start-Process cmd "/c `"$pwd\install\Install-Spicetube.cmd`"" -PassThru; $null = $cmd.Handle; $last = ''; $seen = @(); $dragged = $false
for ($i = 0; $i -lt 500 -and -not $cmd.HasExited; $i++) {
  Start-Sleep -Milliseconds 600
  try {
    $w = $root.FindAll('Children', (New-Object Windows.Automation.PropertyCondition ($A::NameProperty), 'Install Spicetube')) | Where-Object { $_.Current.ClassName -like 'WindowsForms*' } | Select-Object -First 1
    if (-not $w) { $last = ''; continue }
    $parts = $w.FindAll('Descendants', $all); $said = ($parts | ForEach-Object { $_.Current.Name }) -join ' | '
    if ($said -eq $last) { continue }
    $last = $said; $seen += $said; "WINDOW $said"; Start-Sleep -Milliseconds 500
    $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $p = New-Object Drawing.Bitmap $b.Width, $b.Height; [Drawing.Graphics]::FromImage($p).CopyFromScreen(0, 0, 0, 0, $p.Size); $p.Save("$pwd\shots\$($tick.Count)-$($seen.Count).png")
    foreach ($e in $parts) { if ($e.Current.ControlType.ProgrammaticName -eq 'ControlType.CheckBox') { $t = $e.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern); if (($t.Current.ToggleState -eq 'On') -ne ($e.Current.Name -in $tick)) { $t.Toggle() } } }
    $want = if ($said -match 'Step 2 of 2') { 'Skip' } else { 'Install', 'Start', 'Next', 'OK' } # a robot can't drag
    ($parts | Where-Object { $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' -and $_.Current.Name -in $want } | Select-Object -First 1).GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
  } catch { "  ($($_.Exception.Message))"; $last = '' } # the window closed while it looked
}
if (-not $cmd.HasExited) { throw 'It never finished' }
if ($seen[-1] -notmatch $expect) { throw "Expected '$expect' at the end, got: $($seen[-1])" }
"OK: $($seen.Count) windows"
