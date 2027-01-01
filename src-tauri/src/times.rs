//! Durée des jeux, d'après IGDB. Il faut une clé Twitch gratuite, que la personne crée et tape dans l'app.

use crate::details::plain;
use crate::games::Game;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;

const TOKEN: &str = "https://id.twitch.tv/oauth2/token";
const API: &str = "https://api.igdb.com/v4";
/// Numéro de Steam dans la liste des magasins d'IGDB.
const STEAM: u32 = 1;
const BATCH: usize = 100;
/// IGDB accepte quatre demandes par seconde.
const PAUSE: Duration = Duration::from_millis(280);
const VALID: i64 = 30 * 86400;
/// Un jeu sans durée peut en recevoir une plus tard.
const EMPTY_VALID: i64 = 7 * 86400;

#[derive(Clone, Deserialize, Serialize)]
pub struct Key {
    pub id: String,
    pub secret: String,
}

/// En minutes. IGDB n'a pas toujours les trois.
#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
pub struct Times {
    pub story: Option<u64>,
    pub extras: Option<u64>,
    pub complete: Option<u64>,
    /// Nombre de joueurs qui ont donné leur temps.
    pub players: u64,
    pub url: Option<String>,
}

type Cache = HashMap<String, (i64, Option<Times>)>;

/// Un jeu d'IGDB, et celui dont il est une édition.
struct Candidate {
    ids: Vec<u64>,
    url: Option<String>,
}

fn candidate(game: &Value) -> Option<Candidate> {
    let ids: Vec<u64> = [&game["id"], &game["version_parent"]].into_iter().filter_map(Value::as_u64).collect();
    let url = game["url"].as_str().filter(|u| u.starts_with("https://www.igdb.com/")).map(str::to_string);
    (!ids.is_empty()).then_some(Candidate { ids, url })
}

/// Les noms vont entre guillemets dans la demande.
fn quoted(text: &str) -> String {
    let clean: String = text.chars().filter(|c| !matches!(c, '"' | '\\' | ';' | '™' | '®' | '©') && !c.is_control()).collect();
    format!("\"{}\"", clean.trim())
}

fn list<T: ToString>(items: &[T]) -> String {
    items.iter().map(ToString::to_string).collect::<Vec<_>>().join(",")
}

fn minutes(seconds: &Value) -> Option<u64> {
    seconds.as_u64().map(|s| (s + 30) / 60).filter(|m| *m > 0)
}

/// `page` donne le numéro Steam d'un jeu Xbox, si sa fiche est connue. `ask` interroge IGDB.
fn find(games: &[&Game], page: impl Fn(&Game) -> Option<u64>, ask: impl Fn(&str, String) -> Result<Value, String>) -> Result<HashMap<String, Option<Times>>, String> {
    let on_steam = |game: &Game| game.id.strip_prefix("steam:").and_then(|id| id.parse().ok()).or_else(|| page(game));
    let numbers: Vec<(&str, u64)> = games.iter().filter_map(|g| Some((g.id.as_str(), on_steam(g)?))).collect();

    let mut found: HashMap<&str, Candidate> = HashMap::new();
    for batch in numbers.chunks(BATCH) {
        let uids: Vec<String> = batch.iter().map(|(_, n)| format!("\"{n}\"")).collect();
        let rows = ask("external_games", format!("fields uid,game.id,game.version_parent,game.url; where external_game_source = {STEAM} & uid = ({}); limit 500;", list(&uids)))?;
        for row in rows.as_array().into_iter().flatten() {
            let Some(number) = row["uid"].as_str().and_then(|u| u.parse::<u64>().ok()) else { continue };
            for (id, _) in batch.iter().filter(|(_, n)| *n == number) {
                if let (false, Some(candidate)) = (found.contains_key(id), candidate(&row["game"])) {
                    found.insert(id, candidate);
                }
            }
        }
    }
    // Les autres par leur nom, seulement s'il est exactement le même.
    for game in games {
        if found.contains_key(game.id.as_str()) {
            continue;
        }
        let rows = ask("games", format!("search {}; fields id,name,version_parent,url; limit 20;", quoted(&game.name)))?;
        let same = rows.as_array().into_iter().flatten().find(|r| r["name"].as_str().is_some_and(|n| plain(n) == plain(&game.name)));
        if let Some(candidate) = same.and_then(candidate) {
            found.insert(&game.id, candidate);
        }
    }

    let ids: Vec<u64> = found.values().flat_map(|c| c.ids.clone()).collect();
    let mut known: HashMap<u64, Times> = HashMap::new();
    for batch in ids.chunks(BATCH) {
        let rows = ask("game_time_to_beats", format!("fields game_id,hastily,normally,completely,count; where game_id = ({}); limit 500;", list(batch)))?;
        for row in rows.as_array().into_iter().flatten() {
            let times = Times { story: minutes(&row["hastily"]), extras: minutes(&row["normally"]), complete: minutes(&row["completely"]), players: row["count"].as_u64().unwrap_or(0), url: None };
            if let (Some(id), true) = (row["game_id"].as_u64(), times.story.or(times.extras).or(times.complete).is_some()) {
                known.insert(id, times);
            }
        }
    }
    let times = |game: &Game| {
        let candidate = found.get(game.id.as_str())?;
        let times = candidate.ids.iter().find_map(|id| known.get(id))?;
        Some(Times { url: candidate.url.clone(), ..times.clone() })
    };
    Ok(games.iter().map(|g| (g.id.clone(), times(g))).collect())
}

fn token(agent: &ureq::Agent, key: &Key) -> Result<String, String> {
    let form = [("client_id", key.id.as_str()), ("client_secret", key.secret.as_str()), ("grant_type", "client_credentials")];
    match agent.post(TOKEN).send_form(&form) {
        Ok(response) => {
            let json: Value = response.into_json().map_err(|e| e.to_string())?;
            json["access_token"].as_str().map(str::to_string).ok_or_else(|| "Réponse inattendue de Twitch".into())
        }
        Err(ureq::Error::Status(400..=403, _)) => Err("Twitch a refusé cette clé. Vérifie l’identifiant client et le code secret.".into()),
        Err(ureq::Error::Status(code, _)) => Err(format!("Twitch ne répond pas bien (erreur {code})")),
        // Le détail de l'erreur pourrait contenir la demande : il n'est pas montré.
        Err(_) => Err("Twitch ne répond pas. Vérifie ta connexion internet.".into()),
    }
}

/// La clé marche-t-elle ?
pub fn check(key: &Key) -> Result<(), String> {
    token(&crate::http::agent(Duration::from_secs(15))?, key).map(|_| ())
}

fn load(cache: &Path) -> Cache {
    std::fs::read(cache).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

fn valid(entry: &(i64, Option<Times>), now: i64) -> bool {
    now - entry.0 < if entry.1.is_some() { VALID } else { EMPTY_VALID }
}

/// Les durées connues, puis ce qui a empêché de chercher les autres. Une durée absente vaut `None`.
pub fn fetch(games: &[Game], key: &Key, cache: &Path, now: i64, page: impl Fn(&Game) -> Option<u64>) -> (HashMap<String, Option<Times>>, Option<String>) {
    let mut all = load(cache);
    let missing: Vec<&Game> = games.iter().filter(|g| !all.get(&g.id).is_some_and(|e| valid(e, now))).collect();
    let mut error = None;
    if !missing.is_empty() {
        let search = || {
            let agent = crate::http::agent(Duration::from_secs(20))?;
            let token = token(&agent, key)?;
            find(&missing, page, |method, body| {
                std::thread::sleep(PAUSE);
                let request = agent.post(&format!("{API}/{method}")).set("Client-ID", &key.id).set("Authorization", &format!("Bearer {token}"));
                match request.send_string(&body) {
                    Ok(response) => response.into_json().map_err(|e| e.to_string()),
                    Err(ureq::Error::Status(code, _)) => Err(format!("IGDB a refusé la demande (erreur {code})")),
                    Err(_) => Err("IGDB ne répond pas. Vérifie ta connexion internet.".into()),
                }
            })
        };
        match search() {
            Ok(found) => {
                all.extend(found.into_iter().map(|(id, times)| (id, (now, times))));
                if let Ok(bytes) = serde_json::to_vec(&all) {
                    let _ = crate::wishlist::replace(cache, &bytes);
                }
            }
            Err(e) => error = Some(e),
        }
    }
    let shown = games.iter().filter_map(|g| Some((g.id.clone(), all.get(&g.id)?.1.clone()))).collect();
    (shown, error)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::games::Store;
    use serde_json::json;
    use std::cell::RefCell;

    fn game(id: &str, name: &str) -> Game {
        Game { id: id.into(), name: name.into(), store: Store::Steam, size_bytes: None, last_played: None, playtime_minutes: None, drive: String::new(), folder: Default::default(), launch: String::new(), header: None, hero: None, cover: None, logo: None }
    }

    #[test]
    fn finds_times_by_steam_number_then_by_name() {
        let games = [game("steam:10", "Alpha GOTY"), game("xbox:B", "Bêta™ \"2\""), game("xbox:C", "Gamma"), game("steam:40", "Inconnu")];
        let sent = RefCell::new(Vec::new());
        let ask = |method: &str, body: String| {
            sent.borrow_mut().push(body.clone());
            Ok(match method {
                "external_games" => json!([{ "uid": "10", "game": { "id": 1, "version_parent": 2, "url": "https://www.igdb.com/games/alpha" } }, { "uid": "30", "game": { "id": 3 } }]),
                "games" if body.contains("Bêta") => json!([{ "id": 8, "name": "Bêta 2 Deluxe" }, { "id": 9, "name": "BÊTA 2" }]),
                "games" => json!([]),
                _ => json!([{ "game_id": 2, "hastily": 36000, "normally": 72010, "count": 12 }, { "game_id": 9, "completely": 3600 }, { "game_id": 3, "count": 4 }]),
            })
        };
        let times = find(&games.iter().collect::<Vec<_>>(), |g| (g.id == "xbox:C").then_some(30), ask).unwrap();
        // L'édition n'a pas de durée : celle du jeu d'origine sert.
        let alpha = times["steam:10"].clone().unwrap();
        assert_eq!((alpha.story, alpha.extras, alpha.complete, alpha.players), (Some(600), Some(1200), None, 12));
        assert_eq!(alpha.url.as_deref(), Some("https://www.igdb.com/games/alpha"));
        assert_eq!(times["xbox:B"].clone().unwrap().complete, Some(60));
        assert_eq!((&times["xbox:C"], &times["steam:40"]), (&None, &None));
        let sent = sent.into_inner();
        assert!(sent[0].contains("uid = (\"10\",\"30\",\"40\")") && sent.iter().any(|b| b.starts_with("search \"Bêta 2\";")), "{sent:?}");
    }

    #[test]
    fn asks_again_sooner_without_a_time() {
        assert!(valid(&(0, Some(Times::default())), 20 * 86400) && !valid(&(0, None), 20 * 86400));
    }

    #[test]
    #[ignore = "interroge le vrai Twitch"]
    fn refuses_a_wrong_key() {
        let answer = check(&Key { id: "essai".into(), secret: "essai".into() });
        println!("clé fausse : {answer:?}");
        assert!(answer.unwrap_err().contains("refusé"));
    }
}
