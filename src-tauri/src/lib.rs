mod ai;
mod deals;
mod details;
mod games;
mod http;
mod mail;
mod secrets;
mod steam;
mod tonight;
mod vdf;
mod xbox;

use games::Game;
use mail::{Gmail, Mail};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use sysinfo::Disks;
use tauri::{ipc::Response, Manager, State};

fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs() as i64)
}

fn cache_file(app: &tauri::AppHandle, name: &str) -> Result<PathBuf, String> {
    Ok(app.path().app_cache_dir().map_err(|e| e.to_string())?.join(name))
}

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

/// Seuls ces sites peuvent être ouverts, dans le navigateur habituel.
const SITES: &[&str] = &[
    "https://store.steampowered.com/",
    "https://store.epicgames.com/",
    "https://mail.google.com/",
    "https://myaccount.google.com/",
    "https://www.metacritic.com/",
    "https://howlongtobeat.com/",
];

#[tauri::command(async)]
fn open_link(url: String) -> Result<(), String> {
    if !SITES.iter().any(|site| url.starts_with(site)) || url.chars().any(|c| c.is_whitespace() || c == '"') {
        return Err("Lien refusé".into());
    }
    browse(&url)
}

/// Un lien de mail peut mener à n'importe quel site, mais jamais à un fichier ou à un programme.
#[tauri::command(async)]
fn open_mail_link(url: String) -> Result<(), String> {
    browse(&mail::web_link(&url).ok_or("Lien refusé")?)
}

fn browse(url: &str) -> Result<(), String> {
    std::process::Command::new("rundll32.exe").args(["url.dll,FileProtocolHandler", url]).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn get_deals(app: tauri::AppHandle, found: State<Found>) -> Result<Vec<deals::Deal>, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    deals::fetch(&games, &cache_file(&app, "genres.json")?, now())
}

#[tauri::command(async)]
fn get_details(id: String, app: tauri::AppHandle, found: State<Found>) -> Result<Option<details::Details>, String> {
    details::fetch(&found.game(&id)?, &cache_file(&app, "fiches.json")?, now())
}

/// Les fiches manquantes sont cherchées pendant quelques secondes au plus : l'IA connaît déjà la plupart des jeux.
#[tauri::command(async)]
fn tonight(minutes: u32, mood: String, wish: String, app: tauri::AppHandle, found: State<Found>) -> Result<ai::Outcome, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    let cache = cache_file(&app, "fiches.json")?;
    let deadline = Instant::now() + Duration::from_secs(8);
    let describe = |game: &Game| if Instant::now() < deadline { details::fetch(game, &cache, now()).ok().flatten() } else { details::saved(game, &cache) };
    Ok(tonight::choose(&games, minutes, &mood, &wish, now(), describe))
}

/// Derniers mails lus : l'IA ne résume que ceux-là.
#[derive(Default)]
struct Mailbox(Mutex<Vec<Mail>>);

#[derive(Default, Serialize)]
struct Inbox {
    /// Adresse Gmail connectée.
    gmail: Option<String>,
    mails: Vec<Mail>,
    error: Option<String>,
}

#[tauri::command(async)]
fn get_mails(mailbox: State<Mailbox>) -> Result<Inbox, String> {
    let mut inbox = Inbox::default();
    if let Some(gmail) = secrets::read("gmail").and_then(|s| serde_json::from_str::<Gmail>(&s).ok()) {
        match mail::gmail(&gmail) {
            Ok(mails) => {
                *mailbox.0.lock().map_err(|e| e.to_string())? = mails.clone();
                inbox.mails = mails;
            }
            Err(e) => inbox.error = Some(e),
        }
        inbox.gmail = Some(gmail.address);
    }
    Ok(inbox)
}

/// L'accès n'est gardé que si Gmail l'accepte.
#[tauri::command(async)]
fn connect_gmail(address: String, password: String) -> Result<(), String> {
    let gmail = Gmail { address: address.trim().into(), password: password.split_whitespace().collect() };
    mail::gmail(&gmail)?;
    secrets::write("gmail", &serde_json::to_string(&gmail).map_err(|e| e.to_string())?)
}

#[tauri::command(async)]
fn disconnect_gmail(mailbox: State<Mailbox>) -> Result<(), String> {
    mailbox.0.lock().map_err(|e| e.to_string())?.clear();
    secrets::delete("gmail")
}

#[tauri::command(async)]
fn summarize(id: String, found: State<Found>, mailbox: State<Mailbox>) -> Result<ai::Outcome, String> {
    let mail = mailbox.0.lock().map_err(|e| e.to_string())?.iter().find(|m| m.id == id).cloned().ok_or("Mail introuvable")?;
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    Ok(ai::summarize(&mail, &games))
}

#[tauri::command(async)]
fn release_ai() {
    ai::release();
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
        .manage(Mailbox::default())
        .invoke_handler(tauri::generate_handler![
            get_library,
            get_image,
            get_size,
            launch_game,
            open_link,
            open_mail_link,
            get_deals,
            get_details,
            get_mails,
            connect_gmail,
            disconnect_gmail,
            summarize,
            tonight,
            release_ai
        ])
        .run(tauri::generate_context!())
        .expect("la fenêtre n'a pas pu s'ouvrir");
}
