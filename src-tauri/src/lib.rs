mod agenda;
mod ai;
mod alerts;
mod chat;
mod cleanup;
#[cfg(windows)]
mod com;
mod deals;
mod details;
#[cfg(test)]
mod eval;
mod finder;
mod frames;
mod games;
mod hands;
mod http;
mod island;
mod logos;
mod mail;
mod mcp;
mod media;
mod mic;
mod notes;
mod owned;
mod outlook;
mod perf;
mod power;
mod questions;
mod reading;
mod secrets;
mod shelf;
mod shortcuts;
mod skills;
mod stats;
mod spotify;
mod steam;
mod switches;
mod times;
mod upcoming;
mod vdf;
mod weather;
mod wishlist;
mod xbox;

use games::Game;
use mail::{Gmail, Mail};
use serde::Serialize;
use outlook::Outlook;
use shortcuts::{App, Kind, Shortcut};
use stats::Journal;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use sysinfo::Disks;
use tauri::{ipc::{Channel, Response}, Manager, State};
use wishlist::{Settings, Wish};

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

fn installed(steam_root: Option<&Path>, mounts: &[PathBuf]) -> Vec<Game> {
    let mut games = steam_root.map(steam::games).unwrap_or_default();
    games.extend(xbox::games(mounts));
    games
}

/// `async` : l'analyse se fait hors du fil de la fenêtre, qui reste fluide.
#[tauri::command(async)]
fn get_library(found: State<Found>) -> Result<Library, String> {
    let disks = Disks::new_with_refreshed_list();
    let mounts: Vec<PathBuf> = disks.iter().map(|d| d.mount_point().to_path_buf()).collect();
    let steam_root = steam::root();
    let games = installed(steam_root.as_deref(), &mounts);
    let drives = disks
        .iter()
        .map(|d| Drive { name: games::drive_of(d.mount_point()), total: d.total_space(), free: d.available_space() })
        .filter(|d| games.iter().any(|g| g.drive == d.name))
        .collect();
    *found.0.lock().map_err(|e| e.to_string())? = games.clone();
    Ok(Library { games, drives, steam_found: steam_root.is_some() })
}

/// L'image en hauteur d'un jeu, s'il en a une.
#[tauri::command(async)]
fn get_game_cover(id: String, found: State<Found>) -> Result<Response, String> {
    let file = found.game(&id)?.cover.ok_or("Aucune image")?;
    std::fs::read(file).map(Response::new).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn get_image(id: String, hero: bool, found: State<Found>) -> Result<Response, String> {
    let game = found.game(&id)?;
    let file = if hero { game.hero.or(game.header) } else { game.header.or(game.hero) };
    let file = file.ok_or("Aucune image")?;
    std::fs::read(file).map(Response::new).map_err(|e| e.to_string())
}

/// Le nom du jeu dessiné par son studio, s'il existe.
#[tauri::command(async)]
fn get_logo(id: String, app: tauri::AppHandle, found: State<Found>) -> Result<Response, String> {
    let game = found.game(&id)?;
    logos::find(&game, &cache_file(&app, "fiches.json")?, &cache_file(&app, "logos")?, now())?.map(Response::new).ok_or_else(|| "Aucun logo".into())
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

/// Demandé au retour sur la fenêtre : les animations restent arrêtées pendant une partie.
#[tauri::command(async)]
fn game_running(found: State<Found>) -> Result<bool, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    Ok(ai::playing(&games))
}

/// L'îlot, en haut de l'écran.
#[tauri::command(async)]
fn set_island(on: bool, app: tauri::AppHandle) -> Result<(), String> {
    if on { island::open(&app) } else { island::close(&app) }
}

/// `zones` : les parties dessinées. Sans zone, l'îlot se cache.
#[tauri::command]
fn shape_island(zones: Vec<island::Zone>, window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != island::LABEL {
        return Err("Réservé à l’îlot".into());
    }
    if zones.is_empty() {
        island::show(&window, false);
        return Ok(());
    }
    island::shape(&window, &zones)?;
    island::show(&window, true);
    Ok(())
}

#[tauri::command(async)]
fn get_cover_state(window: tauri::WebviewWindow) -> island::Cover {
    island::cover_now(&window)
}

/// Les programmes du jeu en cours, pour compter ses images.
#[derive(Default)]
struct GamePrograms(Mutex<Vec<u32>>);

#[tauri::command(async)]
fn game_now(found: State<Found>, programs: State<GamePrograms>) -> Result<Option<island::Playing>, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    let now = island::playing(&games);
    *programs.0.lock().map_err(|e| e.to_string())? = now.as_ref().map(|p| p.programs.clone()).unwrap_or_default();
    Ok(now)
}

/// Demandé par l'îlot tant qu'il montre une partie. Sans demande, la mesure s'arrête d'elle-même.
#[tauri::command(async)]
fn get_frames(programs: State<GamePrograms>) -> Result<frames::Reading, String> {
    let known = programs.0.lock().map_err(|e| e.to_string())?.clone();
    // Steam annonce un jeu que l'app ne connaît pas encore : celui qui est devant.
    let list = if known.is_empty() { island::front_program().into_iter().collect() } else { known };
    Ok(frames::read(&list))
}

#[tauri::command(async)]
fn frames_allowed() -> bool {
    frames::allowed()
}

/// Windows demande son accord à la personne.
#[tauri::command(async)]
fn allow_frames() -> Result<(), String> {
    frames::ask()
}

#[tauri::command(async)]
fn get_downloads() -> Vec<steam::Download> {
    steam::root().map(|root| steam::downloads(&root)).unwrap_or_default()
}

#[tauri::command(async)]
fn get_mic() -> mic::Mic {
    mic::read()
}

#[tauri::command(async)]
fn get_shelf(shelf: State<shelf::Shelf>) -> Result<Vec<shelf::Kept>, String> {
    shelf.list()
}

/// Les fichiers déposés sur l'îlot par la personne.
#[tauri::command(async)]
fn add_to_shelf(paths: Vec<std::path::PathBuf>, window: tauri::WebviewWindow, shelf: State<shelf::Shelf>) -> Result<Vec<shelf::Kept>, String> {
    if window.label() != island::LABEL {
        return Err("Réservé à l’îlot".into());
    }
    shelf.add(paths)
}

#[tauri::command(async)]
fn clear_shelf(place: Option<usize>, shelf: State<shelf::Shelf>) -> Result<(), String> {
    shelf.forget(place)
}

/// Sur le fil de la fenêtre, le temps du geste.
#[tauri::command]
fn drag_from_shelf(place: Option<usize>, window: tauri::WebviewWindow, shelf: State<shelf::Shelf>) -> Result<bool, String> {
    let dropped = shelf::drag_out(&window, &shelf.paths(place)?)?;
    if dropped {
        shelf.forget(place)?;
    }
    Ok(dropped)
}

/// Remet Everdock devant, depuis l'îlot.
#[tauri::command]
fn show_everdock(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Seuls ces sites peuvent être ouverts, dans le navigateur habituel.
const SITES: &[&str] = &[
    "https://store.steampowered.com/",
    "https://store.epicgames.com/",
    "https://mail.google.com/",
    "https://outlook.live.com/",
    "https://portal.azure.com/",
    "https://azure.microsoft.com/",
    "https://entra.microsoft.com/",
    "https://myaccount.google.com/",
    "https://calendar.google.com/calendar/u/0/r/settings",
    "https://www.metacritic.com/",
    "https://howlongtobeat.com/",
    "https://steamcommunity.com/my/edit/settings",
    "https://www.igdb.com/",
    "https://dev.twitch.tv/console",
    "https://www.twitch.tv/settings/security",
    "https://open-meteo.com/",
    "https://open.spotify.com/",
    "https://developer.spotify.com/personal",
    "https://developer.spotify.com/dashboard",
];

#[tauri::command(async)]
fn open_link(url: String) -> Result<(), String> {
    if !SITES.iter().chain(&outlook::DEVICE_PAGES).any(|site| url.starts_with(site)) || url.chars().any(|c| c.is_whitespace() || c == '"') {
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
    deals::fetch(&games, &known(&app, &games)?, &cache_file(&app, "genres.json")?, now())
}

#[tauri::command(async)]
fn get_details(id: String, app: tauri::AppHandle, found: State<Found>) -> Result<Option<details::Details>, String> {
    details::fetch(&found.game(&id)?, &cache_file(&app, "fiches.json")?, now())
}

const OWNED: &str = "possedes.json";

/// Nom et image de jeux Steam, gardés sur le disque. Sans internet, les nouveaux restent sans nom.
fn titled(app: &tauri::AppHandle, ids: &[u64]) -> Result<HashMap<u64, stats::Title>, String> {
    let file = cache_file(app, "titres.json")?;
    let mut known: HashMap<u64, stats::Title> = std::fs::read(&file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let missing: Vec<u64> = ids.iter().copied().filter(|id| !known.contains_key(id)).collect();
    if let Some(new) = (!missing.is_empty()).then(|| wishlist::titles(&missing)).and_then(Result::ok) {
        known.extend(new);
        if let Ok(bytes) = serde_json::to_vec(&known) {
            let _ = wishlist::replace(&file, &bytes);
        }
    }
    known.retain(|id, _| ids.contains(id));
    Ok(known)
}

/// Les jeux Steam déjà lancés qui ne sont plus installés, du plus au moins joué.
fn elsewhere(app: &tauri::AppHandle, installed: &[Game]) -> Result<Vec<String>, String> {
    let Some(root) = steam::root() else { return Ok(Vec::new()) };
    let mut played: Vec<_> = steam::play_history(&root).into_iter().filter(|(id, _)| installed.iter().all(|g| g.id != format!("steam:{id}"))).collect();
    played.sort_by_key(|(_, p)| std::cmp::Reverse(p.total));
    let ids: Vec<u64> = played.into_iter().map(|(id, _)| id).collect();
    let mut titles = titled(app, &ids)?;
    Ok(ids.iter().filter_map(|id| Some(titles.remove(id)?.name)).collect())
}

fn known(app: &tauri::AppHandle, installed: &[Game]) -> Result<owned::Known, String> {
    let steam = steam::root().map(|root| steam::library(&root)).unwrap_or_default();
    Ok(owned::Known::new(installed, steam, &elsewhere(app, installed)?, &owned::marks(&cache_file(app, OWNED)?)))
}

/// Les noms des jeux possédés mais pas installés, pour le chat.
#[tauri::command(async)]
fn get_owned(app: tauri::AppHandle, found: State<Found>) -> Result<Vec<String>, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    let mut names = elsewhere(&app, &games)?;
    for mark in owned::marks(&cache_file(&app, OWNED)?) {
        if !names.contains(&mark.name) {
            names.push(mark.name);
        }
    }
    Ok(names)
}

/// « Je l'ai déjà », ou son annulation.
#[tauri::command(async)]
fn own_game(id: Option<u64>, name: String, owned: bool, app: tauri::AppHandle) -> Result<(), String> {
    owned::mark(&cache_file(&app, OWNED)?, owned::Mark { id, name: name.chars().take(200).collect() }, owned)
}

/// Des jeux du magasin Steam que la personne n'a pas. `seen` : ceux déjà proposés pour cette demande.
#[tauri::command(async)]
fn find_games(wish: String, seen: Vec<u64>, app: tauri::AppHandle, found: State<Found>) -> Result<ai::Outcome, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    let mut loved: Vec<&Game> = games.iter().collect();
    loved.sort_by_key(|g| std::cmp::Reverse(g.playtime_minutes.unwrap_or(0)));
    let loved: Vec<String> = loved.iter().take(6).map(|g| g.name.clone()).chain(elsewhere(&app, &games)?.into_iter().take(4)).collect();
    Ok(finder::find(&wish, &loved, &known(&app, &games)?, &seen, &cache_file(&app, "etiquettes.json")?, || ai::playing(&games)))
}

/// `offset` : décalage de l'heure du PC, en minutes. `None` sans compte Steam sur ce PC.
#[tauri::command(async)]
fn get_stats(offset: i64, app: tauri::AppHandle, found: State<Found>) -> Result<Option<stats::Stats>, String> {
    let Some(root) = steam::root() else { return Ok(None) };
    let Some(account) = steam::steam_id(&root) else { return Ok(None) };
    let played = steam::play_history(&root);
    let file = cache_file(&app, &format!("temps-{account}.json"))?;
    let mut journal = Journal::load(&file);
    journal.record(&played, now(), offset * 60);
    journal.save(&file)?;
    let mut stats = journal.stats(&played, steam::achievements(&root));

    let here: Vec<String> = found.0.lock().map_err(|e| e.to_string())?.iter().map(|g| g.id.clone()).collect();
    let others: Vec<u64> = stats.ids().into_iter().filter(|id| !here.contains(&format!("steam:{id}"))).collect();
    stats.others = titled(&app, &others)?;
    Ok(Some(stats))
}

#[derive(Default, Serialize)]
struct GameTimes {
    connected: bool,
    /// Jeu cherché mais sans durée : `None`. Jeu pas encore cherché : absent.
    times: HashMap<String, Option<times::Times>>,
    error: Option<String>,
}

#[tauri::command(async)]
fn get_times(app: tauri::AppHandle, found: State<Found>) -> Result<GameTimes, String> {
    let Some(key) = secrets::read("igdb").and_then(|s| serde_json::from_str::<times::Key>(&s).ok()) else { return Ok(GameTimes::default()) };
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    let pages = cache_file(&app, "fiches.json")?;
    let (times, error) = times::fetch(&games, &key, &cache_file(&app, "durees.json")?, now(), |g| details::steam_page(g, &pages));
    Ok(GameTimes { connected: true, times, error })
}

/// La clé n'est gardée que si Twitch l'accepte.
#[tauri::command(async)]
fn connect_igdb(id: String, secret: String) -> Result<(), String> {
    let key = times::Key { id: id.trim().into(), secret: secret.trim().into() };
    times::check(&key)?;
    secrets::write("igdb", &serde_json::to_string(&key).map_err(|e| e.to_string())?)
}

#[tauri::command(async)]
fn disconnect_igdb() -> Result<(), String> {
    secrets::delete("igdb")
}

/// Prochaines sorties proches des jeux les plus joués. Un jeu Xbox compte si sa fiche Steam est déjà connue.
#[tauri::command(async)]
fn get_upcoming(app: tauri::AppHandle, found: State<Found>) -> Result<Vec<upcoming::Release>, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    let cache = cache_file(&app, "fiches.json")?;
    upcoming::fetch(&upcoming::favourites(&games, |g| details::steam_page(g, &cache)), steam::root().as_deref().and_then(steam::steam_id), &known(&app, &games)?, now())
}

const WISHES: &str = "souhaits.json";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Wishlist {
    alerts: bool,
    /// Faux si aucun compte Steam n'est trouvé sur ce PC.
    steam_found: bool,
    /// Absent si la liste est privée ou vide.
    wishes: Option<Vec<Wish>>,
}

fn this_exe() -> Result<String, String> {
    Ok(std::env::current_exe().map_err(|e| e.to_string())?.to_string_lossy().into_owned())
}

#[tauri::command(async)]
fn get_wishlist(app: tauri::AppHandle) -> Result<Wishlist, String> {
    let file = cache_file(&app, WISHES)?;
    let mut settings = Settings::read(&file);
    // Lu à chaque ouverture. Une autre copie du .exe a activé les alertes : la tâche doit lancer celle-ci.
    if settings.alerts && this_exe()? != settings.exe {
        // Un refus de Windows n'empêche pas de montrer la liste : nouvel essai à la prochaine ouverture.
        let _ = set_alerts_in(&mut settings, &file, true);
    }
    let steam_id = steam::root().as_deref().and_then(steam::steam_id);
    let wishes = steam_id.map_or(Ok(None), |id| wishlist::fetch(id, &settings.targets))?;
    Ok(Wishlist { alerts: settings.alerts, steam_found: steam_id.is_some(), wishes })
}

/// `price` absent : toute promo compte.
#[tauri::command(async)]
fn set_target(id: u64, price: Option<f64>, app: tauri::AppHandle) -> Result<(), String> {
    let file = cache_file(&app, WISHES)?;
    let mut settings = Settings::read(&file);
    match price.filter(|p| p.is_finite() && *p >= 0.0) {
        Some(price) => settings.targets.insert(id, price),
        None => settings.targets.remove(&id),
    };
    settings.write(&file)
}

fn set_alerts_in(settings: &mut Settings, file: &Path, on: bool) -> Result<(), String> {
    if on {
        settings.exe = this_exe()?;
        alerts::schedule(&settings.exe, file.parent().ok_or("Dossier introuvable")?)?;
    } else {
        alerts::unschedule()?;
    }
    settings.alerts = on;
    settings.write(file)
}

/// `shown` : les promos déjà affichées dans l'app, qu'il est inutile d'annoncer de nouveau.
#[tauri::command(async)]
fn set_alerts(on: bool, shown: HashMap<u64, f64>, app: tauri::AppHandle) -> Result<(), String> {
    let file = cache_file(&app, WISHES)?;
    let mut settings = Settings::read(&file);
    if on {
        settings.told = shown;
        settings.checked = now();
    }
    set_alerts_in(&mut settings, &file, on)?;
    if on {
        // Une notification refusée par Windows n'empêche pas les alertes.
        let _ = alerts::confirm(file.parent().ok_or("Dossier introuvable")?);
    }
    Ok(())
}

/// Lancé par Windows, sans fenêtre. Ne fait rien pendant une partie : la vérification suivante s'en charge.
fn check_wishlist(identifier: &str) -> Result<(), String> {
    let folder = PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("Dossier introuvable")?).join(identifier);
    let file = folder.join(WISHES);
    let settings = Settings::read(&file);
    if !settings.alerts || now() - settings.checked < alerts::CHECK_EVERY {
        return Ok(());
    }
    let Some(root) = steam::root() else { return Ok(()) };
    let mounts: Vec<PathBuf> = Disks::new_with_refreshed_list().iter().map(|d| d.mount_point().to_path_buf()).collect();
    if ai::playing(&installed(Some(&root), &mounts)) {
        return Ok(());
    }
    let Some(id) = steam::steam_id(&root) else { return Ok(()) };
    let wishes = wishlist::fetch(id, &settings.targets)?;
    // Relu après l'attente du réseau : l'app a pu changer un prix entre-temps.
    let mut settings = Settings::read(&file);
    settings.checked = now();
    let Some(wishes) = wishes else { return settings.write(&file) };
    let news = settings.news(&wishes);
    settings.write(&file)?;
    alerts::announce(&news, &folder)
}

/// Derniers mails lus : l'IA ne résume que ceux-là.
#[derive(Default)]
struct Mailbox(Mutex<Vec<Mail>>);

/// Mails plus anciens, lus une fois pour les dépenses et les abonnements.
#[derive(Default)]
struct Archive(Mutex<Vec<Mail>>);

#[derive(Default, Serialize)]
struct Inbox {
    /// Adresse Gmail connectée.
    gmail: Option<String>,
    outlook: bool,
    mails: Vec<Mail>,
    error: Option<String>,
}

fn saved_gmail() -> Option<Gmail> {
    secrets::read("gmail").and_then(|s| serde_json::from_str(&s).ok())
}

/// Cherche dans les deux boîtes. Une boîte en panne ne prive pas de l'autre, mais la réponse le dit.
fn search_boxes(plan: &questions::Plan, limit: usize) -> Result<questions::Found, String> {
    let (gmail, outlook) = (saved_gmail(), saved_outlook());
    if gmail.is_none() && outlook.is_none() {
        return Err("Aucune boîte mail n’est connectée".into());
    }
    let mut answer = questions::Found::default();
    if let Some(gmail) = &gmail {
        match mail::search(gmail, &questions::query(plan), limit) {
            Ok((mails, count)) => (answer.mails, answer.count) = (mails, count),
            Err(_) if outlook.is_some() => answer.missing = Some("Gmail"),
            Err(e) => return Err(e),
        }
    }
    if outlook.is_some() {
        let more = open_outlook().and_then(|token| outlook::search(&token, &plan.words, &day(plan.from), &day(plan.to), limit, mail::SEARCH_BYTES));
        match more {
            Ok(more) => {
                answer.count += more.len();
                answer.mails.extend(more);
                answer.mails.sort_by_key(|m| std::cmp::Reverse(m.date));
            }
            Err(_) if gmail.is_some() && answer.missing.is_none() => answer.missing = Some("Outlook"),
            Err(e) => return Err(e),
        }
    }
    Ok(answer)
}

/// Les mails qui contiennent ces mots, pour l'IA du chat. `from` et `to` : « AAAA-MM-JJ », compris.
#[tauri::command(async)]
fn search_mails(words: Vec<String>, today: String, from: Option<String>, to: Option<String>) -> Result<questions::Excerpts, String> {
    questions::excerpts(&words, &today, from.as_deref(), to.as_deref(), search_boxes)
}

/// Un total sur des mois que l'app n'a pas encore lus. `today` : la date du PC, « AAAA-MM-JJ ».
#[tauri::command(async)]
fn total_mails(question: String, today: String, from: String, to: String, found: State<Found>) -> Result<ai::Outcome, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    Ok(questions::total(&question, &today, &questions::Period { from, to }, || ai::playing(&games), |question| ai::ask(ai::OLLAMA, question), search_boxes))
}

#[tauri::command(async)]
fn get_mails(mailbox: State<Mailbox>) -> Result<Inbox, String> {
    let mut inbox = Inbox::default();
    let (gmail, outlook) = (saved_gmail(), saved_outlook());
    let since = format!("{}T00:00:00Z", day(now() - 14 * 86400));
    // Les deux boîtes en même temps. Si l'une ne répond pas, l'autre s'affiche quand même.
    let (first, second) = std::thread::scope(|scope| {
        let second = outlook.is_some().then(|| scope.spawn(|| open_outlook().and_then(|token| outlook::inbox(&token, &since))));
        (gmail.as_ref().map(mail::gmail), second.map(|s| s.join().unwrap_or_else(|_| Err("Lecture d’Outlook impossible".into()))))
    });
    for read in [first, second].into_iter().flatten() {
        match read {
            Ok(mails) => inbox.mails.extend(mails),
            Err(e) => inbox.error = Some(e),
        }
    }
    inbox.mails.sort_by_key(|m| std::cmp::Reverse(m.date));
    inbox.gmail = gmail.map(|g| g.address);
    inbox.outlook = outlook.is_some();
    if !inbox.mails.is_empty() || inbox.error.is_none() {
        *mailbox.0.lock().map_err(|e| e.to_string())? = inbox.mails.clone();
    }
    Ok(inbox)
}

const BUYING: [&str; 19] = ["colis", "livraison", "expedie", "expedition", "delivery", "delivered", "shipped", "facture", "commande", "recu", "paiement", "achat", "prelevement", "remboursement", "abonnement", "invoice", "receipt", "order", "payment"];
const SUBSCRIBING: [&str; 10] = ["abonnement", "prelevement", "mensualite", "forfait", "renouvellement", "echeance", "subscription", "renewal", "membership", "resiliation"];
/// Le texte suffit : ces mails ne sont pas affichés.
const OLDER_BYTES: usize = 60_000;

/// Les mails d'achat depuis `from`, ou les mails d'abonnement, tous arrivés avant `to`. En secondes depuis 1970.
#[tauri::command(async)]
fn get_older_mails(from: i64, to: i64, subscriptions: bool, archive: State<Archive>) -> Result<Vec<Mail>, String> {
    let words = if subscriptions { SUBSCRIBING.as_slice() } else { BUYING.as_slice() };
    let limit = if subscriptions { 150 } else { 300 };
    let mut mails = Vec::new();
    if let Some(gmail) = saved_gmail() {
        let query = format!("{{{}}} after:{from} before:{to} -in:sent -in:drafts -category:promotions -category:social", words.join(" "));
        mails = mail::search_in(&gmail, &query, limit, OLDER_BYTES)?.0;
    }
    if saved_outlook().is_some() {
        let words: Vec<String> = words.iter().map(|w| w.to_string()).collect();
        mails.extend(outlook::search(&open_outlook()?, &words, &day(from), &day(to), limit, OLDER_BYTES)?.into_iter().filter(|m| m.date >= from && m.date < to));
    }
    for mail in &mut mails {
        mail.html = None;
    }
    let mut all = archive.0.lock().map_err(|e| e.to_string())?;
    let new: Vec<Mail> = mails.iter().filter(|m| all.iter().all(|a| a.id != m.id)).cloned().collect();
    all.extend(new);
    // L'interface n'a besoin que de l'en-tête : l'IA lit le texte d'ici.
    Ok(mails.into_iter().map(|m| Mail { body: String::new(), ..m }).collect())
}

/// Un mail en entier, pour l'afficher : celui de la boîte, sinon relu à sa source.
#[tauri::command(async)]
fn read_mail(id: String, link: String, mailbox: State<Mailbox>, archive: State<Archive>) -> Result<Mail, String> {
    let find = |list: &Mutex<Vec<Mail>>| list.lock().ok()?.iter().find(|m| m.id == id).cloned();
    if let Some(mail) = find(&mailbox.0) {
        return Ok(mail);
    }
    let read = match id.strip_prefix("outlook:") {
        Some(number) => open_outlook().and_then(|token| outlook::one(&token, number)),
        None => saved_gmail().ok_or("Gmail n’est pas connecté".to_string()).and_then(|account| mail::one(&account, &link)),
    };
    // Sans réseau, le texte déjà lu pour l'IA vaut mieux que rien.
    read.map(|mail| Mail { id: id.clone(), ..mail }).or_else(|e| find(&archive.0).ok_or(e))
}

/// « AAAA-MM-JJ », à l'heure de Londres : une recherche n'a pas besoin de mieux.
fn day(time: i64) -> String {
    let date = mail_parser::DateTime::from_timestamp(time);
    format!("{:04}-{:02}-{:02}", date.year, date.month, date.day)
}

fn saved_outlook() -> Option<Outlook> {
    secrets::read("outlook").and_then(|s| serde_json::from_str(&s).ok())
}

fn keep_outlook(account: &Outlook) -> Result<(), String> {
    secrets::write("outlook", &serde_json::to_string(account).map_err(|e| e.to_string())?)
}

/// Microsoft renouvelle l'accès durable à chaque fois : le nouveau remplace l'ancien.
fn open_outlook() -> Result<String, String> {
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().map_err(|e| e.to_string())?;
    let account = saved_outlook().ok_or("Outlook n’est pas connecté")?;
    let (token, renewed) = outlook::open(&account)?;
    if renewed != account {
        keep_outlook(&renewed)?;
    }
    Ok(token)
}

#[derive(Default)]
struct Joining(Mutex<Option<outlook::Pending>>);

/// Demande un code à Microsoft, à taper sur sa page.
#[tauri::command(async)]
fn start_outlook(client_id: String, joining: State<Joining>) -> Result<outlook::Code, String> {
    let (pending, code) = outlook::start(&client_id)?;
    *joining.0.lock().map_err(|e| e.to_string())? = Some(pending);
    Ok(code)
}

/// Vrai quand la personne a fini chez Microsoft.
#[tauri::command(async)]
fn finish_outlook(joining: State<Joining>) -> Result<bool, String> {
    let pending = joining.0.lock().map_err(|e| e.to_string())?.clone().ok_or("Recommence la connexion.")?;
    let Some(account) = outlook::finish(&pending)? else { return Ok(false) };
    keep_outlook(&account)?;
    *joining.0.lock().map_err(|e| e.to_string())? = None;
    Ok(true)
}

#[tauri::command(async)]
fn disconnect_outlook(mailbox: State<Mailbox>) -> Result<(), String> {
    mailbox.0.lock().map_err(|e| e.to_string())?.retain(|m| !m.id.starts_with("outlook:"));
    secrets::delete("outlook")
}

/// `turn` change quand la personne ferme la fenêtre de connexion : l'attente en cours s'arrête.
#[derive(Default)]
struct Spotify {
    access: Mutex<Option<spotify::Access>>,
    turn: AtomicU64,
}

fn saved_spotify() -> Option<spotify::Account> {
    secrets::read("spotify").and_then(|s| serde_json::from_str(&s).ok())
}

fn keep_spotify(account: &spotify::Account) -> Result<(), String> {
    secrets::write("spotify", &serde_json::to_string(account).map_err(|e| e.to_string())?)
}

impl Spotify {
    fn token(&self) -> Result<String, String> {
        let mut access = self.access.lock().map_err(|e| e.to_string())?;
        if let Some(open) = access.as_ref().filter(|a| a.until > Instant::now()) {
            return Ok(open.token.clone());
        }
        let account = saved_spotify().ok_or("Spotify n’est pas connecté")?;
        let (open, renewed) = spotify::renew(&account)?;
        if renewed != account {
            keep_spotify(&renewed)?;
        }
        Ok(access.insert(open).token.clone())
    }
}

/// `None` si Spotify n'est pas connecté.
#[tauri::command(async)]
fn get_playlists(state: State<Spotify>) -> Result<Option<Vec<spotify::Playlist>>, String> {
    if saved_spotify().is_none() {
        return Ok(None);
    }
    spotify::playlists(&state.token()?).map(Some)
}

#[tauri::command(async)]
fn get_tracks(playlist: Option<String>, page: usize, state: State<Spotify>) -> Result<spotify::Tracks, String> {
    spotify::tracks(&state.token()?, playlist.as_deref(), page)
}

#[tauri::command(async)]
fn search_spotify(words: String, state: State<Spotify>) -> Result<spotify::Found, String> {
    spotify::search(&state.token()?, &words)
}

#[tauri::command(async)]
fn get_queue(state: State<Spotify>) -> Result<Vec<spotify::Track>, String> {
    spotify::queue(&state.token()?)
}

#[tauri::command(async)]
fn add_to_queue(uri: String, state: State<Spotify>) -> Result<(), String> {
    spotify::enqueue(&state.token()?, &uri)
}

#[tauri::command(async)]
fn play_spotify(order: spotify::Order, state: State<Spotify>) -> Result<(), String> {
    let pc = std::env::var("COMPUTERNAME").unwrap_or_default();
    spotify::play(&state.token()?, &order, &pc, || std::process::Command::new("explorer.exe").arg("spotify:").spawn().map(|_| ()).map_err(|e| e.to_string()))
}

/// Ouvre la page de Spotify et attend que la personne ait accepté.
#[tauri::command(async)]
fn connect_spotify(client_id: String, state: State<Spotify>) -> Result<(), String> {
    let joining = spotify::start(&client_id)?;
    let turn = state.turn.fetch_add(1, Ordering::SeqCst) + 1;
    browse(&joining.url)?;
    let (account, access) = spotify::finish(joining, || state.turn.load(Ordering::SeqCst) != turn)?;
    keep_spotify(&account)?;
    *state.access.lock().map_err(|e| e.to_string())? = Some(access);
    Ok(())
}

#[tauri::command]
fn cancel_spotify(state: State<Spotify>) {
    state.turn.fetch_add(1, Ordering::SeqCst);
}

#[tauri::command(async)]
fn disconnect_spotify(state: State<Spotify>) -> Result<(), String> {
    *state.access.lock().map_err(|e| e.to_string())? = None;
    secrets::delete("spotify")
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
    mailbox.0.lock().map_err(|e| e.to_string())?.retain(|m| m.id.starts_with("outlook:"));
    secrets::delete("gmail")
}

#[tauri::command(async)]
fn summarize(id: String, received: String, known: Option<String>, found: State<Found>, mailbox: State<Mailbox>, archive: State<Archive>) -> Result<ai::Outcome, String> {
    let find = |list: &Mutex<Vec<Mail>>| list.lock().ok()?.iter().find(|m| m.id == id).cloned();
    let mail = find(&mailbox.0).or_else(|| find(&archive.0)).ok_or("Mail introuvable")?;
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    Ok(notes::take(&mail, &received, known.as_deref(), &games))
}

#[derive(Default, Serialize)]
struct Agenda {
    connected: bool,
    /// Un texte iCal par agenda, réduit aux dates demandées.
    calendars: Vec<String>,
    error: Option<String>,
}

fn saved_agendas() -> Vec<String> {
    secrets::read("agenda").and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

/// `from` et `to` : « AAAAMMJJ ».
#[tauri::command(async)]
fn get_agenda(from: String, to: String) -> Agenda {
    let saved = saved_agendas();
    let mut agenda = Agenda { connected: !saved.is_empty(), ..Agenda::default() };
    for address in saved {
        match agenda::fetch(&address) {
            Ok(text) => agenda.calendars.push(agenda::trim(&text, &from, &to)),
            Err(e) => agenda.error = Some(e),
        }
    }
    agenda
}

/// Ajoute un agenda. L'adresse n'est gardée que si Google l'accepte.
#[tauri::command(async)]
fn connect_agenda(address: String) -> Result<(), String> {
    const MOST: usize = 6;
    let address = agenda::check(&address)?;
    let mut saved = saved_agendas();
    if saved.contains(&address) {
        return Err("Cet agenda est déjà connecté.".into());
    }
    if saved.len() >= MOST {
        return Err(format!("L’app lit {MOST} agendas au plus."));
    }
    agenda::fetch(&address)?;
    saved.push(address);
    secrets::write("agenda", &serde_json::to_string(&saved).map_err(|e| e.to_string())?)
}

#[tauri::command(async)]
fn disconnect_agenda() -> Result<(), String> {
    secrets::delete("agenda")
}

/// Numéro de la réponse en cours. Il change à chaque nouvelle question ou à l'arrêt, et la réponse d'avant se tait.
#[derive(Default)]
struct Talk(AtomicU64);

/// Un tour de conversation : l'IA répond, ou demande des outils que l'interface exécute avant le tour suivant.
#[tauri::command(async)]
fn converse(messages: Vec<serde_json::Value>, tools: serde_json::Value, pieces: Channel<String>, talk: State<Talk>, found: State<Found>) -> Result<ai::Outcome, String> {
    let mine = talk.0.fetch_add(1, Ordering::Relaxed) + 1;
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    let stopped = || talk.0.load(Ordering::Relaxed) != mine;
    hold_ai(&games);
    let outcome = chat::converse(ai::OLLAMA, messages, &tools, || ai::playing(&games), stopped, |text| {
        let _ = pieces.send(text.into());
    });
    if outcome == ai::Outcome::Playing {
        ai::release();
    }
    Ok(outcome)
}

#[tauri::command(async)]
fn get_ollama_status() -> ai::OllamaStatus {
    ai::status(ai::OLLAMA)
}

#[tauri::command(async)]
fn set_ollama_model(model: String, app: tauri::AppHandle) -> Result<String, String> {
    // L'ancien modèle rend sa mémoire : deux à la fois ne tiennent pas sur la carte graphique.
    if model.trim() != ai::current_model() {
        ai::release();
    }
    let saved = ai::set_model(&model)?;
    if let Ok(file) = cache_file(&app, "ollama-model.txt") {
        let _ = std::fs::write(file, &saved);
    }
    Ok(saved)
}

/// Garde le modèle prêt pour le chat, jusqu'au prochain jeu.
fn hold_ai(games: &[Game]) {
    if !ai::playing(games) {
        let games = games.to_vec();
        ai::keep(move || ai::playing(&games));
    }
}

/// Le chat s'ouvre : le modèle se charge pendant que la personne écrit.
#[tauri::command(async)]
fn warm_chat(messages: Vec<serde_json::Value>, tools: serde_json::Value, found: State<Found>) -> Result<(), String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    if !ai::playing(&games) {
        hold_ai(&games);
        chat::warm(ai::OLLAMA, messages, &tools);
    }
    Ok(())
}

#[tauri::command]
fn stop_chat(talk: State<Talk>) {
    talk.0.fetch_add(1, Ordering::Relaxed);
}

#[tauri::command(async)]
fn release_ai() {
    ai::release();
}

/// Les mails sont lus. Le chat garde le modèle s'il est ouvert.
#[tauri::command(async)]
fn rest_ai() {
    ai::rest();
}

#[derive(Default)]
struct Watch {
    monitor: Mutex<perf::Monitor>,
    programs: Mutex<perf::Programs>,
}

#[tauri::command(async)]
fn get_perf(watch: State<Watch>) -> Result<perf::Sample, String> {
    Ok(watch.monitor.lock().map_err(|e| e.to_string())?.sample())
}

#[tauri::command(async)]
fn get_programs(watch: State<Watch>) -> Result<Vec<perf::Program>, String> {
    Ok(watch.programs.lock().map_err(|e| e.to_string())?.list())
}

/// Seulement pour un programme que la liste a montré : l'interface ne choisit pas de fichier.
#[tauri::command(async)]
fn get_program_icon(name: String, watch: State<Watch>) -> Result<Response, String> {
    let file = watch.programs.lock().map_err(|e| e.to_string())?.file(&name).ok_or("Programme introuvable")?;
    shortcuts::icon(Kind::File, &file.to_string_lossy()).map(Response::new)
}

const SHORTCUTS: &str = "raccourcis.json";

/// `apps` : le menu Démarrer, lu à l'ouverture du choix. `turn` : une seule écriture à la fois.
#[derive(Default)]
struct Dock {
    apps: Mutex<Vec<App>>,
    turn: Mutex<()>,
}

impl Dock {
    fn change(&self, app: &tauri::AppHandle, edit: impl FnOnce(Vec<Shortcut>) -> Result<Vec<Shortcut>, String>) -> Result<Vec<Shortcut>, String> {
        let _turn = self.turn.lock().map_err(|e| e.to_string())?;
        let file = cache_file(app, SHORTCUTS)?;
        let list = edit(shortcuts::read(&file))?;
        shortcuts::write(&file, &list)?;
        Ok(list)
    }

    fn add(&self, app: &tauri::AppHandle, name: String, kind: Kind, target: String) -> Result<Vec<Shortcut>, String> {
        self.change(app, |mut list| {
            shortcuts::add(&mut list, name, kind, target)?;
            Ok(list)
        })
    }
}

#[tauri::command(async)]
fn get_shortcuts(app: tauri::AppHandle) -> Result<Vec<Shortcut>, String> {
    Ok(shortcuts::read(&cache_file(&app, SHORTCUTS)?))
}

#[tauri::command(async)]
fn get_apps(dock: State<Dock>) -> Result<Vec<App>, String> {
    let apps = shortcuts::apps()?;
    *dock.apps.lock().map_err(|e| e.to_string())? = apps.clone();
    Ok(apps)
}

#[tauri::command(async)]
fn get_app_icon(id: String, dock: State<Dock>) -> Result<Response, String> {
    if !dock.apps.lock().map_err(|e| e.to_string())?.iter().any(|a| a.id == id) {
        return Err("App introuvable".into());
    }
    shortcuts::icon(Kind::App, &id).map(Response::new)
}

fn shortcut(app: &tauri::AppHandle, id: u64) -> Result<Shortcut, String> {
    shortcuts::read(&cache_file(app, SHORTCUTS)?).into_iter().find(|s| s.id == id).ok_or_else(|| "Raccourci introuvable".into())
}

#[tauri::command(async)]
fn get_shortcut_icon(id: u64, app: tauri::AppHandle) -> Result<Response, String> {
    let shortcut = shortcut(&app, id)?;
    shortcuts::icon(shortcut.kind, &shortcut.target).map(Response::new)
}

#[tauri::command(async)]
fn open_shortcut(id: u64, app: tauri::AppHandle) -> Result<(), String> {
    shortcuts::open(&shortcut(&app, id)?)
}

#[tauri::command(async)]
fn add_app(id: String, app: tauri::AppHandle, dock: State<Dock>) -> Result<Vec<Shortcut>, String> {
    let chosen = dock.apps.lock().map_err(|e| e.to_string())?.iter().find(|a| a.id == id).cloned().ok_or("App introuvable")?;
    dock.add(&app, chosen.name, Kind::App, chosen.id)
}

#[tauri::command(async)]
fn add_site(address: String, name: String, app: tauri::AppHandle, dock: State<Dock>) -> Result<Vec<Shortcut>, String> {
    let (host, url) = shortcuts::site(&address)?;
    let name = name.trim();
    dock.add(&app, if name.is_empty() { host } else { name.into() }, Kind::Site, url)
}

/// Windows demande lui-même le fichier ou le dossier : l'interface ne donne jamais de chemin.
#[tauri::command(async)]
fn add_path(folder: bool, window: tauri::WebviewWindow, app: tauri::AppHandle, dock: State<Dock>) -> Result<Vec<Shortcut>, String> {
    match shortcuts::pick(folder, handle_of(&window)?)? {
        Some((name, path)) => dock.add(&app, name, if folder { Kind::Folder } else { Kind::File }, path),
        None => get_shortcuts(app),
    }
}

fn handle_of(window: &tauri::WebviewWindow) -> Result<isize, String> {
    #[cfg(windows)]
    return Ok(window.hwnd().map_err(|e| e.to_string())?.0 as isize);
    #[cfg(not(windows))]
    return Ok(window.label().len() as isize);
}

/// Les fichiers montrés dans le ménage : l'interface ne peut agir que sur ceux-là.
#[derive(Default)]
struct Mess(Mutex<Vec<PathBuf>>);

impl Mess {
    fn known(&self, path: &Path) -> Result<(), String> {
        let found = self.0.lock().map_err(|e| e.to_string())?.iter().any(|p| p == path);
        found.then_some(()).ok_or_else(|| "Ce fichier n’est plus dans la liste".into())
    }
}

#[derive(Serialize)]
struct Cleanup {
    files: Vec<cleanup::BigFile>,
    /// Octets dans les corbeilles.
    bin: Option<u64>,
    temporary: u64,
}

/// Lancé seulement quand la personne ouvre le ménage.
#[tauri::command(async)]
fn get_cleanup(app: tauri::AppHandle, mess: State<Mess>, found: State<Found>) -> Result<Cleanup, String> {
    let games = found.0.lock().map_err(|e| e.to_string())?.clone();
    if ai::playing(&games) {
        return Err("Un jeu tourne en ce moment. Reviens quand il est fermé, pour ne pas occuper le disque.".into());
    }
    let path = app.path();
    let folders: Vec<PathBuf> = [path.download_dir(), path.desktop_dir(), path.document_dir(), path.video_dir()].into_iter().flatten().collect();
    let skip: Vec<PathBuf> = games.into_iter().map(|g| g.folder).collect();
    let files = cleanup::look(&folders, &skip);
    *mess.0.lock().map_err(|e| e.to_string())? = files.iter().map(|f| f.path.clone()).collect();
    Ok(Cleanup { files, bin: cleanup::bin_size().ok(), temporary: cleanup::old_files_size(&std::env::temp_dir(), std::time::SystemTime::now()) })
}

#[tauri::command(async)]
fn show_file(path: PathBuf, mess: State<Mess>) -> Result<(), String> {
    mess.known(&path)?;
    cleanup::show(&path)
}

/// Vers la corbeille, après le oui de la personne. `false` : Windows a posé une question et elle a dit non.
#[tauri::command(async)]
fn recycle_file(path: PathBuf, window: tauri::WebviewWindow, mess: State<Mess>) -> Result<bool, String> {
    mess.known(&path)?;
    cleanup::recycle(&path, handle_of(&window)?)
}

#[tauri::command(async)]
fn empty_bin(window: tauri::WebviewWindow) -> Result<u64, String> {
    cleanup::empty_bin(handle_of(&window)?)?;
    cleanup::bin_size()
}

/// Ouvre Steam ou les réglages de Windows, qui demandent confirmation.
#[tauri::command(async)]
fn uninstall_game(id: String, found: State<Found>) -> Result<(), String> {
    let game = found.game(&id)?;
    shortcuts::start(&cleanup::uninstaller(&game.id).ok_or("Ce jeu ne peut pas être désinstallé d’ici")?, None)
}

/// `ids` : les raccourcis à garder, dans l'ordre voulu.
#[tauri::command(async)]
fn arrange_shortcuts(ids: Vec<u64>, app: tauri::AppHandle, dock: State<Dock>) -> Result<Vec<Shortcut>, String> {
    dock.change(&app, |list| Ok(shortcuts::arrange(list, &ids)))
}

#[tauri::command(async)]
fn get_sound() -> Result<media::Sound, String> {
    media::now()
}

#[tauri::command(async)]
fn get_cover() -> Result<Response, String> {
    media::cover().map(Response::new)
}

#[tauri::command(async)]
fn set_volume(percent: u32) -> Result<(), String> {
    media::set_volume(percent)
}

#[tauri::command(async)]
fn get_switches(awake: State<Mutex<switches::Awake>>) -> Result<switches::Switches, String> {
    switches::read(&*awake.lock().map_err(|e| e.to_string())?)
}

#[tauri::command(async)]
fn set_switch(name: String, on: bool, awake: State<Mutex<switches::Awake>>) -> Result<(), String> {
    switches::set(&name, on, &mut *awake.lock().map_err(|e| e.to_string())?)
}

#[tauri::command(async)]
fn control_media(action: String) -> Result<(), String> {
    media::control(action)
}

#[tauri::command(async)]
fn seek_media(seconds: f64) -> Result<(), String> {
    media::seek(seconds)
}

#[tauri::command(async)]
fn find_cities(name: String) -> Result<Vec<weather::City>, String> {
    weather::cities(&name)
}

#[tauri::command(async)]
fn get_weather(latitude: f64, longitude: f64) -> Result<weather::Weather, String> {
    weather::forecast(latitude, longitude)
}

#[tauri::command(async)]
fn time_up(minutes: u32, app: tauri::AppHandle) -> Result<(), String> {
    alerts::time_up(minutes, &app.path().app_cache_dir().map_err(|e| e.to_string())?)
}

#[tauri::command(async)]
fn power_action(action: String) -> Result<(), String> {
    power::act(&action)
}

#[tauri::command(async)]
fn open_setting(name: String) -> Result<(), String> {
    power::open_setting(&name)
}

/// Fenêtres vues récemment : l'interface ne peut piloter que celles-ci.
#[derive(Default)]
struct OpenWindows(Mutex<Vec<skills::WindowInfo>>);

/// Fichiers trouvés par la recherche : l'interface ne peut ouvrir que ceux-ci.
#[derive(Default)]
struct FoundFiles(Mutex<Vec<PathBuf>>);

#[tauri::command(async)]
fn list_windows(window: tauri::WebviewWindow, open_windows: State<OpenWindows>) -> Result<Vec<skills::WindowInfo>, String> {
    let list = skills::list_windows(handle_of(&window)?);
    *open_windows.0.lock().map_err(|e| e.to_string())? = list.clone();
    Ok(list)
}

#[tauri::command(async)]
fn control_window(hwnd: isize, action: String, open_windows: State<OpenWindows>) -> Result<(), String> {
    listed(hwnd, &open_windows)?;
    if action == "focus" {
        return hands::front(hwnd).map(drop);
    }
    skills::control_window(hwnd, &action)
}

fn listed(hwnd: isize, open_windows: &State<OpenWindows>) -> Result<(), String> {
    let known = open_windows.0.lock().map_err(|e| e.to_string())?.iter().any(|w| w.hwnd == hwnd);
    known.then_some(()).ok_or_else(|| "Fenêtre introuvable dans la liste actuelle.".into())
}

/// Met la fenêtre devant et rend le titre de celle qui l'est vraiment.
#[tauri::command(async)]
fn front_window(hwnd: isize, open_windows: State<OpenWindows>) -> Result<String, String> {
    listed(hwnd, &open_windows)?;
    hands::front(hwnd)
}

/// Vrai si ce point de l'écran appartient à la fenêtre, et pas à une autre posée dessus.
#[tauri::command(async)]
fn window_has_point(hwnd: isize, x: i32, y: i32, open_windows: State<OpenWindows>) -> Result<bool, String> {
    listed(hwnd, &open_windows)?;
    Ok(hands::has_point(hwnd, x, y))
}

/// Écrit à la fin du champ actif de la fenêtre, puis relit le champ.
#[tauri::command(async)]
fn write_in_window(hwnd: isize, text: String, replace: bool, enter: bool, open_windows: State<OpenWindows>) -> Result<Option<bool>, String> {
    listed(hwnd, &open_windows)?;
    hands::write(hwnd, text, replace, enter)
}

/// Rend sa place à Everdock, quand il a une question.
#[tauri::command(async)]
fn come_back(window: tauri::WebviewWindow) -> Result<(), String> {
    hands::front(handle_of(&window)?).map(drop)
}

#[tauri::command(async)]
fn show_desktop() -> Result<(), String> {
    skills::show_desktop()
}

#[tauri::command(async)]
fn take_screenshot() -> Result<(), String> {
    skills::take_screenshot()
}

#[tauri::command(async)]
fn get_clipboard() -> Result<String, String> {
    skills::get_clipboard()
}

#[tauri::command(async)]
fn set_clipboard(text: String) -> Result<(), String> {
    skills::set_clipboard(&text)
}

#[tauri::command(async)]
fn find_files(query: String, app: tauri::AppHandle, found_files: State<FoundFiles>) -> Result<Vec<skills::FoundFile>, String> {
    let p = app.path();
    let folders: Vec<PathBuf> = [p.download_dir(), p.desktop_dir(), p.document_dir(), p.picture_dir(), p.video_dir()]
        .into_iter()
        .flatten()
        .collect();
    let files = skills::find_files(&folders, &query);
    *found_files.0.lock().map_err(|e| e.to_string())? = files.iter().map(|f| f.path.clone()).collect();
    Ok(files)
}

#[tauri::command(async)]
fn open_found_file(path: PathBuf, reveal: bool, found_files: State<FoundFiles>) -> Result<(), String> {
    let known = found_files.0.lock().map_err(|e| e.to_string())?.iter().any(|p| p == &path);
    if !known {
        return Err("Ce fichier ne fait plus partie des résultats.".into());
    }
    skills::open_file(&path, reveal)
}

#[tauri::command(async)]
fn get_brightness() -> Result<u32, String> {
    skills::get_brightness()
}

#[tauri::command(async)]
fn set_brightness(percent: u32) -> Result<u32, String> {
    skills::set_brightness(percent)
}

#[tauri::command(async)]
fn set_power_plan(mode: String) -> Result<(), String> {
    skills::set_power_plan(&mode)
}

#[tauri::command(async)]
fn kill_app(name: String, app: String, window: tauri::WebviewWindow) -> Result<usize, String> {
    skills::kill_app(&name, &app, handle_of(&window)?)
}

/// Les apps qui tournent, avec ou sans fenêtre.
#[tauri::command(async)]
fn get_running_apps(window: tauri::WebviewWindow) -> Result<Vec<skills::Running>, String> {
    Ok(skills::running(handle_of(&window)?))
}

/// Ouvre une app du menu Démarrer déjà listée.
#[tauri::command(async)]
fn open_app(id: String, dock: State<Dock>) -> Result<(), String> {
    let app = dock.apps.lock().map_err(|e| e.to_string())?.iter().find(|a| a.id == id).cloned().ok_or("App introuvable")?;
    shortcuts::open(&Shortcut { id: 0, name: app.name, kind: Kind::App, target: app.id })
}

#[tauri::command(async)]
fn snap_window(hwnd: isize, side: String, open_windows: State<OpenWindows>) -> Result<(), String> {
    let known = open_windows.0.lock().map_err(|e| e.to_string())?.iter().any(|w| w.hwnd == hwnd);
    if !known {
        return Err("Fenêtre introuvable dans la liste actuelle.".into());
    }
    skills::snap_window(hwnd, &side)
}

#[tauri::command(async)]
fn list_audio_outputs() -> Result<Vec<skills::AudioOutput>, String> {
    skills::list_audio_outputs()
}

#[tauri::command(async)]
fn set_audio_output(id: String) -> Result<(), String> {
    skills::set_audio_output(&id)
}

const MCP_FILE: &str = "mcp-servers.json";

#[tauri::command(async)]
fn get_mcp_servers(app: tauri::AppHandle) -> Result<Vec<mcp::McpServerConfig>, String> {
    Ok(mcp::read_configs(&cache_file(&app, MCP_FILE)?))
}

#[tauri::command(async)]
fn save_mcp_servers(servers: Vec<mcp::McpServerConfig>, app: tauri::AppHandle) -> Result<(), String> {
    for server in &servers {
        mcp::validate_config(server)?;
    }
    mcp::write_configs(&cache_file(&app, MCP_FILE)?, &servers)?;
    mcp::keep_only(&servers);
    Ok(())
}

#[tauri::command(async)]
fn probe_mcp_server(config: mcp::McpServerConfig) -> mcp::McpProbeResult {
    mcp::probe(&config)
}

#[tauri::command(async)]
fn call_mcp_tool(config: mcp::McpServerConfig, tool: String, arguments: serde_json::Value) -> Result<String, String> {
    mcp::call_tool(&config, &tool, arguments)
}

/// Windows 11 arrondit un peu les fenêtres et les entoure d'un trait. L'app dessine ses propres coins, plus ronds.
#[cfg(windows)]
fn leave_corners_to_the_app(window: &tauri::WebviewWindow) {
    use windows::Win32::{
        Foundation::HWND,
        Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_COLOR_NONE, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND},
    };
    let Ok(handle) = window.hwnd() else { return };
    for (attribute, value) in [(DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND.0 as u32), (DWMWA_BORDER_COLOR, DWMWA_COLOR_NONE)] {
        // SAFETY : Windows lit les quatre octets de `value`. Windows 10 ne connaît pas ces réglages et les refuse.
        let _ = unsafe { DwmSetWindowAttribute(HWND(handle.0), attribute, (&raw const value).cast(), 4) };
    }
}

pub fn run() {
    let context = tauri::generate_context!();
    if std::env::args().any(|a| a == alerts::CHECK) {
        if let Err(error) = check_wishlist(&context.config().identifier) {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            if let Ok(file) = cache_file(app.handle(), "ollama-model.txt") {
                if let Ok(saved) = std::fs::read_to_string(file) {
                    let _ = ai::set_model(&saved);
                }
            }
            skills::spawn_global_hotkeys(app.handle().clone());
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                leave_corners_to_the_app(&window);
            }
            Ok(())
        })
        // L'îlot est une fenêtre : sans ça, il garderait l'app ouverte après elle.
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                mcp::keep_only(&[]);
                window.app_handle().exit(0);
            }
        })
        .manage(island::Watch::default())
        .manage(GamePrograms::default())
        .manage(shelf::Shelf::default())
        .manage(Found::default())
        .manage(Mailbox::default())
        .manage(Archive::default())
        .manage(Joining::default())
        .manage(Spotify::default())
        .manage(Talk::default())
        .manage(Watch::default())
        .manage(Dock::default())
        .manage(Mess::default())
        .manage(OpenWindows::default())
        .manage(FoundFiles::default())
        .manage(Mutex::<switches::Awake>::default())
        .invoke_handler(tauri::generate_handler![
            get_library,
            get_image,
            get_logo,
            get_game_cover,
            get_size,
            launch_game,
            game_running,
            set_island,
            get_frames,
            frames_allowed,
            allow_frames,
            get_downloads,
            get_mic,
            get_shelf,
            add_to_shelf,
            clear_shelf,
            drag_from_shelf,
            shape_island,
            get_cover_state,
            game_now,
            show_everdock,
            open_link,
            open_mail_link,
            get_deals,
            get_details,
            get_mails,
            connect_gmail,
            disconnect_gmail,
            get_playlists,
            get_tracks,
            search_spotify,
            get_queue,
            add_to_queue,
            play_spotify,
            connect_spotify,
            cancel_spotify,
            disconnect_spotify,
            start_outlook,
            finish_outlook,
            disconnect_outlook,
            get_agenda,
            connect_agenda,
            disconnect_agenda,
            summarize,
            get_older_mails,
            read_mail,
            total_mails,
            find_games,
            get_owned,
            own_game,
            converse,
            search_mails,
            stop_chat,
            get_stats,
            get_upcoming,
            get_times,
            connect_igdb,
            disconnect_igdb,
            get_wishlist,
            set_target,
            set_alerts,
            release_ai,
            rest_ai,
            warm_chat,
            get_perf,
            get_programs,
            get_program_icon,
            get_shortcuts,
            get_apps,
            get_app_icon,
            get_shortcut_icon,
            open_shortcut,
            add_app,
            add_site,
            add_path,
            arrange_shortcuts,
            get_sound,
            get_cover,
            set_volume,
            get_switches,
            set_switch,
            control_media,
            seek_media,
            find_cities,
            get_weather,
            time_up,
            power_action,
            open_setting,
            get_cleanup,
            show_file,
            recycle_file,
            empty_bin,
            uninstall_game,
            list_windows,
            control_window,
            front_window,
            window_has_point,
            write_in_window,
            come_back,
            show_desktop,
            take_screenshot,
            get_clipboard,
            set_clipboard,
            find_files,
            open_found_file,
            get_brightness,
            set_brightness,
            set_power_plan,
            kill_app,
            get_running_apps,
            open_app,
            snap_window,
            list_audio_outputs,
            set_audio_output,
            get_ollama_status,
            set_ollama_model,
            get_mcp_servers,
            save_mcp_servers,
            probe_mcp_server,
            call_mcp_tool
        ])
        .run(context)
        .expect("la fenêtre n'a pas pu s'ouvrir");
}
