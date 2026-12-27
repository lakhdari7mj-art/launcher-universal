mod games;
mod steam;
mod vdf;
mod xbox;

use games::Game;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use sysinfo::Disks;
use tauri::{ipc::Response, Manager, State};

#[derive(Serialize)]
struct Drive {
    name: String,
    total: u64,
    free: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Library {
    games: Vec<Game>,
    drives: Vec<Drive>,
    steam_found: bool,
}

/// Dernière analyse : le lancement et les images n'acceptent que des jeux trouvés ici.
#[derive(Default)]
struct Found(Mutex<Vec<Game>>);

impl Found {
    fn game(&self, id: &str) -> Result<Game, String> {
        let games = self.0.lock().map_err(|e| e.to_string())?;
        games.iter().find(|g| g.id == id).cloned().ok_or_else(|| "Jeu introuvable. Actualise la liste.".into())
    }
}

/// `async` : l'analyse se fait hors du fil de la fenêtre, qui reste fluide.
#[tauri::command(async)]
fn get_library(found: State<Found>) -> Result<Library, String> {
    let disks = Disks::new_with_refreshed_list();
    let mounts: Vec<PathBuf> = disks.iter().map(|d| d.mount_point().to_path_buf()).collect();
    let steam_root = steam::root();
    let mut games = steam_root.as_deref().map(steam::games).unwrap_or_default();
    games.extend(xbox::games(&mounts));
    let drives = disks
        .iter()
        .map(|d| Drive { name: games::drive_of(d.mount_point()), total: d.total_space(), free: d.available_space() })
        .filter(|d| games.iter().any(|g| g.drive == d.name))
        .collect();
    *found.0.lock().map_err(|e| e.to_string())? = games.clone();
    Ok(Library { games, drives, steam_found: steam_root.is_some() })
}

#[tauri::command(async)]
fn get_image(id: String, hero: bool, found: State<Found>) -> Result<Response, String> {
    let game = found.game(&id)?;
    let file = if hero { game.hero.or(game.header) } else { game.header.or(game.hero) };
    let file = file.ok_or("Aucune image")?;
    std::fs::read(file).map(Response::new).map_err(|e| e.to_string())
}

/// Steam note la taille de ses jeux, pas Xbox : il faut la mesurer.
#[tauri::command(async)]
fn get_size(id: String, found: State<Found>) -> Result<u64, String> {
    Ok(games::folder_size(&found.game(&id)?.folder))
}

#[tauri::command(async)]
fn launch_game(id: String, found: State<Found>) -> Result<(), String> {
    let game = found.game(&id)?;
    std::process::Command::new("explorer.exe")
        .arg(&game.launch)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Impossible de lancer {} : {e}", game.name))
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(Found::default())
        .invoke_handler(tauri::generate_handler![get_library, get_image, get_size, launch_game])
        .run(tauri::generate_context!())
        .expect("la fenêtre n'a pas pu s'ouvrir");
}
