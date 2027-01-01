$ErrorActionPreference = "Stop"
New-Item -ItemType Directory essai | Out-Null
Copy-Item "release/Everdock.exe" essai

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

$app = Start-Process (Resolve-Path "essai/Everdock.exe") -PassThru
Start-Sleep 20
$app.Refresh()
if ($app.HasExited) { throw "L'app s'est fermée, code $($app.ExitCode)" }

# Lit le texte affiché, comme le ferait un lecteur d'écran.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public struct P { public int X, Y; } public struct R { public int L, T, Right, B; }
public class M {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowW(string c, string t);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(P p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
}
'@
# L'îlot est aussi une fenêtre de l'app : celle-ci est cherchée par son titre.
$window = [M]::FindWindowW([NullString]::Value, "Everdock")
if ($window -eq [IntPtr]::Zero) { throw "La fenêtre ne s'est pas ouverte" }
$root = [Windows.Automation.AutomationElement]::FromHandle($window)
function Click-At($x, $y) {
  $null = [M]::SetCursorPos([int]$x, [int]$y)
  [M]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 80
  [M]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
}
function Find-All($from = $root) { $from.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition) }
# Un vrai clic : un onglet n'a pas d'action que ce script pourrait appeler.
function Open-Tab($label) {
  $tab = Find-All | Where-Object { $_.Current.Name -eq $label -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::TabItem } | Select-Object -First 1
  if (-not $tab) { throw "L'onglet $label est introuvable" }
  $null = [M]::SetForegroundWindow($window)
  $box = $tab.Current.BoundingRectangle
  Click-At ($box.X + $box.Width / 2) ($box.Y + $box.Height / 2)
}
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

# Un jeu Xbox jamais lancé n'est pas sur l'accueil : il faut ouvrir Jeux.
Open-Tab "Jeux"
$gamesText = Find-Text "Jeu Xbox"
"--- Jeux ---"
$gamesText
Open-Tab "Boutique"
$shopText = Find-Text "Finit|Encore|n’ont pas pu"
"--- Boutique ---"
$shopText

$screen = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$image = New-Object Drawing.Bitmap $screen.Width, $screen.Height
[Drawing.Graphics]::FromImage($image).CopyFromScreen(0, 0, 0, 0, $image.Size)
$image.Save("$PWD\essai\capture.png")
# Les coins laissent voir ce qu'il y a derrière, et rien n'est tracé autour.
$frame = $root.Current.BoundingRectangle
# La fenêtre peut toucher le bord de l'écran : rien à lire au-delà.
$pixel = { param($x, $y) $px = [int]($frame.X + $x); $py = [int]($frame.Y + $y); if ($px -ge 0 -and $py -ge 0 -and $px -lt $image.Width -and $py -lt $image.Height) { $image.GetPixel($px, $py).Name } else { "hors écran" } }
"Fenêtre : $($frame.X), $($frame.Y), $($frame.Width) x $($frame.Height), écran $($screen.Width) x $($screen.Height)"
"Coin : $(& $pixel 1 1) $(& $pixel 3 3) $(& $pixel 6 6) $(& $pixel 7 7) $(& $pixel 8 8) $(& $pixel 12 12), juste dehors $(& $pixel -3 -3), milieu du haut $(& $pixel 400 0) $(& $pixel 400 1) $(& $pixel 400 3)"

# L'onglet PC, avec les vraies mesures et les vraies apps de la machine.
function Save-Screen($file) {
  $image = New-Object Drawing.Bitmap $screen.Width, $screen.Height
  [Drawing.Graphics]::FromImage($image).CopyFromScreen(0, 0, 0, 0, $image.Size)
  $image.Save("$PWD\essai\$file")
}
function Find-Button($pattern) { Find-All | Where-Object { $_.Current.Name -match $pattern -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button } }
Open-Tab "PC"
$pcText = Find-Text "Disque C:"
Start-Sleep 5
Save-Screen "pc.png"
"--- PC ---"
Find-Text "Disque C:"
if ($pcText -notmatch "Disque C:") { throw "Les mesures du PC ne s'affichent pas" }
# Les raccourcis sont sur l'accueil.
Open-Tab "Accueil"
$null = Find-Text "(?m)^Ajouter un raccourci$"
$add = Find-Button "^Ajouter un raccourci$" | Select-Object -First 1
if (-not $add) { throw "Le bouton Ajouter des raccourcis est introuvable" }
$add.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
$null = Find-Text "(?m)^Ajouter (?!un raccourci)"
Start-Sleep 3
Save-Screen "raccourcis.png"
$app1 = Find-Button "^Ajouter (?!un raccourci)" | Select-Object -First 1
if (-not $app1) { throw "Aucune app du menu Démarrer n'est proposée" }
$app1.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
Start-Sleep 3
$saved = Get-Content "$env:LOCALAPPDATA\app.desktoplauncher.dashboard\raccourcis.json" -Raw
"Raccourci : $saved"
if ($saved -notmatch '"kind":"app"') { throw "Le raccourci n'est pas enregistré" }
Find-Button "^Fermer$" | Select-Object -Last 1 | ForEach-Object { $_.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke() }
Start-Sleep 2
if ($app.HasExited) { throw "Fermer le choix a fermé l'app" }
Open-Tab "PC"
Start-Sleep 2
$before = $app.TotalProcessorTime; Start-Sleep 20; $app.Refresh()
"Processeur pris par l'app, onglet PC ouvert : $([math]::Round(($app.TotalProcessorTime - $before).TotalMilliseconds / 200, 2)) % d'un cœur"

Get-Process | Where-Object { $_.Id -eq $app.Id } | ForEach-Object { "Mémoire de l'app : $([math]::Round($_.WorkingSet64 / 1MB)) Mo" }

# L'îlot : au-dessus de tout, sans prendre le clavier, et sans gêner autour de lui.
$isle = [M]::FindWindowW([NullString]::Value, "Îlot Everdock")
if ($isle -eq [IntPtr]::Zero) { throw "L'îlot ne s'est pas ouvert" }
$r = New-Object R
$null = [M]::GetWindowRect($isle, [ref]$r)
$middle = [int](($r.L + $r.Right) / 2)
"Îlot : $($r.L), $($r.T), $($r.Right - $r.L) x $($r.B - $r.T)"
function Is-Isle($x, $y) { $p = New-Object P; $p.X = $x; $p.Y = $y; [M]::GetAncestor([M]::WindowFromPoint($p), 2) -eq $isle }
# `$edge` vide : autour de la pastille, une petite marge prend aussi la souris, donc le bord ne dit rien.
function Test-Isle($what, $edge, $pill, $below) {
  $seen = (Is-Isle $middle ($r.T + 2)), (Is-Isle $middle ($r.T + 26)), (Is-Isle $middle ($r.T + 120))
  "Îlot, $what : bord $($seen[0]), pastille $($seen[1]), dessous $($seen[2]), à côté $(Is-Isle ($r.L + 4) ($r.T + 26))"
  if ($null -eq $edge) { $edge = $seen[0] }
  if (($seen -join " ") -ne ("$edge $pill $below")) { Save-Screen "ilot-erreur.png"; throw "L'îlot n'est pas à sa place : $what" }
}
$inside = [Windows.Automation.AutomationElement]::FromHandle($isle)
function Read-Isle { (Find-All $inside | ForEach-Object { $_.Current.Name } | Where-Object { $_ } | Select-Object -Unique) -join " | " }
$null = [M]::SetCursorPos($middle, $screen.Height - 200)
Start-Sleep 2
# La fenêtre de l'app passe sous la pastille : il ne reste que le trait.
$box = New-Object R
$null = [M]::GetWindowRect($window, [ref]$box)
"App : $($box.L), $($box.T), $($box.Right), $($box.B)"
Save-Screen "ilot-trait.png"
Test-Isle "sur une fenêtre" $true $false $false
$null = [M]::SetForegroundWindow($window)
$front = [M]::GetForegroundWindow()
$null = [M]::SetCursorPos($middle, $r.T + 1)
Start-Sleep 2
Save-Screen "ilot-ouvert.png"
"Îlot ouvert : $(Read-Isle)"
Test-Isle "ouvert" $null $true $true
$pc = Find-All $inside | Where-Object { $_.Current.Name -eq "Santé du PC" } | Select-Object -First 1
$b = $pc.Current.BoundingRectangle
Click-At ($b.X + $b.Width / 2) ($b.Y + $b.Height / 2)
Start-Sleep 4
Save-Screen "ilot-pc.png"
$text = Read-Isle
"Îlot, santé du PC : $text"
if ($text -notmatch "Processeur") { throw "Un clic dans l'îlot ne fait rien" }
# La molette passe à la vue suivante, sans clic.
[M]::mouse_event(0x800, 0, 0, [uint32]"4294967176", [UIntPtr]::Zero)
Start-Sleep 2
Save-Screen "ilot-molette.png"
$next = Read-Isle
"Îlot, après la molette : $next"
if ($next -match "Processeur") { throw "La molette ne change pas la vue de l'îlot" }
"Clavier : avant $front, après $([M]::GetForegroundWindow()), app $window, îlot $isle"
if ([M]::GetForegroundWindow() -ne $front) { throw "L'îlot a pris le clavier" }
$null = [M]::SetCursorPos($middle, $screen.Height - 200)
Start-Sleep 2
Test-Isle "refermé" $true $false $false
$before = $app.TotalProcessorTime; Start-Sleep 20; $app.Refresh()
"Processeur pris par l'app avec l'îlot : $([math]::Round(($app.TotalProcessorTime - $before).TotalMilliseconds / 200, 2)) % d'un cœur"
# Un jeu, tel que Steam l'annonce.
Set-ItemProperty "HKCU:\Software\Valve\Steam" RunningAppID 292030 -Type DWord
Start-Sleep 18
Save-Screen "ilot-jeu.png"
"Îlot en jeu : $(Read-Isle)"
Test-Isle "en jeu" $null $true $false
$null = [M]::SetCursorPos($middle, $r.T + 26)
Start-Sleep 2
Save-Screen "ilot-jeu-ouvert.png"
$text = Read-Isle
"Îlot ouvert en jeu : $text"
if ($text -notmatch "Jeu Steam") { throw "L'îlot ne reconnaît pas le jeu" }
$shut = Find-All $inside | Where-Object { $_.Current.Name -eq "Fermer l’îlot" } | Select-Object -First 1
$b = $shut.Current.BoundingRectangle
Click-At ($b.X + $b.Width / 2) ($b.Y + $b.Height / 2)
$null = [M]::SetCursorPos($middle, $screen.Height - 200)
Start-Sleep 2
"Îlot fermé pendant la partie : $(-not [M]::IsWindowVisible($isle))"
if ([M]::IsWindowVisible($isle)) { throw "La croix ne ferme pas l'îlot" }
Set-ItemProperty "HKCU:\Software\Valve\Steam" RunningAppID 0 -Type DWord
Start-Sleep 18
if (-not [M]::IsWindowVisible($isle)) { throw "L'îlot ne revient pas après la partie" }
Test-Isle "revenu" $true $false $false

# La barre de la fenêtre est dessinée par l'app : ses boutons doivent marcher.
function Press($label) {
  $name = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::NameProperty, $label)
  $root.FindFirst([Windows.Automation.TreeScope]::Descendants, $name).GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
  Start-Sleep 2
}
Press "Agrandir"
if (-not [M]::IsZoomed($window)) { throw "Le bouton Agrandir ne marche pas" }
Press "Fermer"
if (-not $app.WaitForExit(10000)) { throw "Le bouton Fermer ne marche pas" }
"Boutons de la fenêtre : ok"
if ($homeText -notmatch "Jeu Steam") { throw "Le jeu Steam de test ne s'affiche pas" }
if ($gamesText -notmatch "Jeu Xbox" -or $gamesText -notmatch "2 jeux install") { throw "Le jeu Xbox de test ne s'affiche pas" }
if ($shopText -notmatch "Finit|Encore") { throw "Les promos ne s'affichent pas" }

# La vérification des souhaits, comme Windows la lance : sans fenêtre, puis l'app se ferme.
$wishes = "$env:LOCALAPPDATA\app.desktoplauncher.dashboard\souhaits.json"
Set-Content $wishes '{"alerts":true}'
$watch = [Diagnostics.Stopwatch]::StartNew()
$check = Start-Process (Resolve-Path "essai/Everdock.exe") "--verifier-souhaits" -PassThru
$handle = $check.Handle
if (-not $check.WaitForExit(60000)) { throw "La vérification des souhaits ne se termine pas" }
"Vérification des souhaits : code $($check.ExitCode), $([math]::Round($watch.Elapsed.TotalSeconds, 1)) s, pic de mémoire $([math]::Round($check.PeakWorkingSet64 / 1MB)) Mo"
Get-Content $wishes
if ($check.ExitCode -ne 0) { throw "La vérification des souhaits a échoué" }
