# Opens Install-Spicetube.cmd and uses its windows as a person would: ticks browsers, presses the buttons, and saves a picture of each window in shots\
param($tick, $expect)
$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force shots | Out-Null
$win = Add-Type -PassThru -Namespace Spicetube -Name Press -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, int message, IntPtr w, IntPtr l);'
$A = [Windows.Automation.AutomationElement]; $root = $A::RootElement; $all = [Windows.Automation.Condition]::TrueCondition
$photo = { param($n) $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $p = New-Object Drawing.Bitmap $b.Width, $b.Height; [Drawing.Graphics]::FromImage($p).CopyFromScreen(0, 0, 0, 0, $p.Size); $p.Save("$pwd\shots\$n.png") }
$cmd = Start-Process cmd "/c `"$pwd\install\Install-Spicetube.cmd`"" -PassThru; $null = $cmd.Handle; $last = ''; $seen = @()
for ($i = 0; $i -lt 500 -and -not $cmd.HasExited; $i++) {
  Start-Sleep -Milliseconds 600
  try {
    $w = $root.FindAll('Children', (New-Object Windows.Automation.PropertyCondition ($A::NameProperty), 'Install Spicetube')) | Where-Object { $_.Current.ClassName -like 'WindowsForms*' } | Select-Object -First 1
    if (-not $w) { $last = ''; if ($i % 4 -eq 0) { & $photo "$($tick.Count)-$($seen.Count)-after-$i" }; continue }
    $parts = $w.FindAll('Descendants', $all); $said = ($parts | ForEach-Object { $_.Current.Name }) -join ' | '
    if ($said -eq $last) { continue }
    $last = $said; $seen += $said; "WINDOW $said"; Start-Sleep -Milliseconds 500
    & $photo "$($tick.Count)-$($seen.Count)"
    if ($seen.Count -gt 40) { break }
    $buttons = @($parts | Where-Object { $_.Current.ClassName -like '*BUTTON*' })
    $press = { param($e) $null = $win::PostMessage($e.Current.NativeWindowHandle, 0xF5, 0, 0); Start-Sleep -Milliseconds 200 } # BM_CLICK
    if ($said -match 'Where do you want') { $first = $true; foreach ($e in $buttons) { if ($e.Current.Name -notin 'Install', 'Cancel') { if ($first -ne ($e.Current.Name -in $tick)) { & $press $e }; $first = $false } } } # only the first starts ticked
    $want = if ($said -match 'Step 2 of 2') { 'Skip' } else { 'Install', 'Start', 'Next', 'OK' } # a robot can't drag
    & $press ($buttons | Where-Object { $_.Current.Name -in $want } | Select-Object -First 1)
  } catch { "  ($($_.Exception.Message))"; $last = '' } # the window closed while it looked
}
if (Test-Path "$env:TEMP\spicetube-test.txt") { Get-Content "$env:TEMP\spicetube-test.txt"; Remove-Item "$env:TEMP\spicetube-test.txt" }
if (-not $cmd.HasExited) { throw 'It never finished' }
if ($seen[-1] -notmatch "(?s)$expect") { throw "Expected '$expect' at the end, got: $($seen[-1])" }
"OK: $($seen.Count) windows"
