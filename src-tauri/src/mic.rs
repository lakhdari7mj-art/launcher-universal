//! Le micro : coupé ou non, et l'app qui l'écoute. Windows le note lui-même pour ses réglages de confidentialité.

use serde::Serialize;

#[derive(Debug, Default, Serialize)]
pub struct Mic {
    /// `None` : pas de micro.
    on: Option<bool>,
    /// L'app qui l'écoute en ce moment.
    user: Option<String>,
}

/// « C:#Program Files#Appel#Appel.exe » donne « Appel », « Editeur.Appel_8wekyb3d8bbwe » aussi.
#[cfg_attr(not(windows), allow(dead_code))]
fn app_name(key: &str) -> String {
    let last = key.rsplit('#').next().unwrap_or(key);
    if let Some(program) = last.strip_suffix(".exe").or_else(|| last.strip_suffix(".EXE")) {
        return program.to_string();
    }
    let package = last.split('_').next().unwrap_or(last);
    package.rsplit('.').next().unwrap_or(package).to_string()
}

#[cfg(windows)]
pub fn read() -> Mic {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    const STORE: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone";
    // Une heure de fin à zéro : l'écoute dure encore.
    let listening = |folder: &RegKey| {
        folder.enum_keys().flatten().find(|name| {
            let Ok(key) = folder.open_subkey(name) else { return false };
            key.get_value::<u64, _>("LastUsedTimeStop").is_ok_and(|t| t == 0) && key.get_value::<u64, _>("LastUsedTimeStart").is_ok_and(|t| t != 0)
        })
    };
    let store = RegKey::predef(HKEY_CURRENT_USER).open_subkey(STORE).ok();
    let programs = store.as_ref().and_then(|s| s.open_subkey("NonPackaged").ok());
    let user = store.as_ref().and_then(listening).or_else(|| programs.as_ref().and_then(listening)).map(|k| app_name(&k));
    Mic { on: crate::media::sounding(true), user }
}

#[cfg(not(windows))]
pub fn read() -> Mic {
    Mic::default()
}

#[cfg(test)]
mod tests {
    #[test]
    fn names_the_app_that_listens() {
        assert_eq!(super::app_name("C:#Program Files#Appel#Appel.exe"), "Appel");
        assert_eq!(super::app_name("Editeur.Appel_8wekyb3d8bbwe"), "Appel");
    }
}
