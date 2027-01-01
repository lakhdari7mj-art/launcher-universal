//! Jeux de l'app Xbox. Chaque lecteur qui en contient a un fichier .GamingRoot à sa racine.

use crate::games::{drive_of, Game, Store};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};

/// En-tête « RGBX », un entier de 4 octets, puis le dossier en UTF-16.
fn gaming_folder(bytes: &[u8]) -> Option<String> {
    let rest = bytes.strip_prefix(b"RGBX")?.get(4..)?;
    let units: Vec<u16> = rest.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).take_while(|u| *u != 0).collect();
    let name = String::from_utf16(&units).ok()?;
    let name = name.trim_matches(['\\', '/']).to_string();
    (!name.is_empty() && !name.contains("..")).then_some(name)
}

/// Identifiant d'éditeur de Windows : 64 premiers bits du SHA-256, en base 32.
fn publisher_id(publisher: &str) -> String {
    const ALPHABET: &[u8] = b"0123456789abcdefghjkmnpqrstvwxyz";
    let utf16: Vec<u8> = publisher.encode_utf16().flat_map(u16::to_le_bytes).collect();
    let hash = Sha256::digest(&utf16);
    let bits = u128::from(u64::from_be_bytes(hash[..8].try_into().unwrap())) << 1;
    (0..13).rev().map(|i| ALPHABET[((bits >> (i * 5)) & 31) as usize] as char).collect()
}

fn attribute(doc: &roxmltree::Document, tag: &str, name: &str) -> Option<String> {
    doc.descendants().find(|n| n.tag_name().name() == tag && n.has_attribute(name))?.attribute(name).map(str::to_string)
}

fn read_text(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    Some(String::from_utf8_lossy(&bytes).trim_start_matches('\u{feff}').to_string())
}

fn read_game(folder: &Path) -> Option<Game> {
    let content = folder.join("Content");
    let config_text = read_text(&content.join("MicrosoftGame.config"))?;
    let config = roxmltree::Document::parse(&config_text).ok()?;
    let manifest_text = read_text(&content.join("appxmanifest.xml")).unwrap_or_default();
    let manifest = roxmltree::Document::parse(&manifest_text).ok();
    let from_manifest = |tag, name| manifest.as_ref().and_then(|doc| attribute(doc, tag, name));

    let package = from_manifest("Identity", "Name").or_else(|| attribute(&config, "Identity", "Name"))?;
    let publisher = from_manifest("Identity", "Publisher").or_else(|| attribute(&config, "Identity", "Publisher"))?;
    let app = from_manifest("Application", "Id")
        .or_else(|| attribute(&config, "Executable", "Id"))
        .unwrap_or_else(|| "Game".into());
    let name = attribute(&config, "ShellVisuals", "DefaultDisplayName")
        .filter(|n| !n.starts_with("ms-resource:") && !n.trim().is_empty())
        .unwrap_or_else(|| folder.file_name().unwrap_or_default().to_string_lossy().into_owned());
    let image = |key| {
        attribute(&config, "ShellVisuals", key)
            .filter(|p| !p.contains("..") && !p.contains(':'))
            .map(|p| content.join(p.replace('\\', "/").trim_start_matches('/')))
            .filter(|p| p.is_file())
    };
    let splash = image("SplashScreenImage");
    Some(Game {
        id: format!("xbox:{package}"),
        name,
        store: Store::Xbox,
        size_bytes: None,
        last_played: None,
        playtime_minutes: None,
        drive: drive_of(folder),
        folder: folder.to_path_buf(),
        launch: format!("shell:AppsFolder\\{package}_{}!{app}", publisher_id(&publisher)),
        header: splash.clone().or_else(|| image("Square480x480Logo")),
        hero: splash,
        cover: None,
        logo: None,
    })
}

pub fn games(drives: &[PathBuf]) -> Vec<Game> {
    let mut games: Vec<Game> = Vec::new();
    for drive in drives {
        let Some(name) = fs::read(drive.join(".GamingRoot")).ok().and_then(|b| gaming_folder(&b)) else { continue };
        for entry in fs::read_dir(drive.join(name)).into_iter().flatten().flatten() {
            if let Some(game) = read_game(&entry.path()) {
                if !games.iter().any(|g| g.id == game.id) {
                    games.push(game);
                }
            }
        }
    }
    games
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_the_known_microsoft_publisher_id() {
        assert_eq!(publisher_id("CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US"), "8wekyb3d8bbwe");
    }

    #[test]
    fn finds_games_from_the_gaming_root() {
        let drive = tempfile::tempdir().unwrap();
        let mut root = b"RGBX\x01\0\0\0".to_vec();
        root.extend("XboxGames\0".encode_utf16().flat_map(u16::to_le_bytes));
        fs::write(drive.path().join(".GamingRoot"), root).unwrap();
        let content = drive.path().join("XboxGames/Mon Jeu/Content");
        fs::create_dir_all(&content).unwrap();
        fs::create_dir_all(drive.path().join("XboxGames/GameSave")).unwrap();
        fs::write(content.join("Splash.png"), "x").unwrap();
        fs::write(
            content.join("MicrosoftGame.config"),
            "\u{feff}<?xml version=\"1.0\" encoding=\"utf-8\"?><Game><Identity Name=\"Studio.Jeu\" Publisher=\"CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US\"/><ExecutableList><Executable Name=\"a.exe\" Id=\"Main\"/></ExecutableList><ShellVisuals DefaultDisplayName=\"ms-resource:Nom\" SplashScreenImage=\"Splash.png\"/></Game>",
        )
        .unwrap();
        let found = games(&[drive.path().to_path_buf()]);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].name, "Mon Jeu");
        assert_eq!(found[0].launch, "shell:AppsFolder\\Studio.Jeu_8wekyb3d8bbwe!Main");
        assert!(found[0].hero.is_some());
    }
}
