//! Skills Windows natifs pour le contrôle du PC par l'IA :
//! fenêtres, bureau, capture d'écran, presse-papiers, recherche de fichiers, luminosité,
//! mode d'alimentation et arrêt propre d'une application.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, UNIX_EPOCH};
use sysinfo::{ProcessesToUpdate, System};

const MAX_WINDOWS: usize = 20;
const MAX_FILES: usize = 16;
const MAX_DEPTH: usize = 4;
const SEARCH_BUDGET: Duration = Duration::from_secs(4);
const MAX_CLIPBOARD_CHARS: usize = 2000;

/// Processus critiques de Windows qui ne peuvent jamais être fermés par l'IA.
const PROTECTED_PROCESSES: &[&str] = &[
    "system",
    "registry",
    "smss",
    "csrss",
    "wininit",
    "services",
    "lsass",
    "svchost",
    "winlogon",
    "dwm",
    "explorer",
    "fontdrvhost",
    "conhost",
    "everdock",
    "desktop-launcher",
    "ollama",
    STORE_HOST,
];

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct WindowInfo {
    pub hwnd: isize,
    pub title: String,
    pub app: String,
    /// Le nom que la personne connaît : « Google Chrome » pour « chrome ».
    pub name: String,
}

/// Une app qui tourne, avec ou sans fenêtre.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Running {
    pub app: String,
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct FoundFile {
    pub path: PathBuf,
    pub name: String,
    pub folder: String,
    pub bytes: u64,
    pub modified: u64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct AudioOutput {
    pub id: String,
    pub name: String,
    pub active: bool,
}

/// Recherche rapide et bornée dans les dossiers utilisateur autorisés.
pub fn find_files(folders: &[PathBuf], query: &str) -> Vec<FoundFile> {
    let needle = normalize(query);
    if needle.is_empty() {
        return Vec::new();
    }
    let terms: Vec<&str> = needle.split_whitespace().collect();
    let start = Instant::now();
    let mut found = Vec::new();
    let mut stack: Vec<(PathBuf, usize)> = folders.iter().cloned().map(|p| (p, 0)).collect();

    while let Some((folder, depth)) = stack.pop() {
        if start.elapsed() > SEARCH_BUDGET {
            break;
        }
        for entry in std::fs::read_dir(&folder).into_iter().flatten().flatten() {
            let path = entry.path();
            let Ok(meta) = entry.metadata() else { continue };
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') || name.eq_ignore_ascii_case("node_modules") || name.eq_ignore_ascii_case("target") {
                continue;
            }
            if meta.is_dir() {
                if depth < MAX_DEPTH {
                    stack.push((path, depth + 1));
                }
            } else if meta.is_file() {
                let hay = normalize(&name);
                if terms.iter().all(|t| hay.contains(t)) {
                    found.push(FoundFile {
                        name,
                        folder: folder.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
                        bytes: meta.len(),
                        modified: meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs()),
                        path,
                    });
                }
            }
        }
    }

    found.sort_by(|a, b| b.modified.cmp(&a.modified).then_with(|| a.name.cmp(&b.name)));
    found.dedup_by(|a, b| a.path == b.path);
    found.truncate(MAX_FILES);
    found
}

fn normalize(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .map(|c| match c {
            'à' | 'â' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'î' | 'ï' => 'i',
            'ô' | 'ö' => 'o',
            'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            other => other,
        })
        .collect()
}

pub fn is_protected(name: &str) -> bool {
    let clean = name.trim().to_lowercase();
    let stem = clean.strip_suffix(".exe").unwrap_or(&clean);
    PROTECTED_PROCESSES.contains(&stem)
}

/// Le programme qui porte les fenêtres des apps du Microsoft Store : l'arrêter les fermerait toutes.
const STORE_HOST: &str = "applicationframehost";
/// Le temps laissé à une app pour se fermer elle-même, ou pour demander quoi faire d'un travail en cours.
const CLOSING: Duration = Duration::from_secs(3);

/// Les apps qui tournent. Celles qui ont une fenêtre d'abord, puis les autres programmes installés par la personne.
pub fn running(self_hwnd: isize) -> Vec<Running> {
    let mut list: Vec<Running> = Vec::new();
    for w in list_windows(self_hwnd) {
        if !list.iter().any(|r| r.app == w.app && r.name == w.name) {
            list.push(Running { app: w.app, name: w.name });
        }
    }
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    for process in sys.processes().values() {
        let name = process.name().to_string_lossy();
        let app = name.strip_suffix(".exe").unwrap_or(&name).to_string();
        let system = process.exe().is_none_or(|exe| normalize(&exe.to_string_lossy()).contains(":\\windows\\"));
        if !system && !is_protected(&app) && !list.iter().any(|r| r.app.eq_ignore_ascii_case(&app)) {
            list.push(Running { name: app.clone(), app });
        }
    }
    list
}

/// Ferme une app comme avec sa croix, puis arrête ce qui tourne encore sans fenêtre. `app` : un nom rendu par `running`.
/// Une fenêtre qui reste ouverte demande sans doute quoi faire d'un travail en cours : rien n'est forcé.
pub fn kill_app(name: &str, app: &str, self_hwnd: isize) -> Result<usize, String> {
    let mine = || list_windows(self_hwnd).into_iter().filter(|w| w.app.eq_ignore_ascii_case(app) && w.name == name).collect::<Vec<_>>();
    let windows = mine();
    // L'explorateur et les apps du Store ont des fenêtres à elles, mais leur programme doit rester.
    let stays = app.eq_ignore_ascii_case("explorer") || app.eq_ignore_ascii_case(STORE_HOST);
    if is_protected(app) && !(stays && !windows.is_empty()) {
        return Err(format!("« {name} » fait partie de Windows ou d’Everdock, et doit rester ouvert."));
    }
    for w in &windows {
        let _ = control_window(w.hwnd, "close");
    }
    let start = Instant::now();
    while !windows.is_empty() && !mine().is_empty() {
        if start.elapsed() > CLOSING {
            return Err(format!("{name} attend ta réponse avant de se fermer. Il y a peut-être un travail à enregistrer."));
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    if stays {
        return Ok(windows.len());
    }
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let same = |p: &sysinfo::Process| {
        let name = p.name().to_string_lossy();
        name.strip_suffix(".exe").unwrap_or(&name).eq_ignore_ascii_case(app)
    };
    let killed = sys.processes().values().filter(|p| same(p) && p.kill()).count();
    if killed + windows.len() == 0 {
        return Err(format!("{name} n’est pas ouvert."));
    }
    Ok(windows.len().max(1))
}

pub fn open_file(path: &Path, reveal: bool) -> Result<(), String> {
    if reveal {
        crate::cleanup::show(path)
    } else {
        crate::shortcuts::start(&path.to_string_lossy(), None)
    }
}

/// Plans d'alimentation Windows standards (GUIDs en liste blanche).
pub fn power_plan_guid(mode: &str) -> Option<&'static str> {
    match mode {
        "saver" => Some("a1841308-3541-4fab-bc81-f71556f20b4a"),
        "balanced" => Some("381b4222-f694-41f0-9685-ff5bb260df2e"),
        "high" => Some("8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"),
        _ => None,
    }
}

#[cfg(windows)]
mod win {
    use super::{WindowInfo, MAX_CLIPBOARD_CHARS, MAX_WINDOWS};
    use std::collections::BTreeMap;
    use std::ffi::c_void;
    use std::os::windows::process::CommandExt;
    use std::path::{Path, PathBuf};
    use std::sync::Mutex;
    use windows::{
        core::{BOOL, PCWSTR, PWSTR},
        Win32::{
            Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW},
            Foundation::{CloseHandle, GlobalFree, HANDLE, HGLOBAL, HWND, LPARAM, WPARAM},
            System::{
                DataExchange::{CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData},
                Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE},
                Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION},
            },
            UI::WindowsAndMessaging::{
                EnumWindows, GetWindowLongW, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, PostMessageW, SetForegroundWindow,
                SetWindowPos, ShowWindow, GWL_EXSTYLE, HWND_TOP, SWP_NOZORDER, SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE, WM_CLOSE, WS_EX_TOOLWINDOW,
            },
            Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST},
        },
    };

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const CF_UNICODETEXT: u32 = 13;

    pub fn list_windows(self_hwnd: isize) -> Vec<WindowInfo> {
        struct Collect {
            self_hwnd: isize,
            list: Vec<WindowInfo>,
        }
        unsafe extern "system" fn each(hwnd: HWND, param: LPARAM) -> BOOL {
            let state = &mut *(param.0 as *mut Collect);
            if hwnd.0 as isize == state.self_hwnd || !IsWindowVisible(hwnd).as_bool() {
                return BOOL(1);
            }
            // L'îlot aussi est une fenêtre de l'app.
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == std::process::id() {
                return BOOL(1);
            }
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if ex & WS_EX_TOOLWINDOW.0 != 0 {
                return BOOL(1);
            }
            let len = GetWindowTextLengthW(hwnd);
            if len <= 0 {
                return BOOL(1);
            }
            let mut buf = vec![0u16; (len + 1) as usize];
            let got = GetWindowTextW(hwnd, &mut buf);
            let title = String::from_utf16_lossy(&buf[..got as usize]).trim().to_string();
            if title.is_empty() || title == "Program Manager" || title == "Windows Input Experience" {
                return BOOL(1);
            }
            let path = process_path(hwnd);
            let app = path.as_ref().and_then(|p| Some(p.file_stem()?.to_string_lossy().into_owned())).unwrap_or_else(|| "Windows".into());
            // Une app du Store n'a pas de programme à elle : sa fenêtre porte son nom.
            let name = if app.eq_ignore_ascii_case(super::STORE_HOST) { title.clone() } else { path.and_then(|p| described(&p)).unwrap_or_else(|| app.clone()) };
            state.list.push(WindowInfo { hwnd: hwnd.0 as isize, title, app, name });
            BOOL(if state.list.len() >= MAX_WINDOWS { 0 } else { 1 })
        }

        let mut collect = Collect { self_hwnd, list: Vec::new() };
        // SAFETY : `collect` reste vivant durant tout l'appel synchrone d'EnumWindows.
        unsafe {
            let _ = EnumWindows(Some(each), LPARAM(&raw mut collect as isize));
        }
        collect.list
    }

    /// Le nom écrit par l'éditeur dans le programme, lu une seule fois par programme.
    fn described(path: &Path) -> Option<String> {
        static KNOWN: Mutex<BTreeMap<PathBuf, Option<String>>> = Mutex::new(BTreeMap::new());
        let mut known = KNOWN.lock().ok()?;
        known.entry(path.to_path_buf()).or_insert_with(|| description(path)).clone()
    }

    fn description(path: &Path) -> Option<String> {
        let wide = |text: &str| text.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
        let file = wide(&path.to_string_lossy());
        let mut value: *mut c_void = std::ptr::null_mut();
        let mut length = 0u32;
        // SAFETY : les textes finissent par zéro, `data` a la taille demandée par Windows et vit jusqu'à la fin de la lecture.
        unsafe {
            let size = GetFileVersionInfoSizeW(PCWSTR(file.as_ptr()), None);
            if size == 0 {
                return None;
            }
            let mut data = vec![0u8; size as usize];
            GetFileVersionInfoW(PCWSTR(file.as_ptr()), None, size, data.as_mut_ptr().cast()).ok()?;
            let translation = wide("\\VarFileInfo\\Translation");
            if !VerQueryValueW(data.as_ptr().cast(), PCWSTR(translation.as_ptr()), &mut value, &mut length).as_bool() || length < 4 {
                return None;
            }
            let [language, page] = value.cast::<[u16; 2]>().read_unaligned();
            let key = wide(&format!("\\StringFileInfo\\{language:04x}{page:04x}\\FileDescription"));
            if !VerQueryValueW(data.as_ptr().cast(), PCWSTR(key.as_ptr()), &mut value, &mut length).as_bool() || length == 0 {
                return None;
            }
            let text = String::from_utf16_lossy(std::slice::from_raw_parts(value.cast::<u16>(), length as usize));
            Some(text.trim_end_matches('\0').trim().to_string()).filter(|t| !t.is_empty() && t.chars().count() <= 60)
        }
    }

    unsafe fn process_path(hwnd: HWND) -> Option<PathBuf> {
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = vec![0u16; 260];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut size).is_ok();
        let _ = CloseHandle(handle);
        if !ok {
            return None;
        }
        Some(PathBuf::from(String::from_utf16_lossy(&buf[..size as usize])))
    }

    pub fn control_window(hwnd_val: isize, action: &str) -> Result<(), String> {
        let hwnd = HWND(hwnd_val as *mut _);
        // SAFETY : `hwnd` a été validé dans la liste blanche des fenêtres énumérées.
        unsafe {
            match action {
                "focus" => {
                    let _ = ShowWindow(hwnd, SW_RESTORE);
                    let _ = SetForegroundWindow(hwnd);
                    Ok(())
                }
                "minimize" => {
                    let _ = ShowWindow(hwnd, SW_MINIMIZE);
                    Ok(())
                }
                "maximize" => {
                    let _ = ShowWindow(hwnd, SW_MAXIMIZE);
                    Ok(())
                }
                "close" => PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)).map_err(|e| e.message().to_string()),
                _ => Err("Action fenêtre inconnue".into()),
            }
        }
    }

    pub fn show_desktop() -> Result<(), String> {
        let out = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", "(New-Object -ComObject Shell.Application).ToggleDesktop()"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() {
            Ok(())
        } else {
            Err("Impossible d’afficher le bureau.".into())
        }
    }

    pub fn take_screenshot() -> Result<(), String> {
        crate::shortcuts::start("ms-screenclip:", None)
    }

    pub fn get_clipboard() -> Result<String, String> {
        // SAFETY : le presse-papiers ouvert est toujours refermé avant retour.
        unsafe {
            OpenClipboard(None).map_err(|_| "Le presse-papiers est occupé.".to_string())?;
            let result = (|| -> Result<String, String> {
                let Ok(handle) = GetClipboardData(CF_UNICODETEXT) else {
                    return Ok(String::new());
                };
                let ptr = GlobalLock(HGLOBAL(handle.0)) as *const u16;
                if ptr.is_null() {
                    return Ok(String::new());
                }
                let mut len = 0usize;
                while *ptr.add(len) != 0 && len < MAX_CLIPBOARD_CHARS {
                    len += 1;
                }
                let text = String::from_utf16_lossy(std::slice::from_raw_parts(ptr, len));
                let _ = GlobalUnlock(HGLOBAL(handle.0));
                Ok(text)
            })();
            let _ = CloseClipboard();
            result
        }
    }

    pub fn set_clipboard(text: &str) -> Result<(), String> {
        // SAFETY : mémoire globale allouée et cédée au presse-papiers Windows si succès, libérée sinon.
        unsafe {
            OpenClipboard(None).map_err(|_| "Le presse-papiers est occupé.".to_string())?;
            let result = (|| -> Result<(), String> {
                EmptyClipboard().map_err(|e| e.message().to_string())?;
                if text.is_empty() {
                    return Ok(());
                }
                let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
                let bytes = wide.len() * std::mem::size_of::<u16>();
                let mem = GlobalAlloc(GMEM_MOVEABLE, bytes).map_err(|e| e.message().to_string())?;
                let dst = GlobalLock(mem) as *mut u16;
                if dst.is_null() {
                    let _ = GlobalFree(Some(mem));
                    return Err("Mémoire presse-papiers indisponible.".into());
                }
                std::ptr::copy_nonoverlapping(wide.as_ptr(), dst, wide.len());
                let _ = GlobalUnlock(mem);
                if SetClipboardData(CF_UNICODETEXT, Some(HANDLE(mem.0))).is_err() {
                    let _ = GlobalFree(Some(mem));
                    return Err("Impossible d’écrire dans le presse-papiers.".into());
                }
                Ok(())
            })();
            let _ = CloseClipboard();
            result
        }
    }

    pub fn get_brightness() -> Result<u32, String> {
        let out = std::process::Command::new("powershell.exe")
            .args([
                "-NoProfile",
                "-WindowStyle",
                "Hidden",
                "-Command",
                "(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness | Select-Object -First 1).CurrentBrightness",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
        text.parse::<u32>().map_err(|_| "Cet écran ne permet pas de lire la luminosité logicielle.".into())
    }

    pub fn set_brightness(percent: u32) -> Result<u32, String> {
        let clamped = percent.min(100);
        let cmd = format!(
            "$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1; if (-not $m) {{ exit 1 }}; Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{{ Brightness = [byte]{clamped}; Timeout = [uint32]1 }} | Out-Null"
        );
        let out = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &cmd])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() {
            Ok(clamped)
        } else {
            Err("Cet écran ne prend pas en charge le réglage logiciel de luminosité (ex. écran fixe sans DDC/CI).".into())
        }
    }

    pub fn set_power_plan(mode: &str) -> Result<(), String> {
        let guid = super::power_plan_guid(mode).ok_or("Mode d’alimentation inconnu.")?;
        let out = std::process::Command::new("powercfg.exe")
            .args(["/setactive", guid])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() {
            Ok(())
        } else {
            Err("Windows n’a pas pu activer ce profil d’alimentation (profil absent sur ce PC).".into())
        }
    }

    pub fn snap_window(hwnd_val: isize, side: &str) -> Result<(), String> {
        let hwnd = HWND(hwnd_val as *mut _);
        // SAFETY : `hwnd` validé dans la liste blanche, `MONITORINFO` initialisé avec sa taille.
        unsafe {
            let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
            if !GetMonitorInfoW(monitor, &mut info).as_bool() {
                return Err("Impossible de lire les dimensions de l’écran.".into());
            }
            let r = info.rcWork;
            let w = r.right - r.left;
            let h = r.bottom - r.top;
            let (x, y, nw, nh) = match side {
                "left" => (r.left, r.top, w / 2, h),
                "right" => (r.left + w / 2, r.top, w - w / 2, h),
                "top" => (r.left, r.top, w, h / 2),
                "bottom" => (r.left, r.top + h / 2, w, h - h / 2),
                _ => return Err("Position de snap inconnue.".into()),
            };
            let _ = ShowWindow(hwnd, SW_RESTORE);
            SetWindowPos(hwnd, Some(HWND_TOP), x, y, nw, nh, SWP_NOZORDER).map_err(|e| e.message().to_string())?;
            let _ = SetForegroundWindow(hwnd);
            Ok(())
        }
    }

    /// Liste les sorties audio actives sur Windows via MMDevice / Win32 PowerShell.
    pub fn list_audio_outputs() -> Result<Vec<super::AudioOutput>, String> {
        let script = r#"
$ErrorActionPreference = 'SilentlyContinue'
if (Get-Module -ListAvailable -Name AudioDeviceCmdlets) {
  Import-Module AudioDeviceCmdlets
  Get-AudioDevice -List | Where-Object { $_.Type -eq 'Playback' } | ForEach-Object {
    [PSCustomObject]@{ id = $_.ID; name = $_.Name; active = [bool]$_.Default }
  } | ConvertTo-Json -Compress
} else {
  Get-CimInstance Win32_SoundDevice | Where-Object { $_.Status -eq 'OK' } | ForEach-Object -Begin { $i = 0 } -Process {
    $i++
    [PSCustomObject]@{ id = $_.DeviceID; name = $_.Name; active = ($i -eq 1) }
  } | ConvertTo-Json -Compress
}
"#;
        let out = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        let raw = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if raw.is_empty() {
            return Ok(Vec::new());
        }
        let val: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
        let items = match val {
            serde_json::Value::Array(arr) => arr,
            obj @ serde_json::Value::Object(_) => vec![obj],
            _ => Vec::new(),
        };
        Ok(items
            .into_iter()
            .filter_map(|v| {
                Some(super::AudioOutput {
                    id: v["id"].as_str()?.to_string(),
                    name: v["name"].as_str()?.to_string(),
                    active: v["active"].as_bool().unwrap_or(false),
                })
            })
            .collect())
    }

    pub fn set_audio_output(id: &str) -> Result<(), String> {
        let safe = id.replace('\'', "''");
        let script = format!(
            "if (Get-Module -ListAvailable -Name AudioDeviceCmdlets) {{ Import-Module AudioDeviceCmdlets; Set-AudioDevice -ID '{safe}' | Out-Null; exit 0 }} else {{ exit 2 }}"
        );
        let out = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() {
            Ok(())
        } else {
            // Repli utile : ouvre directement les réglages son de Windows si le module AudioDeviceCmdlets n'est pas installé.
            let _ = crate::power::open_setting("sound");
            Err("Module AudioDeviceCmdlets absent : les réglages du son Windows ont été ouverts.".into())
        }
    }

    /// Raccourcis globaux Windows natifs : Alt+Espace (palette) et Alt+Maj+V (voix).
    pub fn spawn_global_hotkeys(app: tauri::AppHandle) {
        use tauri::{Emitter, Manager};
        use windows::Win32::UI::{
            Input::KeyboardAndMouse::{RegisterHotKey, MOD_ALT, MOD_NOREPEAT, MOD_SHIFT},
            WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY},
        };
        std::thread::spawn(move || {
            const ID_PALETTE: i32 = 1;
            const ID_VOICE: i32 = 2;
            const VK_SPACE: u32 = 0x20;
            const VK_V: u32 = 0x56;
            // SAFETY : thread dédié à sa propre boucle de messages Win32.
            unsafe {
                let _ = RegisterHotKey(None, ID_PALETTE, MOD_ALT | MOD_NOREPEAT, VK_SPACE);
                let _ = RegisterHotKey(None, ID_VOICE, MOD_ALT | MOD_SHIFT | MOD_NOREPEAT, VK_V);
                let mut msg = MSG::default();
                while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                    // Pendant un jeu, ces touches ne doivent pas faire surgir l'app par-dessus.
                    let playing = || app.state::<crate::Found>().0.lock().is_ok_and(|games| crate::ai::playing(&games));
                    if msg.message == WM_HOTKEY && !playing() {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.unminimize();
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                        match msg.wParam.0 as i32 {
                            ID_PALETTE => {
                                let _ = app.emit("everdock:palette", ());
                            }
                            ID_VOICE => {
                                let _ = app.emit("everdock:voice", ());
                            }
                            _ => {}
                        }
                    }
                }
            }
        });
    }
}

#[cfg(not(windows))]
mod win {
    use super::WindowInfo;
    pub fn list_windows(_: isize) -> Vec<WindowInfo> { Vec::new() }
    pub fn control_window(_: isize, _: &str) -> Result<(), String> { Err("Windows requis".into()) }
    pub fn show_desktop() -> Result<(), String> { Err("Windows requis".into()) }
    pub fn take_screenshot() -> Result<(), String> { Err("Windows requis".into()) }
    pub fn get_clipboard() -> Result<String, String> { Err("Windows requis".into()) }
    pub fn set_clipboard(_: &str) -> Result<(), String> { Err("Windows requis".into()) }
    pub fn get_brightness() -> Result<u32, String> { Err("Windows requis".into()) }
    pub fn set_brightness(_: u32) -> Result<u32, String> { Err("Windows requis".into()) }
    pub fn set_power_plan(_: &str) -> Result<(), String> { Err("Windows requis".into()) }
    pub fn snap_window(_: isize, _: &str) -> Result<(), String> { Err("Windows requis".into()) }
    pub fn list_audio_outputs() -> Result<Vec<super::AudioOutput>, String> { Ok(Vec::new()) }
    pub fn set_audio_output(_: &str) -> Result<(), String> { Err("Windows requis".into()) }
    pub fn spawn_global_hotkeys(_: tauri::AppHandle) {}
}

pub use win::{
    control_window, get_brightness, get_clipboard, list_audio_outputs, list_windows, set_audio_output, set_brightness, set_clipboard, set_power_plan,
    show_desktop, snap_window, spawn_global_hotkeys, take_screenshot,
};

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn protects_critical_windows_processes() {
        assert!(is_protected("explorer.exe"));
        assert!(is_protected("LSASS"));
        assert!(is_protected("everdock.exe"));
        assert!(!is_protected("notepad.exe"));
        assert!(!is_protected("spotify"));
    }

    #[test]
    fn finds_files_case_and_accent_insensitively() {
        let dir = tempdir().unwrap();
        let sub = dir.path().join("Factures");
        fs::create_dir(&sub).unwrap();
        fs::write(sub.join("Facture_Électricité_2026.pdf"), b"pdf").unwrap();
        fs::write(dir.path().join("notes.txt"), b"hello").unwrap();

        let hits = find_files(&[dir.path().to_path_buf()], "electricite facture");
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].name, "Facture_Électricité_2026.pdf");
        assert!(find_files(&[dir.path().to_path_buf()], "inexistant").is_empty());
    }

    #[test]
    fn maps_only_whitelisted_power_plans() {
        assert!(power_plan_guid("saver").is_some());
        assert!(power_plan_guid("balanced").is_some());
        assert!(power_plan_guid("high").is_some());
        assert!(power_plan_guid("custom;whoami").is_none());
    }
}
