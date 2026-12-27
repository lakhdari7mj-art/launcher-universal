$ErrorActionPreference = "Stop"
New-Item -ItemType Directory essai | Out-Null
Copy-Item "release/Desktop Launcher.exe" essai

# Un faux Steam et un faux dossier Xbox, seulement sur cette machine de test.
$steam = "$env:RUNNER_TEMP\steam"
New-Item -ItemType Directory "$steam\steamapps", "C:\XboxGames\Jeu Xbox\Content" -Force | Out-Null
$now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
Set-Content "$steam\steamapps\appmanifest_292030.acf" "`"AppState`" { `"appid`" `"292030`" `"name`" `"Jeu Steam`" `"StateFlags`" `"4`" `"installdir`" `"a`" `"SizeOnDisk`" `"50000000000`" `"LastPlayed`" `"$now`" }"
New-Item "HKCU:\Software\Valve\Steam" -Force | Out-Null
Set-ItemProperty "HKCU:\Software\Valve\Steam" SteamPath ($steam -replace "\\", "/")
# Le compte public donné en exemple dans la documentation de Steam.
New-Item -ItemType Directory "$steam\userdata\169802\config" -Force | Out-Null
Set-Content "$steam\userdata\169802\config\localconfig.vdf" '"UserLocalConfigStore" { }'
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
function Find-Text($expected) {
  foreach ($try in 1..10) {
    $all = $root.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
    $text = ($all | ForEach-Object { $_.Current.Name } | Where-Object { $_ } | Select-Object -Unique) -join "`n"
    if ($text -match $expected) { break }
    Start-Sleep 2
  }
  $text
}
$homeText = Find-Text "Jeu Steam"
$homeText

# Un jeu Xbox jamais lancé n'est pas sur Home : il faut ouvrir Games.
$name = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::NameProperty, "Voir toutes les promos")
$button = $root.FindFirst([Windows.Automation.TreeScope]::Descendants, $name)
$button.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
Start-Sleep 1
$gamesText = Find-Text "Finit|Encore|n’ont pas pu"
"--- Games ---"
$gamesText

$screen = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$image = New-Object Drawing.Bitmap $screen.Width, $screen.Height
[Drawing.Graphics]::FromImage($image).CopyFromScreen(0, 0, 0, 0, $image.Size)
$image.Save("$PWD\essai\capture.png")

Get-Process | Where-Object { $_.Id -eq $app.Id } | ForEach-Object { "Mémoire de l'app : $([math]::Round($_.WorkingSet64 / 1MB)) Mo" }

# La barre de la fenêtre est dessinée par l'app : ses boutons doivent marcher.
Add-Type 'using System; using System.Runtime.InteropServices; public class W { [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h); }'
function Press($label) {
  $name = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::NameProperty, $label)
  $root.FindFirst([Windows.Automation.TreeScope]::Descendants, $name).GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
  Start-Sleep 2
}
Press "Agrandir"
if (-not [W]::IsZoomed($app.MainWindowHandle)) { throw "Le bouton Agrandir ne marche pas" }
Press "Fermer"
if (-not $app.WaitForExit(10000)) { throw "Le bouton Fermer ne marche pas" }
"Boutons de la fenêtre : ok"
if ($homeText -notmatch "Jeu Steam") { throw "Le jeu Steam de test ne s'affiche pas" }
if ($gamesText -notmatch "Jeu Xbox" -or $gamesText -notmatch "2 jeux install") { throw "Le jeu Xbox de test ne s'affiche pas" }
if ($gamesText -notmatch "Finit|Encore") { throw "Les promos ne s'affichent pas" }

# La vérification des souhaits, comme Windows la lance : sans fenêtre, puis l'app se ferme.
$wishes = "$env:LOCALAPPDATA\app.desktoplauncher.dashboard\souhaits.json"
Set-Content $wishes '{"alerts":true}'
$watch = [Diagnostics.Stopwatch]::StartNew()
$check = Start-Process (Resolve-Path "essai/Desktop Launcher.exe") "--verifier-souhaits" -PassThru
$handle = $check.Handle
if (-not $check.WaitForExit(60000)) { throw "La vérification des souhaits ne se termine pas" }
"Vérification des souhaits : code $($check.ExitCode), $([math]::Round($watch.Elapsed.TotalSeconds, 1)) s, pic de mémoire $([math]::Round($check.PeakWorkingSet64 / 1MB)) Mo"
Get-Content $wishes
if ($check.ExitCode -ne 0) { throw "La vérification des souhaits a échoué" }
