//! Alertes de promo. Rien ne reste ouvert : Windows lance l'app quelques secondes, sans fenêtre, puis elle se ferme.

use crate::wishlist::Wish;
use std::path::Path;

/// Argument donné par Windows pour vérifier les prix sans ouvrir la fenêtre.
pub const CHECK: &str = "--verifier-souhaits";
/// Windows appelle l'app toutes les deux heures. Entre deux vraies vérifications, elle se ferme aussitôt.
pub const CHECK_EVERY: i64 = 6 * 3600;
/// Au-delà, une seule notification résume le tout.
const MAX_TOASTS: usize = 3;
/// Le premier nom de l'app, gardé : une tâche déjà créée doit pouvoir être retirée.
const TASK: &str = "Desktop Launcher - souhaits";
const STORE: &str = "https://store.steampowered.com/wishlist/";

fn escape(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

fn euros(price: f64) -> String {
    format!("{price:.2} €").replace('.', ",")
}

/// Un clic ouvre la page du jeu dans le navigateur, même si l'app est fermée.
fn toast(title: &str, text: &str, url: &str) -> String {
    format!(
        r#"<toast activationType="protocol" launch="{}"><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual></toast>"#,
        escape(url),
        escape(title),
        escape(text)
    )
}

fn messages(news: &[&Wish]) -> Vec<String> {
    if news.len() > MAX_TOASTS {
        let names: Vec<&str> = news.iter().take(MAX_TOASTS).map(|w| w.name.as_str()).collect();
        return vec![toast(&format!("{} jeux de ta liste au bon prix", news.len()), &format!("{} et d'autres", names.join(", ")), STORE)];
    }
    news.iter()
        .map(|w| {
            let price = w.price.unwrap_or(0.0);
            let text = match (w.percent, w.target) {
                (0, _) => format!("{} sur Steam", euros(price)),
                (percent, Some(target)) => format!("{} sur Steam (-{percent} %). Tu attendais {}.", euros(price), euros(target)),
                (percent, None) => format!("{} sur Steam (-{percent} %)", euros(price)),
            };
            toast(&w.name, &text, &w.url)
        })
        .collect()
}

pub fn announce(news: &[&Wish], folder: &Path) -> Result<(), String> {
    show(&messages(news), folder)
}

/// Montre tout de suite à quoi ressemble une alerte.
pub fn confirm(folder: &Path) -> Result<(), String> {
    show(&[toast("Alertes activées", "Tu seras prévenu ici quand un jeu de ta liste sera au bon prix.", STORE)], folder)
}

/// Fin du minuteur. Rien à ouvrir au clic.
pub fn time_up(minutes: u32, folder: &Path) -> Result<(), String> {
    let text = if minutes > 1 { format!("Tes {minutes} minutes sont passées.") } else { "Ta minute est passée.".into() };
    let toast = format!(
        r#"<toast><visual><binding template="ToastGeneric"><text>Minuteur terminé</text><text>{text}</text></binding></visual><audio src="ms-winsoundevent:Notification.Reminder"/></toast>"#
    );
    show(&[toast], folder)
}

/// Tâche sans droits d'administrateur, en priorité basse, seulement avec une connexion.
fn task(exe: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Vérifie les prix de la liste de souhaits Steam, puis se ferme. Se désactive dans Everdock.</Description></RegistrationInfo>
  <Triggers><TimeTrigger><Repetition><Interval>PT2H</Interval></Repetition><StartBoundary>2026-01-01T00:17:00</StartBoundary></TimeTrigger></Triggers>
  <Principals><Principal id="Author"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>true</RunOnlyIfNetworkAvailable>
    <ExecutionTimeLimit>PT5M</ExecutionTimeLimit>
    <Priority>8</Priority>
  </Settings>
  <Actions Context="Author"><Exec><Command>{}</Command><Arguments>{CHECK}</Arguments></Exec></Actions>
</Task>"#,
        escape(exe)
    )
}

#[cfg(windows)]
fn schtasks(arguments: &[&str]) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let output = std::process::Command::new("schtasks.exe").args(arguments).creation_flags(CREATE_NO_WINDOW).output().map_err(|e| e.to_string())?;
    if output.status.success() {
        return Ok(());
    }
    Err(format!("Windows a refusé : {}", String::from_utf8_lossy(&output.stderr).trim()))
}

#[cfg(windows)]
pub fn schedule(exe: &str, folder: &Path) -> Result<(), String> {
    let file = folder.join("tache.xml");
    let text: Vec<u8> = std::iter::once(0xFEFF).chain(task(exe).encode_utf16()).flat_map(u16::to_le_bytes).collect();
    std::fs::create_dir_all(folder).and_then(|_| std::fs::write(&file, text)).map_err(|e| e.to_string())?;
    let result = schtasks(&["/Create", "/F", "/TN", TASK, "/XML", &file.to_string_lossy()]);
    let _ = std::fs::remove_file(file);
    result
}

#[cfg(windows)]
pub fn unschedule() -> Result<(), String> {
    // Déjà absente : rien à retirer.
    if schtasks(&["/Query", "/TN", TASK]).is_err() {
        return Ok(());
    }
    schtasks(&["/Delete", "/F", "/TN", TASK])
}

#[cfg(windows)]
fn show(toasts: &[String], folder: &Path) -> Result<(), String> {
    use windows::{
        core::HSTRING,
        Data::Xml::Dom::XmlDocument,
        UI::Notifications::{ToastNotification, ToastNotificationManager},
    };
    const APP: &str = "app.desktoplauncher.dashboard";
    if toasts.is_empty() {
        return Ok(());
    }
    // Une app sans installation doit donner elle-même son nom et son icône à Windows.
    let icon = folder.join("icone.png");
    std::fs::create_dir_all(folder).and_then(|_| std::fs::write(&icon, include_bytes!("../icons/128x128.png"))).map_err(|e| e.to_string())?;
    let (key, _) = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .create_subkey(format!("Software\\Classes\\AppUserModelId\\{APP}"))
        .map_err(|e| e.to_string())?;
    key.set_value("DisplayName", &"Everdock").and_then(|_| key.set_value("IconUri", &icon.as_os_str())).map_err(|e| e.to_string())?;

    let send = || -> windows::core::Result<()> {
        let notifier = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(APP))?;
        for toast in toasts {
            let xml = XmlDocument::new()?;
            xml.LoadXml(&HSTRING::from(toast.as_str()))?;
            notifier.Show(&ToastNotification::CreateToastNotification(&xml)?)?;
        }
        Ok(())
    };
    send().map_err(|e| e.message().to_string())?;
    // Windows reçoit la notification en différé : ne pas fermer trop tôt.
    std::thread::sleep(std::time::Duration::from_secs(1));
    Ok(())
}

#[cfg(not(windows))]
pub fn schedule(_: &str, _: &Path) -> Result<(), String> {
    Err("Les alertes demandent Windows".into())
}

#[cfg(not(windows))]
pub fn unschedule() -> Result<(), String> {
    Ok(())
}

#[cfg(not(windows))]
fn show(_: &[String], _: &Path) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wish(name: &str, percent: u64, target: Option<f64>) -> Wish {
        Wish { id: 1, name: name.into(), price: Some(14.99), old_price: None, percent, currency: "EUR", ends: None, url: "https://store.steampowered.com/app/1".into(), image: None, target, wanted_price: true }
    }

    #[test]
    fn writes_safe_messages() {
        let (a, b) = (wish("Ours & <Lune>", 50, Some(15.0)), wish("B", 20, None));
        let texts = messages(&[&a, &b]);
        assert_eq!(texts.len(), 2);
        assert!(texts[0].contains("Ours &amp; &lt;Lune&gt;") && texts[0].contains("14,99 € sur Steam (-50 %). Tu attendais 15,00 €."));
        assert_eq!(messages(&[&a, &b, &b, &b]).len(), 1);
        for text in messages(&[&a]).iter().chain([&task("C:\\R&D\\Everdock.exe")]) {
            roxmltree::Document::parse(text).unwrap();
        }
    }

    #[test]
    #[cfg(windows)]
    #[ignore = "crée puis retire une vraie tâche Windows"]
    fn schedules_and_notifies() {
        let folder = tempfile::tempdir().unwrap();
        schedule("C:\\Dossier d'essai\\Everdock.exe", folder.path()).unwrap();
        schtasks(&["/Query", "/TN", TASK]).unwrap();
        unschedule().unwrap();
        assert!(schtasks(&["/Query", "/TN", TASK]).is_err());
        unschedule().unwrap();
        println!("notification : {:?}", confirm(folder.path()));
    }
}
