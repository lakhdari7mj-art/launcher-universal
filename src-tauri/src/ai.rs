//! Ollama, sur le PC. Jamais pendant un jeu, et le modèle quitte la mémoire ensuite.

use crate::games::{Game, Store};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::{Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant};
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

pub const OLLAMA: &str = "http://127.0.0.1:11434";
const DEFAULT_MODEL: &str = "gemma4:12b";
/// Mots que le modèle garde en tête, consignes et réponse comprises. La même valeur partout : en changer recharge le modèle.
const CONTEXT: u32 = 16384;

static ACTIVE_MODEL: OnceLock<RwLock<String>> = OnceLock::new();

pub fn current_model() -> String {
    ACTIVE_MODEL
        .get_or_init(|| RwLock::new(DEFAULT_MODEL.into()))
        .read()
        .map(|m| m.clone())
        .unwrap_or_else(|_| DEFAULT_MODEL.into())
}

pub fn set_model(model: &str) -> Result<String, String> {
    let clean = model.trim();
    if clean.is_empty() || clean.len() > 120 || clean.chars().any(|c| c.is_whitespace()) {
        return Err("Nom de modèle invalide.".into());
    }
    let lock = ACTIVE_MODEL.get_or_init(|| RwLock::new(DEFAULT_MODEL.into()));
    *lock.write().map_err(|e| e.to_string())? = clean.into();
    Ok(clean.into())
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OllamaStatus {
    pub online: bool,
    pub active_model: String,
    pub installed: Vec<String>,
    pub loaded: Vec<String>,
}

/// Vérifie rapidement si Ollama répond, les modèles installés et ceux en VRAM.
pub fn status(server: &str) -> OllamaStatus {
    let active_model = current_model();
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_millis(800))
        .timeout(Duration::from_millis(1800))
        .build();
    let Ok(tags) = agent.get(&format!("{server}/api/tags")).call().and_then(|r| r.into_json::<Value>().map_err(Into::into)) else {
        return OllamaStatus { online: false, active_model, installed: Vec::new(), loaded: Vec::new() };
    };
    let installed: Vec<String> = tags["models"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|m| m["name"].as_str().map(str::to_string))
        .collect();
    let loaded: Vec<String> = agent
        .get(&format!("{server}/api/ps"))
        .call()
        .ok()
        .and_then(|r| r.into_json::<Value>().ok())
        .and_then(|v| v["models"].as_array().cloned())
        .into_iter()
        .flatten()
        .filter_map(|m| m["name"].as_str().map(str::to_string))
        .collect();
    OllamaStatus { online: true, active_model, installed, loaded }
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum Outcome {
    Done(crate::notes::Note),
    Found { games: Vec<crate::finder::Suggestion> },
    Answered(crate::questions::Answer),
    /// L'IA a fini son tour. `calls` : les outils qu'elle demande.
    Said { calls: Vec<crate::chat::Call> },
    /// Un jeu tourne : on ne touche pas à la carte graphique.
    Playing,
    OllamaClosed,
    ModelMissing { model: String },
    Failed { reason: String },
}

fn normal(path: &str) -> String {
    path.replace('/', "\\").trim_end_matches('\\').to_lowercase()
}

/// Un programme appartient à un jeu s'il est dans son dossier, ou dans son paquet Windows.
fn belongs(exe: &str, game: &Game) -> bool {
    let exe = normal(exe);
    let folder = normal(&game.folder.to_string_lossy());
    let inside = !folder.is_empty() && !folder.ends_with("\\common") && exe.starts_with(&format!("{folder}\\"));
    let package = match game.store {
        Store::Xbox => game.id.strip_prefix("xbox:").map(|p| format!("\\{}_", p.to_lowercase())),
        Store::Steam => None,
    };
    inside || package.is_some_and(|p| exe.contains(&p))
}

/// Steam note l'identifiant du jeu en cours, et Windows signale les programmes en plein écran.
#[cfg(windows)]
fn windows_says_playing() -> bool {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    #[link(name = "shell32")]
    extern "system" {
        fn SHQueryUserNotificationState(state: *mut i32) -> i32;
    }
    const BUSY: i32 = 2;
    const FULL_SCREEN_3D: i32 = 3;
    let running: u32 = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Software\\Valve\\Steam")
        .and_then(|k| k.get_value("RunningAppID"))
        .unwrap_or(0);
    let mut state = 0;
    // SAFETY : la fonction écrit un entier dans la variable donnée.
    let ok = unsafe { SHQueryUserNotificationState(&mut state) } == 0;
    running != 0 || (ok && (state == BUSY || state == FULL_SCREEN_3D))
}

#[cfg(not(windows))]
fn windows_says_playing() -> bool {
    false
}

pub fn playing(games: &[Game]) -> bool {
    if windows_says_playing() {
        return true;
    }
    let mut system = System::new();
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().with_exe(UpdateKind::Always));
    system.processes().values().filter_map(|p| p.exe()).any(|exe| games.iter().any(|g| belongs(&exe.to_string_lossy(), g)))
}

/// Steam donne le numéro du jeu en cours, zéro sans jeu.
#[cfg(windows)]
fn steam_says() -> u32 {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    RegKey::predef(HKEY_CURRENT_USER).open_subkey("Software\\Valve\\Steam").and_then(|k| k.get_value("RunningAppID")).unwrap_or(0)
}

#[cfg(not(windows))]
fn steam_says() -> u32 {
    0
}

#[derive(Clone, Debug, Default)]
pub struct Current {
    pub name: Option<String>,
    pub since: Option<u64>,
    /// Ses programmes, pour compter ses images.
    pub programs: Vec<u32>,
}

/// Le nom du jeu en cours et l'heure de son lancement, s'ils sont connus. Une vidéo en plein écran n'est pas un jeu.
pub fn current(games: &[Game]) -> Option<Current> {
    let mut system = System::new();
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().with_exe(UpdateKind::Always));
    let first = |games: &[&Game]| {
        let running = system.processes().values().filter_map(|p| {
            let exe = p.exe()?.to_string_lossy().into_owned();
            games.iter().find(|g| belongs(&exe, g)).map(|g| (g.name.clone(), p.start_time(), p.pid().as_u32()))
        });
        let mut running: Vec<_> = running.collect();
        running.sort_by_key(|(_, since, _)| *since);
        let (name, since, _) = running.first()?.clone();
        let programs = running.iter().filter(|(n, ..)| *n == name).map(|(.., id)| *id).collect();
        Some(Current { name: Some(name), since: Some(since).filter(|s| *s > 0), programs })
    };
    let steam = steam_says();
    if steam != 0 {
        let game = games.iter().find(|g| g.id == format!("steam:{steam}"));
        return Some(game.and_then(|g| first(&[g])).unwrap_or_else(|| Current { name: game.map(|g| g.name.clone()), ..Default::default() }));
    }
    first(&games.iter().collect::<Vec<_>>())
}

/// Une question à l'IA, avec la forme exacte de la réponse attendue.
pub fn chat(temperature: f64, length: u32, format: Value, rules: &str, question: &str) -> Value {
    let mut request = talk(temperature, length, vec![json!({ "role": "system", "content": rules }), json!({ "role": "user", "content": question })]);
    request["stream"] = json!(false);
    request["format"] = format;
    request
}

/// Une conversation, dont la réponse arrive ligne par ligne.
pub fn talk(temperature: f64, length: u32, messages: Vec<Value>) -> Value {
    json!({
        "model": current_model(),
        "stream": true,
        "think": false,
        // Un filet de sécurité : `release` ou `rest` vident la mémoire avant.
        "keep_alive": if kept() { "5m" } else { "1m" },
        "options": { "temperature": temperature, "num_ctx": CONTEXT, "num_predict": length },
        "messages": messages
    })
}

/// Envoie la demande, ou dit ce qui manque.
pub fn send(agent: &ureq::Agent, server: &str, request: Value) -> Result<ureq::Response, Outcome> {
    let model = request["model"].as_str().map(str::to_string).unwrap_or_else(current_model);
    agent.post(&format!("{server}/api/chat")).send_json(request).map_err(|error| match error {
        ureq::Error::Status(404, _) => Outcome::ModelMissing { model },
        ureq::Error::Status(code, response) => {
            let text = response.into_json::<Value>().ok().and_then(|j| j["error"].as_str().map(str::to_string));
            Outcome::Failed { reason: text.unwrap_or(format!("erreur {code}")) }
        }
        ureq::Error::Transport(e) if e.kind() == ureq::ErrorKind::ConnectionFailed => Outcome::OllamaClosed,
        e => Outcome::Failed { reason: e.to_string() },
    })
}

/// Rend la réponse de l'IA, ou ce qui l'a empêchée de répondre.
pub fn ask(server: &str, question: Value) -> Result<Value, Outcome> {
    // Le premier appel charge le modèle depuis le disque, ce qui peut être long.
    let agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(2)).timeout(Duration::from_secs(180)).build();
    let json = send(&agent, server, question)?.into_json::<Value>().map_err(|e| Outcome::Failed { reason: e.to_string() })?;
    let text = json["message"]["content"].as_str().unwrap_or_default();
    let reason = if json["done_reason"] == "length" { "réponse trop longue" } else { "réponse illisible" };
    object(text).ok_or(Outcome::Failed { reason: reason.into() })
}

/// La fiche demandée, même entourée de texte : certaines versions d'Ollama n'imposent pas la forme de la réponse.
fn object(text: &str) -> Option<Value> {
    let (start, end) = (text.find('{')?, text.rfind('}')?);
    serde_json::from_str(text.get(start..=end)?).ok()
}

/// Le modèle reste prêt ce temps-là après la dernière question du chat : le charger prend une dizaine de secondes.
const KEEP: Duration = Duration::from_secs(5 * 60);
const WATCH: Duration = Duration::from_secs(4);

/// Jusqu'à quand le chat garde le modèle.
static KEPT: Mutex<Option<Instant>> = Mutex::new(None);

fn kept() -> bool {
    KEPT.lock().is_ok_and(|until| until.is_some_and(|t| t > Instant::now()))
}

/// Le chat s'en sert. Tant que le modèle est gardé, un jeu qui démarre le chasse, même si l'app est derrière.
pub fn keep(playing: impl Fn() -> bool + Send + 'static) {
    let Ok(mut until) = KEPT.lock() else { return };
    let watched = until.replace(Instant::now() + KEEP).is_some();
    drop(until);
    if watched {
        return;
    }
    std::thread::spawn(move || loop {
        std::thread::sleep(WATCH);
        if KEPT.lock().map_or(true, |until| until.is_none()) {
            return;
        }
        if playing() || !kept() {
            return release();
        }
    });
}

/// Un travail est fini : la mémoire est rendue, sauf si le chat est ouvert.
pub fn rest() {
    if !kept() {
        release();
    }
}

/// Libère tout de suite la mémoire de la carte graphique, chat ou pas : un jeu en a besoin.
pub fn release() {
    if let Ok(mut until) = KEPT.lock() {
        *until = None;
    }
    let agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(2)).timeout(Duration::from_secs(30)).build();
    let _ = agent.post(&format!("{OLLAMA}/api/generate")).send_json(json!({ "model": current_model(), "keep_alive": 0 }));
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;

    fn game(store: Store, id: &str, folder: &str) -> Game {
        Game { id: id.into(), name: String::new(), store, size_bytes: None, last_played: None, playtime_minutes: None, drive: String::new(), folder: folder.into(), launch: String::new(), header: None, hero: None, cover: None, logo: None }
    }

    /// Faux Ollama qui répond une fois, et rend la question reçue.
    pub fn serve(status: &'static str, answer: String) -> (String, std::thread::JoinHandle<Value>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let thread = std::thread::spawn(move || {
            let mut stream = listener.accept().unwrap().0;
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut length = 0;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if let Some(value) = line.to_lowercase().strip_prefix("content-length:") {
                    length = value.trim().parse().unwrap();
                }
                if line.trim().is_empty() {
                    break;
                }
            }
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            write!(stream, "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{answer}", answer.len()).unwrap();
            serde_json::from_slice(&body).unwrap()
        });
        (url, thread)
    }

    fn question() -> Value {
        chat(0.0, 10, json!({ "type": "object" }), "Règles", "Question")
    }

    #[test]
    fn asks_ollama_and_reads_the_answer() {
        let (url, thread) = serve("200 OK", json!({ "message": { "content": "{\"resume\":\"Bref\"}" } }).to_string());
        assert_eq!(ask(&url, question()), Ok(json!({ "resume": "Bref" })));
        let sent = thread.join().unwrap();
        let expected = current_model();
        assert_eq!((sent["model"].as_str(), sent["think"].as_bool(), sent["stream"].as_bool()), (Some(expected.as_str()), Some(false), Some(false)));
    }

    #[test]
    fn finds_the_answer_in_the_text() {
        assert_eq!(object("```json\n{\"a\":{\"b\":1}}\n```"), Some(json!({ "a": { "b": 1 } })));
        assert_eq!((object("} rien {"), object("{\"a\":")), (None, None));
    }

    #[test]
    fn explains_what_is_missing() {
        let (url, _thread) = serve("404 Not Found", "{\"error\":\"model not found\"}".into());
        assert_eq!(ask(&url, question()), Err(Outcome::ModelMissing { model: current_model() }));
        let free = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        assert_eq!(ask(&format!("http://{free}"), question()), Err(Outcome::OllamaClosed));
    }

    #[test]
    fn recognises_a_running_game() {
        let steam = game(Store::Steam, "steam:1", "d:/SteamLibrary/steamapps/common/Alpha");
        assert!(belongs("D:\\SteamLibrary\\steamapps\\common\\Alpha\\bin\\alpha.exe", &steam));
        assert!(!belongs("D:\\SteamLibrary\\steamapps\\common\\Alpha 2\\a.exe", &steam));
        assert!(!belongs("D:\\SteamLibrary\\steamapps\\common\\Beta\\b.exe", &game(Store::Steam, "steam:2", "D:\\SteamLibrary\\steamapps\\common\\")));
        assert!(belongs("C:\\Program Files\\WindowsApps\\Studio.Jeu_1.0_x64__8wek\\j.exe", &game(Store::Xbox, "xbox:Studio.Jeu", "C:\\XboxGames\\Jeu")));
    }
}
