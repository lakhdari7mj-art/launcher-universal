//! Ce qui s'allume et s'éteint d'un clic : son, micro, Wi-Fi, Bluetooth, mode sombre, veille.

use serde::Serialize;

/// `None` : ce PC n'a pas cet élément, ou Windows ne laisse pas le lire.
#[derive(Debug, Default, Serialize)]
pub struct Switches {
    sound: Option<bool>,
    mic: Option<bool>,
    wifi: Option<bool>,
    bluetooth: Option<bool>,
    dark: Option<bool>,
    awake: Option<bool>,
}

/// Garde le PC allumé tant qu'elle existe. Windows l'oublie de lui-même si l'app se ferme.
#[derive(Default)]
pub struct Awake(Option<isize>);

#[cfg(windows)]
mod desktop {
    use super::{Awake, Switches};
    use crate::{com, media};
    use windows::{
        core::{w, Error, Result, HSTRING, PWSTR},
        Devices::Radios::{Radio, RadioAccessStatus, RadioKind, RadioState},
        Win32::{
            Foundation::{CloseHandle, E_ACCESSDENIED, HANDLE, LPARAM, WPARAM},
            System::{
                Power::{PowerCreateRequest, PowerRequestDisplayRequired, PowerRequestSystemRequired, PowerSetRequest},
                Threading::{POWER_REQUEST_CONTEXT_SIMPLE_STRING, REASON_CONTEXT, REASON_CONTEXT_0},
            },
            UI::WindowsAndMessaging::{SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE},
        },
    };
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};

    const THEME: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize";
    const APPS: &str = "AppsUseLightTheme";
    const SYSTEM: &str = "SystemUsesLightTheme";

    fn radios(kind: RadioKind) -> Result<Vec<Radio>> {
        Ok(Radio::GetRadiosAsync()?.join()?.into_iter().filter(|r| r.Kind().is_ok_and(|k| k == kind)).collect())
    }

    fn radio(kind: RadioKind) -> Option<bool> {
        let all = radios(kind).ok()?;
        (!all.is_empty()).then(|| all.iter().any(|r| r.State().is_ok_and(|s| s == RadioState::On)))
    }

    fn set_radio(kind: RadioKind, on: bool) -> std::result::Result<(), String> {
        com::media(move || {
            let allowed = |status| if status == RadioAccessStatus::Allowed { Ok(()) } else { Err(Error::from_hresult(E_ACCESSDENIED)) };
            allowed(Radio::RequestAccessAsync()?.join()?)?;
            for radio in radios(kind)? {
                allowed(radio.SetStateAsync(if on { RadioState::On } else { RadioState::Off })?.join()?)?;
            }
            Ok(())
        })
    }

    fn dark() -> Option<bool> {
        let light: u32 = RegKey::predef(HKEY_CURRENT_USER).open_subkey(THEME).ok()?.get_value(APPS).ok()?;
        Some(light == 0)
    }

    fn set_dark(on: bool) -> std::result::Result<(), String> {
        let (key, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(THEME).map_err(|e| e.to_string())?;
        let light = u32::from(!on);
        key.set_value(APPS, &light).and_then(|_| key.set_value(SYSTEM, &light)).map_err(|e| e.to_string())?;
        // SAFETY : un texte constant. Les fenêtres ouvertes relisent le thème, celles qui ne répondent pas sont sautées.
        unsafe { SendMessageTimeoutW(HWND_BROADCAST, WM_SETTINGCHANGE, WPARAM(0), LPARAM(w!("ImmersiveColorSet").as_ptr() as isize), SMTO_ABORTIFHUNG, 200, None) };
        Ok(())
    }

    impl Awake {
        fn set(&mut self, on: bool) -> std::result::Result<(), String> {
            // SAFETY : la demande est créée ici et fermée une seule fois. Windows copie le texte.
            unsafe {
                match (on, self.0) {
                    (true, None) => {
                        let reason = HSTRING::from("Desktop Launcher garde le PC allumé");
                        let context =
                            REASON_CONTEXT { Version: 0, Flags: POWER_REQUEST_CONTEXT_SIMPLE_STRING, Reason: REASON_CONTEXT_0 { SimpleReasonString: PWSTR(reason.as_ptr() as *mut _) } };
                        let request = PowerCreateRequest(&context).map_err(|e| e.message().to_string())?;
                        if let Err(e) = PowerSetRequest(request, PowerRequestSystemRequired).and_then(|_| PowerSetRequest(request, PowerRequestDisplayRequired)) {
                            let _ = CloseHandle(request);
                            return Err(e.message().to_string());
                        }
                        self.0 = Some(request.0 as isize);
                    }
                    (false, Some(request)) => {
                        self.0 = None;
                        CloseHandle(HANDLE(request as *mut _)).map_err(|e| e.message().to_string())?;
                    }
                    _ => {}
                }
            }
            Ok(())
        }
    }

    pub fn read(awake: &Awake) -> std::result::Result<Switches, String> {
        let mut switches = com::media(|| {
            Ok(Switches { sound: media::sounding(false), mic: media::sounding(true), wifi: radio(RadioKind::WiFi), bluetooth: radio(RadioKind::Bluetooth), ..Default::default() })
        })?;
        switches.dark = Some(dark().unwrap_or(false));
        switches.awake = Some(awake.0.is_some());
        Ok(switches)
    }

    pub fn set(name: &str, on: bool, awake: &mut Awake) -> std::result::Result<(), String> {
        match name {
            "sound" => media::mute(false, !on),
            "mic" => media::mute(true, !on),
            "wifi" => set_radio(RadioKind::WiFi, on),
            "bluetooth" => set_radio(RadioKind::Bluetooth, on),
            "dark" => set_dark(on),
            "awake" => awake.set(on),
            _ => Err("Commande inconnue".into()),
        }
    }
}
#[cfg(windows)]
pub use desktop::{read, set};

#[cfg(not(windows))]
pub fn read(awake: &Awake) -> Result<Switches, String> {
    Ok(Switches { awake: Some(awake.0.is_some()), ..Default::default() })
}
#[cfg(not(windows))]
pub fn set(_: &str, _: bool, _: &mut Awake) -> Result<(), String> {
    Err("Cette commande demande Windows".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_every_switch() {
        println!("commandes : {:?}", read(&Awake::default()).unwrap());
    }

    /// L'app relit tout cela toutes les quelques secondes, pendant des heures.
    #[test]
    fn reads_again_and_again() {
        for _ in 0..40 {
            read(&Awake::default()).unwrap();
            crate::media::now().unwrap();
        }
    }

    #[test]
    #[cfg(windows)]
    fn keeps_awake_then_lets_go() {
        let mut awake = Awake::default();
        for on in [true, true, false, false] {
            set("awake", on, &mut awake).unwrap();
            assert_eq!(read(&awake).unwrap().awake, Some(on));
        }
        assert!(set("autre", true, &mut awake).is_err());
    }

    #[test]
    #[cfg(windows)]
    #[ignore = "change le thème de Windows, puis le remet"]
    fn changes_the_theme_and_back() {
        let mut awake = Awake::default();
        let before = read(&awake).unwrap().dark.unwrap();
        set("dark", !before, &mut awake).unwrap();
        assert_eq!(read(&awake).unwrap().dark, Some(!before));
        set("dark", before, &mut awake).unwrap();
    }
}
