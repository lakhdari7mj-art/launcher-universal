//! Jeux Steam, lus dans les fichiers locaux de Steam : aucune clé ni connexion.

use crate::games::{drive_of, Game, Store};
use crate::stats::{Achievements, Played};
use crate::vdf::{self, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

/// Composants partagés que Steam installe comme des jeux.
const NOT_GAMES: &[u64] = &[228980];
const FULLY_INSTALLED: u64 = 4;

#[cfg(windows)]
pub fn root() -> Option<PathBuf> {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    let key = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Software\\Valve\\Steam").ok()?;
    let path: String = key.get_value("SteamPath").ok()?;
    Some(PathBuf::from(path)).filter(|p| p.is_dir())
}

#[cfg(not(windows))]
pub fn root() -> Option<PathBuf> {
    None
}

fn read(path: &Path) -> Option<Value> {
    let bytes = fs::read(path).ok()?;
    Some(vdf::parse(&String::from_utf8_lossy(&bytes)))
}

fn library_folders(root: &Path) -> Vec<PathBuf> {
    let mut folders = vec![root.to_path_buf()];
    if let Some(file) = read(&root.join("steamapps/libraryfolders.vdf")) {
        if let Some(list) = file.get("libraryfolders") {
            for (_, entry) in list.entries() {
                if let Some(path) = entry.text("path") {
                    folders.push(PathBuf::from(path));
                }
            }
        }
    }
    folders
}

/// Dossier du compte Steam utilisé en dernier.
fn account(root: &Path) -> Option<PathBuf> {
    let users = fs::read_dir(root.join("userdata")).ok()?.flatten().map(|user| user.path());
    let newest = users.filter_map(|user| Some((fs::metadata(user.join("config/localconfig.vdf")).ok()?.modified().ok()?, user))).max();
    newest.map(|(_, user)| user)
}

/// Le dossier porte le numéro court du compte, les adresses de Steam demandent le numéro long.
pub fn steam_id(root: &Path) -> Option<u64> {
    let short: u64 = account(root)?.file_name()?.to_str()?.parse().ok()?;
    Some(76561197960265728 + short)
}

/// Temps de jeu et dernière partie, pour le compte utilisé en dernier.
pub fn play_history(root: &Path) -> HashMap<u64, Played> {
    let Some(config) = account(root).and_then(|user| read(&user.join("config/localconfig.vdf"))) else {
        return HashMap::new();
    };
    let played = |app: &Value| Played { total: app.number("Playtime"), two_weeks: app.number("Playtime2wks"), last_played: app.number("LastPlayed") };
    config
        .path(&["UserLocalConfigStore", "Software", "Valve", "Steam", "apps"])
        .map(|apps| apps.entries().iter().filter_map(|(id, app)| Some((id.parse().ok()?, played(app)))).collect())
        .unwrap_or_default()
}

/// Les jeux de la bibliothèque, installés ou non : ceux déjà lancés, et ceux dont Steam garde la fiche ou les images.
pub fn library(root: &Path) -> HashSet<u64> {
    let named = |folder: PathBuf| fs::read_dir(folder).into_iter().flatten().flatten().filter_map(|e| e.path().file_stem()?.to_str()?.parse::<u64>().ok()).collect::<Vec<_>>();
    let mut ids: HashSet<u64> = play_history(root).into_keys().collect();
    ids.extend(named(root.join("appcache/librarycache")));
    ids.extend(account(root).map(|user| named(user.join("config/librarycache"))).unwrap_or_default());
    ids
}

pub fn achievements(root: &Path) -> Vec<Achievements> {
    let file = account(root).map(|user| user.join("config/librarycache/achievement_progress.json"));
    let json = file.and_then(|f| fs::read(f).ok()).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    crate::stats::achievements(&json)
}

/// Steam range les images dans un dossier par jeu, parfois avec un niveau de plus.
fn artwork(root: &Path, app_id: u64, names: &[&str]) -> Option<PathBuf> {
    let cache = root.join("appcache/librarycache");
    let folder = cache.join(app_id.to_string());
    let mut folders = vec![folder.clone()];
    folders.extend(fs::read_dir(&folder).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.is_dir()));
    for name in names {
        for dir in &folders {
            let file = dir.join(name);
            if file.is_file() {
                return Some(file);
            }
        }
        let old = cache.join(format!("{app_id}_{name}"));
        if old.is_file() {
            return Some(old);
        }
    }
    None
}

/// Un téléchargement ou une mise à jour en cours. Steam ne note l'avancée que par moments.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Download {
    pub id: u64,
    pub name: String,
    pub done: u64,
    pub total: u64,
}

const PAUSED: u64 = 512;

fn download(manifest: &Value) -> Option<Download> {
    let state = manifest.get("AppState")?;
    let (done, total) = (state.number("BytesDownloaded")?, state.number("BytesToDownload")?);
    let flags = state.number("StateFlags")?;
    // Installé et à jour, ou en pause.
    if flags == FULLY_INSTALLED || flags & PAUSED != 0 || total == 0 || done >= total {
        return None;
    }
    Some(Download { id: state.number("appid")?, name: state.text("name")?.to_string(), done, total })
}

/// Steam note aussi, dans Windows, les jeux qu'il met à jour en ce moment.
#[cfg(windows)]
fn updating(id: u64) -> bool {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    let key = RegKey::predef(HKEY_CURRENT_USER).open_subkey(format!("Software\\Valve\\Steam\\Apps\\{id}"));
    key.and_then(|k| k.get_value::<u32, _>("Updating")).map_or(true, |v| v != 0)
}

#[cfg(not(windows))]
fn updating(_: u64) -> bool {
    true
}

pub fn downloads(root: &Path) -> Vec<Download> {
    let folders = library_folders(root).into_iter().flat_map(|l| fs::read_dir(l.join("steamapps")).into_iter().flatten().flatten());
    let manifests = folders.map(|e| e.path()).filter(|p| p.extension().is_some_and(|e| e == "acf"));
    let mut seen = HashSet::new();
    manifests.filter_map(|p| download(&read(&p)?)).filter(|d| !NOT_GAMES.contains(&d.id) && updating(d.id) && seen.insert(d.id)).collect()
}

pub fn games(root: &Path) -> Vec<Game> {
    let history = play_history(root);
    let mut seen = HashSet::new();
    let mut games = Vec::new();
    for library in library_folders(root) {
        let apps = library.join("steamapps");
        for entry in fs::read_dir(&apps).into_iter().flatten().flatten() {
            let file = entry.file_name().to_string_lossy().to_lowercase();
            if !(file.starts_with("appmanifest_") && file.ends_with(".acf")) {
                continue;
            }
            let Some(manifest) = read(&entry.path()) else { continue };
            let Some(state) = manifest.get("AppState") else { continue };
            let (Some(id), Some(name)) = (state.number("appid"), state.text("name")) else { continue };
            let installed = state.number("StateFlags").unwrap_or(0) & FULLY_INSTALLED != 0;
            if !installed || NOT_GAMES.contains(&id) || !seen.insert(id) {
                continue;
            }
            let played = history.get(&id).copied().unwrap_or_default();
            games.push(Game {
                id: format!("steam:{id}"),
                name: name.to_string(),
                store: Store::Steam,
                size_bytes: state.number("SizeOnDisk"),
                last_played: played.last_played.max(state.number("LastPlayed")).filter(|t| *t > 0),
                playtime_minutes: played.total,
                drive: drive_of(&library),
                folder: apps.join("common").join(state.text("installdir").unwrap_or_default()),
                launch: format!("steam://rungameid/{id}"),
                header: artwork(root, id, &["library_header.jpg", "header.jpg"]),
                hero: artwork(root, id, &["library_hero.jpg"]),
                cover: artwork(root, id, &["library_600x900.jpg", "library_capsule.jpg"]),
                logo: artwork(root, id, &["logo.png"]),
            });
        }
    }
    games
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_a_download_but_not_a_pause() {
        let manifest = |flags: u64, done: u64| vdf::parse(&format!("\"AppState\" {{ \"appid\" \"10\" \"name\" \"Exemple\" \"StateFlags\" \"{flags}\" \"BytesToDownload\" \"200\" \"BytesDownloaded\" \"{done}\" }}"));
        assert_eq!(download(&manifest(1026, 50)), Some(Download { id: 10, name: "Exemple".into(), done: 50, total: 200 }));
        assert_eq!(download(&manifest(1026 | PAUSED, 50)), None);
        assert_eq!(download(&manifest(4, 0)), None);
        assert_eq!(download(&manifest(1026, 200)), None);
    }

    fn write(path: PathBuf, text: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    /// Steam double les barres obliques inverses des chemins Windows.
    fn escaped(path: &Path) -> String {
        path.display().to_string().replace('\\', "\\\\")
    }

    fn manifest(id: u64, name: &str, flags: u64) -> String {
        format!("\"AppState\" {{ \"appid\" \"{id}\" \"name\" \"{name}\" \"StateFlags\" \"{flags}\" \"installdir\" \"{name}\" \"SizeOnDisk\" \"5000\" \"LastPlayed\" \"100\" }}")
    }

    #[test]
    fn finds_installed_games_in_every_library() {
        let (main, second) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let root = main.path();
        write(
            root.join("steamapps/libraryfolders.vdf"),
            &format!("\"libraryfolders\" {{ \"0\" {{ \"path\" \"{}\" }} \"1\" {{ \"path\" \"{}\" }} }}", escaped(root), escaped(second.path())),
        );
        write(root.join("steamapps/appmanifest_10.acf"), &manifest(10, "Alpha", 4));
        write(root.join("steamapps/appmanifest_228980.acf"), &manifest(228980, "Steamworks", 4));
        write(root.join("steamapps/appmanifest_30.acf"), &manifest(30, "En téléchargement", 1026));
        write(second.path().join("steamapps/appmanifest_20.acf"), &manifest(20, "Beta", 6));
        write(
            root.join("userdata/1/config/localconfig.vdf"),
            "\"UserLocalConfigStore\" { \"Software\" { \"Valve\" { \"steam\" { \"Apps\" { \"10\" { \"LastPlayed\" \"900\" \"Playtime\" \"125\" } } } } } }",
        );
        write(root.join("appcache/librarycache/10/abc/library_hero.jpg"), "x");
        write(root.join("appcache/librarycache/20_header.jpg"), "x");
        write(root.join("appcache/librarycache/10/def/library_capsule.jpg"), "x");
        write(root.join("appcache/librarycache/10/ghi/logo.png"), "x");

        write(root.join("userdata/1/config/librarycache/1203620.json"), "[]");
        write(root.join("userdata/1/config/librarycache/achievement_progress.json"), "{}");
        assert_eq!(library(root), HashSet::from([10, 1203620]));

        assert_eq!(steam_id(root), Some(76561197960265729));
        let mut found = games(root);
        found.sort_by(|a, b| a.name.cmp(&b.name));
        assert_eq!(found.iter().map(|g| g.name.as_str()).collect::<Vec<_>>(), ["Alpha", "Beta"]);
        assert_eq!((found[0].last_played, found[0].playtime_minutes, found[0].size_bytes), (Some(900), Some(125), Some(5000)));
        assert_eq!((found[1].last_played, found[1].playtime_minutes), (Some(100), None));
        assert!(found[0].hero.is_some() && found[0].header.is_none() && found[0].cover.is_some() && found[1].cover.is_none() && found[1].header.is_some());
        assert!(found[0].logo.is_some() && found[1].logo.is_none());
    }
}
