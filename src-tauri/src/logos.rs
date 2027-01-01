//! Le logo d'un jeu, sur fond transparent : celui que Steam garde sur ce PC, sinon celui de son magasin.
//! Xbox n'en fournit pas : le logo vient alors du même jeu sur Steam, s'il y est.

use crate::{details, games::Game};
use std::io::Read;
use std::path::Path;
use std::time::Duration;

const STORE: &str = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";
const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";
const MOST: u64 = 8 << 20;
/// Un jeu sans logo n'est redemandé qu'après une semaine.
const ASK_AGAIN: Duration = Duration::from_secs(7 * 24 * 3600);

/// `None` : Steam n'a pas de logo pour ce jeu.
fn download(id: u64) -> Result<Option<Vec<u8>>, String> {
    let answer = match crate::http::agent(Duration::from_secs(15))?.get(&format!("{STORE}/{id}/logo.png")).call() {
        Ok(answer) => answer,
        Err(ureq::Error::Status(404, _)) => return Ok(None),
        Err(error) => return Err(error.to_string()),
    };
    let mut bytes = Vec::new();
    answer.into_reader().take(MOST).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    Ok(bytes.starts_with(PNG).then_some(bytes))
}

/// Un logo déjà demandé. `Some(None)` : il n'y en avait pas, et c'est récent.
fn kept(folder: &Path, id: u64) -> Option<Option<Vec<u8>>> {
    if let Ok(bytes) = std::fs::read(folder.join(format!("{id}.png"))) {
        return Some(Some(bytes));
    }
    let asked = std::fs::metadata(folder.join(format!("{id}.absent"))).ok()?.modified().ok()?;
    asked.elapsed().is_ok_and(|age| age < ASK_AGAIN).then_some(None)
}

pub fn find(game: &Game, pages: &Path, folder: &Path, now: i64) -> Result<Option<Vec<u8>>, String> {
    if let Some(bytes) = game.logo.as_ref().and_then(|file| std::fs::read(file).ok()).filter(|b| b.starts_with(PNG)) {
        return Ok(Some(bytes));
    }
    let id = match game.id.strip_prefix("steam:") {
        Some(id) => id.parse().ok(),
        None => {
            details::fetch(game, pages, now)?;
            details::steam_page(game, pages)
        }
    };
    let Some(id) = id else { return Ok(None) };
    if let Some(known) = kept(folder, id) {
        return Ok(known);
    }
    let found = download(id)?;
    // Sans place sur le disque, le logo s'affiche quand même.
    let _ = std::fs::create_dir_all(folder);
    let _ = match &found {
        Some(bytes) => std::fs::write(folder.join(format!("{id}.png")), bytes),
        None => std::fs::write(folder.join(format!("{id}.absent")), ""),
    };
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::games::Store;

    fn game(id: &str, name: &str) -> Game {
        Game { id: id.into(), name: name.into(), store: Store::Steam, size_bytes: None, last_played: None, playtime_minutes: None, drive: String::new(), folder: Default::default(), launch: String::new(), header: None, hero: None, cover: None, logo: None }
    }

    #[test]
    fn prefers_what_is_on_the_disk() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let pages = root.join("fiches.json");
        let local = root.join("logo.png");
        std::fs::write(&local, [PNG, b"steam"].concat()).unwrap();
        std::fs::write(root.join("7.png"), [PNG, b"garde"].concat()).unwrap();
        std::fs::write(root.join("8.absent"), "").unwrap();
        let find = |game: &Game| find(game, &pages, root, 0).unwrap();
        assert!(find(&Game { logo: Some(local), ..game("steam:7", "x") }).unwrap().ends_with(b"steam"));
        assert!(find(&game("steam:7", "x")).unwrap().ends_with(b"garde"));
        assert!(find(&game("steam:8", "x")).is_none());
    }

    /// Interroge le vrai magasin : cargo test -- --ignored --nocapture
    #[test]
    #[ignore]
    fn asks_the_real_store_for_logos() {
        let dir = tempfile::tempdir().unwrap();
        let pages = dir.path().join("fiches.json");
        for (id, name) in [("steam:292030", "The Witcher 3"), ("steam:990080", "Hogwarts Legacy"), ("xbox:a", "007 First Light"), ("xbox:b", "TopSpin 2K25"), ("xbox:c", "The Blood of Dawnwalker"), ("xbox:x", "Hades")] {
            let found = find(&game(id, name), &pages, dir.path(), 1);
            println!("{name} : {:?}", found.as_ref().map(|f| f.as_ref().map(Vec::len)));
        }
        assert!(find(&game("steam:292030", "x"), &pages, dir.path(), 1).unwrap().is_some());
        assert!(find(&game("xbox:x", "Hades"), &pages, dir.path(), 1).unwrap().is_some());
    }
}
