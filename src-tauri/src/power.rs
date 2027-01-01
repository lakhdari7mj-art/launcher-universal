//! Verrouiller, mettre en veille, redémarrer, éteindre, et les réglages de Windows les plus utiles.

/// Réglages que l'interface peut ouvrir.
const SETTINGS: &[(&str, &str)] = &[
    ("sound", "ms-settings:sound"),
    ("display", "ms-settings:display"),
    ("bluetooth", "ms-settings:bluetooth"),
    ("update", "ms-settings:windowsupdate"),
    ("tasks", "taskmgr.exe"),
    ("storage", "ms-settings:storagesense"),
];

pub fn open_setting(name: &str) -> Result<(), String> {
    let (_, target) = SETTINGS.iter().find(|(n, _)| *n == name).ok_or("Réglage inconnu")?;
    crate::shortcuts::start(target, None)
}

#[cfg(windows)]
pub fn act(action: &str) -> Result<(), String> {
    use windows::Win32::System::Shutdown::LockWorkStation;
    match action {
        // SAFETY : aucun argument.
        "lock" => unsafe { LockWorkStation() }.map_err(|e| e.message().to_string()),
        "sleep" => sleep().map_err(|e| e.message().to_string()),
        // Sans /f : Windows prévient si un travail n'est pas enregistré.
        "restart" => shutdown("/r"),
        "off" => shutdown("/s"),
        _ => Err("Action inconnue".into()),
    }
}

#[cfg(windows)]
fn shutdown(how: &str) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    // Un délai au-dessus de zéro forcerait la fermeture des apps.
    let output = std::process::Command::new("shutdown.exe").args([how, "/t", "0"]).creation_flags(CREATE_NO_WINDOW).output().map_err(|e| e.to_string())?;
    if output.status.success() { Ok(()) } else { Err(format!("Windows a refusé (code {})", output.status.code().unwrap_or(-1))) }
}

#[cfg(windows)]
fn sleep() -> windows::core::Result<()> {
    use windows::{
        core::Error,
        Win32::{
            Foundation::{CloseHandle, HANDLE},
            Security::{AdjustTokenPrivileges, LookupPrivilegeValueW, LUID_AND_ATTRIBUTES, SE_PRIVILEGE_ENABLED, SE_SHUTDOWN_NAME, TOKEN_ADJUST_PRIVILEGES, TOKEN_PRIVILEGES, TOKEN_QUERY},
            System::{
                Power::SetSuspendState,
                Threading::{GetCurrentProcess, OpenProcessToken},
            },
        },
    };
    // SAFETY : le jeton ouvert est refermé, et la structure donnée contient bien un seul droit.
    unsafe {
        let mut token = HANDLE::default();
        OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &mut token)?;
        let mut right = TOKEN_PRIVILEGES { PrivilegeCount: 1, Privileges: [LUID_AND_ATTRIBUTES { Attributes: SE_PRIVILEGE_ENABLED, ..Default::default() }] };
        let allowed = LookupPrivilegeValueW(None, SE_SHUTDOWN_NAME, &mut right.Privileges[0].Luid).and_then(|_| AdjustTokenPrivileges(token, false, Some(&right), 0, None, None));
        let _ = CloseHandle(token);
        allowed?;
        if SetSuspendState(false, false, false) { Ok(()) } else { Err(Error::from_thread()) }
    }
}

#[cfg(not(windows))]
pub fn act(_: &str) -> Result<(), String> {
    Err("Cette action demande Windows".into())
}
