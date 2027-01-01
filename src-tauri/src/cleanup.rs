//! Le ménage : ce qui prend de la place. Rien n'est effacé ici : un fichier part à la corbeille, un jeu se désinstalle
//! avec Steam ou Windows, et la corbeille se vide avec la question de Windows.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const BIG: u64 = 300 << 20;
const MOST: usize = 40;
/// Un dossier sans fin (réseau, sauvegarde) ne doit pas occuper le disque longtemps.
const MAX_TIME: Duration = Duration::from_secs(20);

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct BigFile {
    pub path: PathBuf,
    pub name: String,
    pub folder: String,
    pub bytes: u64,
    /// Secondes depuis 1970.
    pub modified: u64,
}

/// Un fichier resté dans le nuage ne prend pas de place ici, et l'effacer le retirerait partout.
#[cfg(windows)]
fn only_online(data: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const OFFLINE: u32 = 0x1000;
    const RECALL_ON_OPEN: u32 = 0x4_0000;
    const RECALL_ON_DATA_ACCESS: u32 = 0x40_0000;
    data.file_attributes() & (OFFLINE | RECALL_ON_OPEN | RECALL_ON_DATA_ACCESS) != 0
}
#[cfg(not(windows))]
fn only_online(_: &std::fs::Metadata) -> bool {
    false
}

/// Les plus gros fichiers de ces dossiers. `skip` : les dossiers des jeux, qui se désinstallent.
pub fn big_files(folders: &[PathBuf], skip: &[PathBuf], least: u64) -> Vec<BigFile> {
    let start = std::time::Instant::now();
    let mut found = Vec::new();
    let mut stack = folders.to_vec();
    while let Some(folder) = stack.pop().filter(|_| start.elapsed() < MAX_TIME) {
        for entry in std::fs::read_dir(&folder).into_iter().flatten().flatten() {
            // Ces informations ne suivent pas les liens : pas de boucle, et rien hors de ces dossiers.
            let (path, Ok(data)) = (entry.path(), entry.metadata()) else { continue };
            if data.is_dir() {
                if !skip.contains(&path) {
                    stack.push(path);
                }
            } else if data.is_file() && data.len() >= least && !only_online(&data) {
                found.push(BigFile {
                    name: entry.file_name().to_string_lossy().into_owned(),
                    folder: folder.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
                    bytes: data.len(),
                    modified: data.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs()),
                    path,
                });
            }
        }
    }
    found.sort_by(|a, b| b.bytes.cmp(&a.bytes).then_with(|| a.path.cmp(&b.path)));
    found.dedup_by(|a, b| a.path == b.path);
    found.truncate(MOST);
    found
}

pub fn look(folders: &[PathBuf], skip: &[PathBuf]) -> Vec<BigFile> {
    big_files(folders, skip, BIG)
}

/// La taille des fichiers temporaires qui n'ont pas bougé depuis une semaine.
pub fn old_files_size(folder: &Path, now: SystemTime) -> u64 {
    const WEEK: Duration = Duration::from_secs(7 * 86400);
    let start = std::time::Instant::now();
    let mut total = 0;
    let mut stack = vec![folder.to_path_buf()];
    while let Some(folder) = stack.pop().filter(|_| start.elapsed() < MAX_TIME) {
        for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
            let Ok(data) = entry.metadata() else { continue };
            if data.is_dir() {
                stack.push(entry.path());
            } else if data.is_file() && data.modified().ok().and_then(|t| now.duration_since(t).ok()).is_some_and(|age| age > WEEK) {
                total += data.len();
            }
        }
    }
    total
}

/// Ce qui ouvre la désinstallation d'un jeu. Steam ou Windows demande ensuite confirmation.
pub fn uninstaller(id: &str) -> Option<String> {
    match id.split_once(':')? {
        ("steam", app) if !app.is_empty() && app.bytes().all(|b| b.is_ascii_digit()) => Some(format!("steam://uninstall/{app}")),
        ("xbox", _) => Some("ms-settings:appsfeatures".into()),
        _ => None,
    }
}

#[cfg(windows)]
mod desktop {
    use crate::com;
    use std::path::{Path, PathBuf};
    use windows::{
        core::{HSTRING, PCWSTR},
        Win32::{
            Foundation::HWND,
            System::Com::{CoCreateInstance, CLSCTX_ALL},
            UI::Shell::{
                FileOperation, IFileOperation, IShellItem, SHCreateItemFromParsingName, SHEmptyRecycleBinW, SHQueryRecycleBinW, FOFX_RECYCLEONDELETE, FOF_ALLOWUNDO,
                FOF_WANTNUKEWARNING, SHQUERYRBINFO,
            },
        },
    };

    pub fn bin_size() -> Result<u64, String> {
        com::shell(|| {
            let mut info = SHQUERYRBINFO { cbSize: size_of::<SHQUERYRBINFO>() as u32, ..Default::default() };
            // SAFETY : `info` porte sa taille. Sans disque donné, Windows compte toutes les corbeilles.
            unsafe { SHQueryRecycleBinW(PCWSTR::null(), &mut info)? };
            Ok({ info.i64Size }.max(0) as u64)
        })
    }

    /// Windows demande lui-même confirmation. Un « non » n'est pas une erreur.
    pub fn empty_bin(window: isize) -> Result<(), String> {
        com::shell(move || {
            // SAFETY : la fenêtre de l'app existe tant que cette commande tourne.
            let _ = unsafe { SHEmptyRecycleBinW(Some(HWND(window as *mut _)), PCWSTR::null(), 0) };
            Ok(())
        })
    }

    /// `false` si la personne a refusé. Un fichier trop gros pour la corbeille est signalé par Windows avant d'être effacé.
    pub fn recycle(path: &Path, window: isize) -> Result<bool, String> {
        let path: PathBuf = path.into();
        com::shell(move || {
            // SAFETY : les textes et la fenêtre vivent jusqu'à la fin de l'appel.
            unsafe {
                let work: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_ALL)?;
                work.SetOperationFlags(FOF_ALLOWUNDO | FOF_WANTNUKEWARNING | FOFX_RECYCLEONDELETE)?;
                work.SetOwnerWindow(HWND(window as *mut _))?;
                let item: IShellItem = SHCreateItemFromParsingName(&HSTRING::from(path.as_os_str()), None)?;
                work.DeleteItem(&item, None)?;
                let done = work.PerformOperations();
                if work.GetAnyOperationsAborted()?.as_bool() {
                    return Ok(false);
                }
                done?;
                Ok(!path.exists())
            }
        })
    }

    pub fn show(path: &Path) -> Result<(), String> {
        use std::os::windows::process::CommandExt;
        // Un nom de fichier Windows ne contient jamais de guillemet.
        std::process::Command::new("explorer.exe").raw_arg(format!("/select,\"{}\"", path.display())).spawn().map(|_| ()).map_err(|e| e.to_string())
    }
}

#[cfg(not(windows))]
mod desktop {
    use std::path::Path;
    const NO: &str = "Cette action demande Windows";

    pub fn bin_size() -> Result<u64, String> {
        Err(NO.into())
    }
    pub fn empty_bin(_: isize) -> Result<(), String> {
        Err(NO.into())
    }
    pub fn recycle(_: &Path, _: isize) -> Result<bool, String> {
        Err(NO.into())
    }
    pub fn show(_: &Path) -> Result<(), String> {
        Err(NO.into())
    }
}
pub use desktop::*;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_big_files_outside_games() {
        let dir = tempfile::tempdir().unwrap();
        let (sub, game) = (dir.path().join("vidéos"), dir.path().join("jeu"));
        std::fs::create_dir(&sub).unwrap();
        std::fs::create_dir(&game).unwrap();
        for (path, size) in [(sub.join("film.mkv"), 30), (dir.path().join("petit.txt"), 5), (dir.path().join("archive.zip"), 40), (game.join("monde.pak"), 90)] {
            std::fs::write(path, vec![0; size]).unwrap();
        }
        let found = big_files(&[dir.path().into(), sub], &[game], 20);
        assert_eq!(found.iter().map(|f| (f.name.as_str(), f.bytes)).collect::<Vec<_>>(), [("archive.zip", 40), ("film.mkv", 30)]);
        assert_eq!(found[1].folder, "vidéos");
        let later = SystemTime::now() + Duration::from_secs(8 * 86400);
        assert_eq!((old_files_size(dir.path(), SystemTime::now()), old_files_size(dir.path(), later)), (0, 165));
    }

    #[test]
    fn opens_the_right_uninstaller() {
        assert_eq!(uninstaller("steam:292030").as_deref(), Some("steam://uninstall/292030"));
        assert_eq!(uninstaller("xbox:Test.Jeu").as_deref(), Some("ms-settings:appsfeatures"));
        assert_eq!((uninstaller("steam:1 /x"), uninstaller("steam:"), uninstaller("cmd.exe")), (None, None, None));
    }

    /// Demande une vraie corbeille : lancé à part, sur la machine de test.
    #[cfg(windows)]
    #[test]
    #[ignore]
    fn sends_a_file_to_the_bin() {
        let path = std::env::temp_dir().join("everdock-essai.bin");
        std::fs::write(&path, vec![1; 4096]).unwrap();
        let before = bin_size().unwrap();
        assert!(recycle(&path, 0).unwrap());
        let after = bin_size().unwrap();
        println!("corbeille : {before} puis {after} octets");
        assert!(!path.exists() && after >= before + 4096);
    }
}
