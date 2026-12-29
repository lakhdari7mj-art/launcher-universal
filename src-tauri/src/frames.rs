//! Les images par seconde du jeu en cours. Windows annonce lui-même chaque image envoyée à l'écran,
//! et l'app les compte : rien n'entre dans le jeu, donc rien ne gêne son anti-triche.
//! Seuls DirectX 9 à 12 l'annoncent ainsi. Un jeu Vulkan ou OpenGL n'a pas de mesure.

use serde::Serialize;
use std::collections::VecDeque;

/// Windows compte en dixièmes de microseconde.
const SECOND: i64 = 10_000_000;
/// De quoi calculer le bas de la courbe.
const KEPT: i64 = 30 * SECOND;
/// Sous ce nombre d'images, le « 1 % le plus lent » ne veut rien dire.
const ENOUGH: usize = 300;

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Frames {
    fps: u32,
    /// Le rythme pendant le 1 % d'images les plus lentes.
    low: Option<u32>,
}

/// Où en est la mesure, pour la page.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum Reading {
    /// Windows réserve cette mesure aux comptes du groupe « Utilisateurs du journal de performances ».
    Denied,
    /// Pas encore d'image, ou un jeu qui ne les annonce pas.
    Waiting,
    On(Frames),
}

/// `times` : l'heure de chaque image, de la plus ancienne à la plus récente.
#[cfg_attr(not(windows), allow(dead_code))]
fn measure(times: &VecDeque<i64>) -> Option<Frames> {
    let last = *times.back()?;
    let recent = times.iter().rev().take_while(|t| last - **t <= SECOND).count();
    let first = times[times.len() - recent];
    if recent < 2 || last == first {
        return None;
    }
    let rate = |count: usize, time: i64| (count as f64 * SECOND as f64 / time as f64).round() as u32;
    let low = (times.len() >= ENOUGH).then(|| {
        let mut gaps: Vec<i64> = times.iter().zip(times.iter().skip(1)).map(|(a, b)| b - a).collect();
        gaps.sort_unstable_by(|a, b| b.cmp(a));
        gaps.truncate((gaps.len() / 100).max(1));
        rate(gaps.len(), gaps.iter().sum::<i64>().max(1))
    });
    Some(Frames { fps: rate(recent - 1, last - first), low })
}

#[cfg_attr(not(windows), allow(dead_code))]
fn keep(times: &mut VecDeque<i64>, now: i64) {
    times.push_back(now);
    while times.front().is_some_and(|t| now - t > KEPT) {
        times.pop_front();
    }
}

#[cfg(windows)]
mod system {
    use super::{keep, measure, Reading};
    use std::collections::VecDeque;
    use std::sync::{Mutex, MutexGuard};
    use std::time::{Duration, Instant};
    use windows::core::{GUID, PCWSTR, PWSTR};
    use windows::Win32::Foundation::{ERROR_ACCESS_DENIED, ERROR_SUCCESS};
    use windows::Win32::System::Diagnostics::Etw::{
        CloseTrace, ControlTraceW, EnableTraceEx2, OpenTraceW, ProcessTrace, StartTraceW, CONTROLTRACE_HANDLE, ENABLE_TRACE_PARAMETERS,
        ENABLE_TRACE_PARAMETERS_VERSION_2, EVENT_CONTROL_CODE_ENABLE_PROVIDER, EVENT_FILTER_DESCRIPTOR, EVENT_FILTER_TYPE_PID, EVENT_RECORD, EVENT_TRACE_CONTROL_STOP,
        EVENT_TRACE_LOGFILEW, EVENT_TRACE_PROPERTIES, EVENT_TRACE_REAL_TIME_MODE, PROCESSTRACE_HANDLE, PROCESS_TRACE_MODE_EVENT_RECORD, PROCESS_TRACE_MODE_REAL_TIME,
        TRACE_LEVEL_INFORMATION, WNODE_FLAG_TRACED_GUID,
    };
    use windows::Win32::System::SystemInformation::GetSystemTimeAsFileTime;

    const DXGI: GUID = GUID::from_u128(0xca11c036_0102_4a2d_a6ad_f03cfed5d3c9);
    const D3D9: GUID = GUID::from_u128(0x783aca0a_790e_4d7f_8451_aa850511c6b9);
    /// Le début de chaque envoi d'image : `Present`, puis `PresentMultiplaneOverlay`.
    const DXGI_PRESENTS: [u16; 2] = [42, 55];
    const D3D9_PRESENT: u16 = 1;
    /// Windows n'accepte pas plus de programmes dans un filtre.
    const MOST: usize = 8;
    const NAME: &str = "EverdockImages";
    /// Plus personne ne regarde : la mesure s'arrête.
    const UNUSED: Duration = Duration::from_secs(12);
    const SILENT: i64 = 3 * super::SECOND;
    const NAME_ROOM: usize = 64;

    #[repr(C)]
    struct Properties {
        base: EVENT_TRACE_PROPERTIES,
        name: [u16; NAME_ROOM],
    }

    fn properties() -> Properties {
        // SAFETY : des nombres et des adresses vides, tous valables à zéro.
        let mut all: Properties = unsafe { std::mem::zeroed() };
        all.base.Wnode.BufferSize = size_of::<Properties>() as u32;
        all.base.Wnode.Flags = WNODE_FLAG_TRACED_GUID;
        // L'heure du système, en dixièmes de microseconde.
        all.base.Wnode.ClientContext = 2;
        all.base.LogFileMode = EVENT_TRACE_REAL_TIME_MODE;
        all.base.BufferSize = 64;
        all.base.MinimumBuffers = 4;
        all.base.MaximumBuffers = 16;
        all.base.FlushTimer = 1;
        all.base.LoggerNameOffset = std::mem::offset_of!(Properties, name) as u32;
        all
    }

    fn name() -> Vec<u16> {
        NAME.encode_utf16().chain([0]).collect()
    }

    /// Notre mesure seulement, reconnue à son nom.
    fn stop() {
        let mut all = properties();
        // SAFETY : la mémoire vit pendant l'appel. Sans mesure à ce nom, Windows répond une erreur sans effet.
        let _ = unsafe { ControlTraceW(CONTROLTRACE_HANDLE::default(), PCWSTR(name().as_ptr()), &mut all.base, EVENT_TRACE_CONTROL_STOP) };
    }

    struct Meter {
        /// Les programmes mesurés. Vide : à l'arrêt.
        programs: Vec<u32>,
        asked: Option<Instant>,
        times: VecDeque<i64>,
    }
    static METER: Mutex<Meter> = Mutex::new(Meter { programs: Vec::new(), asked: None, times: VecDeque::new() });

    fn meter() -> MutexGuard<'static, Meter> {
        METER.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Appelée par Windows pour chaque annonce, sur le fil de lecture.
    unsafe extern "system" fn heard(event: *mut EVENT_RECORD) {
        // SAFETY : Windows donne une annonce valable pendant l'appel.
        let head = unsafe { &(*event).EventHeader };
        let id = head.EventDescriptor.Id;
        let image = (head.ProviderId == DXGI && DXGI_PRESENTS.contains(&id)) || (head.ProviderId == D3D9 && id == D3D9_PRESENT);
        if !image {
            return;
        }
        let mut meter = meter();
        if meter.programs.contains(&head.ProcessId) {
            keep(&mut meter.times, head.TimeStamp);
        }
    }

    /// Demande à Windows les annonces de ces programmes, et d'eux seuls.
    fn start(programs: &[u32]) -> Result<(), Reading> {
        // Restée ouverte si l'app s'est arrêtée brusquement.
        stop();
        let mut session = CONTROLTRACE_HANDLE::default();
        let mut all = properties();
        let title = name();
        // SAFETY : la mémoire vit pendant l'appel.
        let answer = unsafe { StartTraceW(&mut session, PCWSTR(title.as_ptr()), &mut all.base) };
        if answer == ERROR_ACCESS_DENIED {
            return Err(Reading::Denied);
        }
        if answer != ERROR_SUCCESS {
            return Err(Reading::Waiting);
        }
        let mut filter = EVENT_FILTER_DESCRIPTOR { Ptr: programs.as_ptr() as u64, Size: size_of_val(programs) as u32, Type: EVENT_FILTER_TYPE_PID };
        let wanted = ENABLE_TRACE_PARAMETERS { Version: ENABLE_TRACE_PARAMETERS_VERSION_2, EnableFilterDesc: &mut filter, FilterDescCount: 1, ..Default::default() };
        for provider in [DXGI, D3D9] {
            // 2 : les envois d'images, sans le reste de DirectX.
            // SAFETY : le filtre et la liste des programmes vivent pendant l'appel.
            let answer = unsafe { EnableTraceEx2(session, &provider, EVENT_CONTROL_CODE_ENABLE_PROVIDER.0, TRACE_LEVEL_INFORMATION as u8, 2, 0, 0, Some(&wanted)) };
            if answer != ERROR_SUCCESS {
                stop();
                return Err(if answer == ERROR_ACCESS_DENIED { Reading::Denied } else { Reading::Waiting });
            }
        }
        std::thread::spawn(listen);
        std::thread::spawn(|| loop {
            std::thread::sleep(Duration::from_secs(3));
            let mut meter = meter();
            if meter.programs.is_empty() {
                return;
            }
            if meter.asked.is_none_or(|t| t.elapsed() > UNUSED) {
                meter.programs.clear();
                meter.times.clear();
                drop(meter);
                stop();
                return;
            }
        });
        Ok(())
    }

    /// Rend la main quand la mesure est arrêtée.
    fn listen() {
        let mut title = name();
        // SAFETY : des nombres et des adresses vides, puis nos valeurs. Le nom vit jusqu'à la fin de la lecture.
        unsafe {
            let mut log: EVENT_TRACE_LOGFILEW = std::mem::zeroed();
            log.LoggerName = PWSTR(title.as_mut_ptr());
            log.Anonymous1.ProcessTraceMode = PROCESS_TRACE_MODE_REAL_TIME | PROCESS_TRACE_MODE_EVENT_RECORD;
            log.Anonymous2.EventRecordCallback = Some(heard);
            let trace: PROCESSTRACE_HANDLE = OpenTraceW(&mut log);
            if trace.Value != u64::MAX {
                let _ = ProcessTrace(&[trace], None, None);
                let _ = CloseTrace(trace);
            }
        }
    }

    pub fn read(programs: &[u32]) -> Reading {
        let mut wanted: Vec<u32> = programs.to_vec();
        wanted.sort_unstable();
        wanted.truncate(MOST);
        if wanted.is_empty() {
            return Reading::Waiting;
        }
        let mut current = meter();
        current.asked = Some(Instant::now());
        if current.programs != wanted {
            let running = !current.programs.is_empty();
            current.times.clear();
            current.programs.clear();
            drop(current);
            if running {
                // Le gardien d'avant voit une liste vide et s'en va.
                stop();
                std::thread::sleep(Duration::from_millis(50));
            }
            // La liste d'abord : les premières annonces arrivent aussitôt.
            meter().programs = wanted.clone();
            if let Err(refused) = start(&wanted) {
                meter().programs.clear();
                return refused;
            }
            return Reading::Waiting;
        }
        // SAFETY : une simple lecture de l'heure.
        let now = unsafe { GetSystemTimeAsFileTime() };
        let now = ((now.dwHighDateTime as i64) << 32) | now.dwLowDateTime as i64;
        if current.times.back().is_none_or(|last| now - last > SILENT) {
            return Reading::Waiting;
        }
        measure(&current.times).map_or(Reading::Waiting, Reading::On)
    }

    /// Vrai si Windows laisse ce compte mesurer. Ne touche pas à une mesure en cours.
    pub fn allowed() -> bool {
        if !meter().programs.is_empty() {
            return true;
        }
        let title: Vec<u16> = "EverdockEssai\0".encode_utf16().collect();
        let mut session = CONTROLTRACE_HANDLE::default();
        let mut all = properties();
        // SAFETY : la mémoire vit pendant les deux appels. L'essai est arrêté aussitôt.
        unsafe {
            let answer = StartTraceW(&mut session, PCWSTR(title.as_ptr()), &mut all.base);
            let _ = ControlTraceW(CONTROLTRACE_HANDLE::default(), PCWSTR(title.as_ptr()), &mut properties().base, EVENT_TRACE_CONTROL_STOP);
            answer != ERROR_ACCESS_DENIED
        }
    }

    /// Ajoute ce compte au groupe de Windows prévu pour ces mesures. Windows demande l'accord de la personne.
    /// Il faut ensuite fermer puis rouvrir la session Windows.
    pub fn ask() -> Result<(), String> {
        use std::os::windows::process::CommandExt;
        use windows::Win32::UI::{Shell::{ShellExecuteExW, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW}, WindowsAndMessaging::SW_HIDE};
        use windows::Win32::{Foundation::CloseHandle, System::Threading::{GetExitCodeProcess, WaitForSingleObject}};
        const NO_WINDOW: u32 = 0x0800_0000;
        let system = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
        let me = std::process::Command::new(format!("{system}\\System32\\whoami.exe")).args(["/user", "/fo", "csv", "/nh"]).creation_flags(NO_WINDOW).output().map_err(|e| e.to_string())?;
        // Le numéro du compte, lu avant la demande : l'accord peut venir d'un autre compte.
        let text = String::from_utf8_lossy(&me.stdout);
        let account = text.trim().rsplit(',').next().unwrap_or_default().trim_matches('"');
        if !account.starts_with("S-1-5-21-") && !account.starts_with("S-1-12-1-") || account.chars().any(|c| !c.is_ascii_digit() && c != '-' && c != 'S') {
            return Err("Compte Windows introuvable".into());
        }
        // S-1-5-32-559 : « Utilisateurs du journal de performances », quel que soit la langue.
        let order = format!("-NoProfile -NonInteractive -Command \"try {{ Add-LocalGroupMember -SID S-1-5-32-559 -Member {account} -ErrorAction Stop }} catch [Microsoft.PowerShell.Commands.MemberExistsException] {{ }} catch {{ exit 1 }}\"");
        let program: Vec<u16> = format!("{system}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe").encode_utf16().chain([0]).collect();
        let order: Vec<u16> = order.encode_utf16().chain([0]).collect();
        let verb: Vec<u16> = "runas\0".encode_utf16().collect();
        crate::com::shell(move || {
            let mut info = SHELLEXECUTEINFOW {
                cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
                fMask: SEE_MASK_NOCLOSEPROCESS,
                lpVerb: PCWSTR(verb.as_ptr()),
                lpFile: PCWSTR(program.as_ptr()),
                lpParameters: PCWSTR(order.as_ptr()),
                nShow: SW_HIDE.0,
                ..Default::default()
            };
            // SAFETY : les textes vivent pendant l'appel, et le programme lancé est rendu à la fin.
            unsafe {
                ShellExecuteExW(&mut info)?;
                WaitForSingleObject(info.hProcess, 60_000);
                let mut code = 1;
                let _ = GetExitCodeProcess(info.hProcess, &mut code);
                let _ = CloseHandle(info.hProcess);
                Ok(code)
            }
        })
        .and_then(|code| if code == 0 { Ok(()) } else { Err("Windows n’a pas pu donner cet accord".into()) })
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        use windows::core::Interface;
        use windows::Win32::Foundation::{HMODULE, HWND};
        use windows::Win32::Graphics::Direct3D::D3D_DRIVER_TYPE_WARP;
        use windows::Win32::Graphics::Direct3D11::{D3D11CreateDeviceAndSwapChain, D3D11_SDK_VERSION};
        use windows::Win32::Graphics::Dxgi::{Common::DXGI_FORMAT_R8G8B8A8_UNORM, IDXGISwapChain, DXGI_PRESENT, DXGI_SWAP_CHAIN_DESC, DXGI_USAGE_RENDER_TARGET_OUTPUT};
        use windows::Win32::UI::WindowsAndMessaging::{CreateWindowExW, WINDOW_EX_STYLE, WS_POPUP};

        /// Une vraie fenêtre DirectX qui envoie 50 images par seconde, mesurée comme un jeu.
        #[test]
        #[ignore = "demande le droit de mesurer"]
        fn counts_the_images_of_a_real_window() {
            assert!(allowed());
            let chain: IDXGISwapChain = unsafe {
                let class: Vec<u16> = "STATIC\0".encode_utf16().collect();
                let window: HWND = CreateWindowExW(WINDOW_EX_STYLE(0), PCWSTR(class.as_ptr()), None, WS_POPUP, 0, 0, 64, 64, None, None, None, None).unwrap();
                let mut about = DXGI_SWAP_CHAIN_DESC { BufferCount: 1, OutputWindow: window, Windowed: true.into(), BufferUsage: DXGI_USAGE_RENDER_TARGET_OUTPUT, ..Default::default() };
                about.BufferDesc.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
                about.SampleDesc.Count = 1;
                let mut chain = None;
                D3D11CreateDeviceAndSwapChain(None, D3D_DRIVER_TYPE_WARP, HMODULE::default(), Default::default(), None, D3D11_SDK_VERSION, Some(&about), Some(&mut chain), None, None, None).unwrap();
                chain.unwrap()
            };
            assert!(!chain.as_raw().is_null());
            let me = [std::process::id()];
            let (begun, mut best) = (Instant::now(), Reading::Waiting);
            let mut asked = 0;
            while begun.elapsed() < Duration::from_secs(9) {
                let _ = unsafe { chain.Present(0, DXGI_PRESENT(0)) };
                std::thread::sleep(Duration::from_millis(20));
                if begun.elapsed().as_secs() >= asked {
                    asked += 1;
                    best = read(&me);
                    println!("{best:?}");
                }
            }
            let Reading::On(frames) = best else { panic!("aucune image comptée") };
            assert!((25..=55).contains(&frames.fps), "{frames:?}");
        }
    }
}
#[cfg(windows)]
pub use system::{allowed, ask, read};

#[cfg(not(windows))]
pub fn read(_: &[u32]) -> Reading {
    Reading::Waiting
}
#[cfg(not(windows))]
pub fn allowed() -> bool {
    false
}
#[cfg(not(windows))]
pub fn ask() -> Result<(), String> {
    Err("Windows requis".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn measures_the_last_second_and_the_slowest_images() {
        let mut times = VecDeque::new();
        assert_eq!(measure(&times), None);
        // 40 secondes à 100 images par seconde, avec une image de 50 ms toutes les 200.
        let mut now = 0;
        for i in 0..4000 {
            now += if i % 200 == 199 { SECOND / 20 } else { SECOND / 100 };
            keep(&mut times, now);
        }
        assert!(times.back().unwrap() - times.front().unwrap() <= KEPT);
        let frames = measure(&times).unwrap();
        assert!((94..=100).contains(&frames.fps), "{frames:?}");
        // Le 1 % le plus lent : pour moitié des images de 50 ms, pour moitié de 10 ms.
        assert!((30..=40).contains(&frames.low.unwrap()), "{frames:?}");
        let few: VecDeque<i64> = (0..60).map(|i| i * SECOND / 60).collect();
        assert_eq!(measure(&few), Some(Frames { fps: 60, low: None }));
    }
}
