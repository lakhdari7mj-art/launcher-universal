$ErrorActionPreference = "Stop"
New-Item -ItemType Directory essai | Out-Null
Copy-Item src-tauri/target/release/desktop-launcher.exe "essai/Desktop Launcher.exe"

# Un faux Steam et un faux dossier Xbox, seulement sur cette machine de test.
$steam = "$env:RUNNER_TEMP\steam"
New-Item -ItemType Directory "$steam\steamapps", "C:\XboxGames\Jeu Xbox\Content" -Force | Out-Null
$now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
Set-Content "$steam\steamapps\appmanifest_10.acf" "`"AppState`" { `"appid`" `"10`" `"name`" `"Jeu Steam`" `"StateFlags`" `"4`" `"installdir`" `"a`" `"SizeOnDisk`" `"50000000000`" `"LastPlayed`" `"$now`" }"
New-Item "HKCU:\Software\Valve\Steam" -Force | Out-Null
Set-ItemProperty "HKCU:\Software\Valve\Steam" SteamPath ($steam -replace "\\", "/")
[IO.File]::WriteAllBytes("C:\.GamingRoot", [byte[]](0x52, 0x47, 0x42, 0x58, 1, 0, 0, 0) + [Text.Encoding]::Unicode.GetBytes("XboxGames`0"))
Set-Content "C:\XboxGames\Jeu Xbox\Content\MicrosoftGame.config" '<?xml version="1.0"?><Game><Identity Name="Test.Jeu" Publisher="CN=Test"/><ExecutableList><Executable Name="a.exe" Id="Game"/></ExecutableList><ShellVisuals DefaultDisplayName="Jeu Xbox"/></Game>'

$app = Start-Process (Resolve-Path "essai/Desktop Launcher.exe") -PassThru
Start-Sleep 20
$app.Refresh()
if ($app.HasExited) { throw "L'app s'est fermée, code $($app.ExitCode)" }
"Fenêtre : $($app.MainWindowTitle)"

# Lit le texte affiché, comme le ferait un lecteur d'écran.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
$root = [Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle)
$text = ""
foreach ($try in 1..10) {
  $all = $root.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
  $text = ($all | ForEach-Object { $_.Current.Name } | Where-Object { $_ } | Select-Object -Unique) -join "`n"
  if ($text -match "Jeu Steam") { break }
  Start-Sleep 2
}
$text

$screen = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$image = New-Object Drawing.Bitmap $screen.Width, $screen.Height
[Drawing.Graphics]::FromImage($image).CopyFromScreen(0, 0, 0, 0, $image.Size)
$image.Save("$PWD\essai\capture.png")

Get-Process | Where-Object { $_.Id -eq $app.Id } | ForEach-Object { "Mémoire de l'app : $([math]::Round($_.WorkingSet64 / 1MB)) Mo" }
Stop-Process $app
if ($text -notmatch "Jeu Steam" -or $text -notmatch "Jeu Xbox") { throw "Les jeux de test ne s'affichent pas" }
