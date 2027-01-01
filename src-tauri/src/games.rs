use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub enum Store {
    Steam,
    Xbox,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Game {
    /// « steam:APPID » ou « xbox:NOM_DU_PAQUET ».
    pub id: String,
    pub name: String,
    pub store: Store,
    pub size_bytes: Option<u64>,
    /// Secondes depuis 1970.
    pub last_played: Option<u64>,
    pub playtime_minutes: Option<u64>,
    /// Lettre du lecteur, par exemple « C: ».
    pub drive: String,
    #[serde(skip)]
    pub folder: PathBuf,
    #[serde(skip)]
    pub launch: String,
    #[serde(skip)]
    pub header: Option<PathBuf>,
    #[serde(skip)]
    pub hero: Option<PathBuf>,
    /// Image en hauteur, composée pour une carte.
    #[serde(skip)]
    pub cover: Option<PathBuf>,
    /// Le nom du jeu dessiné, sur fond transparent.
    #[serde(skip)]
    pub logo: Option<PathBuf>,
}

pub fn drive_of(path: &Path) -> String {
    let text = path.to_string_lossy().replace('/', "\\");
    match text.as_bytes() {
        [letter, b':', ..] => format!("{}:", (*letter as char).to_ascii_uppercase()),
        _ => String::new(),
    }
}

pub fn folder_size(folder: &Path) -> u64 {
    let mut total = 0;
    let mut stack = vec![folder.to_path_buf()];
    while let Some(dir) = stack.pop() {
        for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            // Les métadonnées d'une entrée ne suivent pas les liens : pas de boucle possible.
            match entry.metadata() {
                Ok(m) if m.is_dir() => stack.push(entry.path()),
                Ok(m) if m.is_file() => total += m.len(),
                _ => {}
            }
        }
    }
    total
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_up_nested_files() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir(dir.path().join("a")).unwrap();
        std::fs::write(dir.path().join("a/b"), "1234").unwrap();
        std::fs::write(dir.path().join("c"), "12").unwrap();
        assert_eq!(folder_size(dir.path()), 6);
    }

    #[test]
    fn reads_drive_letters() {
        assert_eq!(drive_of(Path::new("d:/SteamLibrary")), "D:");
        assert_eq!(drive_of(Path::new("/home")), "");
    }
}
