//! Fiche d'un jeu, tirée du magasin Steam. Aucun compte ni clé.
//! Les jeux Xbox n'ont pas de source ouverte : leur fiche vient du même jeu sur Steam, s'il y est.

use crate::games::Game;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;

const VALID: i64 = 7 * 24 * 3600;
const MAX_SCREENSHOTS: usize = 10;
/// Catégories Steam utiles à connaître avant de jouer.
const MODES: &[(u64, &str)] = &[(2, "Solo"), (1, "Multijoueur"), (9, "Coopération"), (49, "JcJ")];

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Details {
    pub description: String,
    pub developers: Vec<String>,
    pub released: Option<String>,
    pub genres: Vec<String>,
    pub modes: Vec<String>,
    /// « complète » ou « partielle ».
    pub controller: Option<String>,
    pub metacritic: Option<u64>,
    pub metacritic_url: Option<String>,
    /// Part d'avis positifs sur Steam, en pour cent, et nombre d'avis.
    pub reviews: Option<(u64, u64)>,
    pub achievements: Option<u64>,
    /// Petite et grande version de chaque image.
    pub screenshots: Vec<(String, String)>,
    pub url: String,
}

type Cache = HashMap<String, (i64, Option<Details>)>;

fn texts(value: &Value, key: Option<&str>) -> Vec<String> {
    let list = value.as_array().map(Vec::as_slice).unwrap_or_default();
    list.iter().filter_map(|v| key.map_or(v, |k| &v[k]).as_str()).map(str::to_string).collect()
}

fn read(id: u64, data: &Value, reviews: &Value) -> Details {
    let categories: Vec<u64> = data["categories"].as_array().into_iter().flatten().filter_map(|c| c["id"].as_u64()).collect();
    let has = |id: u64| categories.contains(&id);
    let https = |v: &Value| v.as_str().filter(|s| s.starts_with("https://")).map(str::to_string);
    // Steam écrit certains nombres entre guillemets.
    let number = |v: &Value| v.as_u64().or_else(|| v.as_str()?.parse().ok());
    let summary = [&reviews["response"]["query_summary"], &reviews["query_summary"]].into_iter().find(|s| s.is_object()).unwrap_or(&Value::Null);
    let total = number(&summary["total_reviews"]).unwrap_or(0);
    Details {
        description: data["short_description"].as_str().unwrap_or_default().to_string(),
        developers: texts(&data["developers"], None),
        released: data["release_date"]["date"].as_str().filter(|d| !d.is_empty()).map(str::to_string),
        genres: texts(&data["genres"], Some("description")),
        modes: MODES.iter().filter(|(id, _)| has(*id)).map(|(_, name)| name.to_string()).collect(),
        controller: if has(28) { Some("complète".into()) } else if has(18) { Some("partielle".into()) } else { None },
        metacritic: data["metacritic"]["score"].as_u64(),
        metacritic_url: https(&data["metacritic"]["url"]),
        reviews: number(&summary["total_positive"]).filter(|_| total > 0).map(|p| ((p * 100 + total / 2) / total, total)),
        achievements: data["achievements"]["total"].as_u64().filter(|n| *n > 0),
        screenshots: data["screenshots"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|s| Some((https(&s["path_thumbnail"])?, https(&s["path_full"])?)))
            .take(MAX_SCREENSHOTS)
            .collect(),
        url: format!("https://store.steampowered.com/app/{id}"),
    }
}

/// Compare des noms sans la casse, la ponctuation ni les mentions propres à Windows.
pub fn plain(name: &str) -> String {
    let name = name.to_lowercase();
    let name = ["for windows 10", "for windows", "windows edition", "windows 10", "(pc)", "game preview"].iter().fold(name, |n, extra| n.replace(extra, ""));
    name.chars().filter(|c| c.is_alphanumeric()).collect()
}

pub fn same_game(name: &str, results: &Value) -> Option<u64> {
    let wanted = plain(name);
    results["items"].as_array()?.iter().find(|i| i["name"].as_str().is_some_and(|n| plain(n) == wanted))?["id"].as_u64()
}

/// Le booléen dit si tout a été reçu.
fn download(game: &Game) -> Result<(Option<Details>, bool), String> {
    let agent = crate::http::agent(Duration::from_secs(15))?;
    let get = |request: ureq::Request| -> Result<Value, String> { request.call().map_err(|e| e.to_string())?.into_json().map_err(|e| e.to_string()) };
    let id = match game.id.strip_prefix("steam:").and_then(|id| id.parse().ok()) {
        Some(id) => id,
        None => {
            let search = agent.get("https://store.steampowered.com/api/storesearch/").query("term", &game.name).query("l", "french").query("cc", "FR");
            match same_game(&game.name, &get(search)?) {
                Some(id) => id,
                None => return Ok((None, true)),
            }
        }
    };
    let json = get(agent.get(&format!("https://store.steampowered.com/api/appdetails?appids={id}&cc=fr&l=french")))?;
    let app = &json[id.to_string()];
    if app["success"].as_bool() != Some(true) {
        return Ok((None, true));
    }
    // Sans les avis, la fiche reste utile : ils seront redemandés la prochaine fois.
    let query = json!({ "appid": id, "languages": ["all"], "purchase_type": 1, "num_per_page": 1 }).to_string();
    let reviews = get(agent.get("https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/").query("input_json", &query));
    #[cfg(test)]
    println!("avis : {:.600}", format!("{reviews:?}"));
    Ok((Some(read(id, &app["data"], reviews.as_ref().unwrap_or(&Value::Null))), reviews.is_ok()))
}

fn load(cache: &Path) -> Cache {
    std::fs::read(cache).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

/// La fiche déjà sur le disque, sans rien télécharger.
pub fn saved(game: &Game, cache: &Path) -> Option<Details> {
    load(cache).remove(&game.id)?.1
}

/// Numéro Steam d'un jeu dont la fiche est sur le disque.
pub fn steam_page(game: &Game, cache: &Path) -> Option<u64> {
    saved(game, cache)?.url.rsplit('/').next()?.parse().ok()
}

pub fn fetch(game: &Game, cache: &Path, now: i64) -> Result<Option<Details>, String> {
    let known = load(cache).remove(&game.id);
    if let Some((at, details)) = &known {
        if now - at < VALID {
            return Ok(details.clone());
        }
    }
    match (download(game), known) {
        (Ok((details, false)), _) => Ok(details),
        (Ok((details, true)), _) => {
            let mut all = load(cache);
            all.insert(game.id.clone(), (now, details.clone()));
            if let (Some(dir), Ok(bytes)) = (cache.parent(), serde_json::to_vec(&all)) {
                let _ = std::fs::create_dir_all(dir).and_then(|_| std::fs::write(cache, bytes));
            }
            Ok(details)
        }
        // Hors ligne, une fiche ancienne vaut mieux que rien.
        (Err(_), Some((_, details))) => Ok(details),
        (Err(error), None) => Err(error),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::games::Store;

    fn game(id: &str, name: &str) -> Game {
        Game { id: id.into(), name: name.into(), store: Store::Steam, size_bytes: None, last_played: None, playtime_minutes: None, drive: String::new(), folder: Default::default(), launch: String::new(), header: None, hero: None, cover: None, logo: None }
    }

    #[test]
    fn reads_a_store_page() {
        let data = json!({ "short_description": "Une quête.", "developers": ["Studio"], "release_date": { "date": "18 mai 2015" }, "genres": [{ "id": "3", "description": "RPG" }],
            "categories": [{ "id": 2 }, { "id": 28 }], "metacritic": { "score": 93, "url": "https://www.metacritic.com/game/x" }, "achievements": { "total": 78 },
            "screenshots": [{ "path_thumbnail": "https://a/s.jpg", "path_full": "https://a/f.jpg" }, { "path_thumbnail": "http://a/s.jpg", "path_full": "x" }] });
        let details = read(7, &data, &json!({ "response": { "query_summary": { "total_positive": 955, "total_reviews": "1000" } } }));
        assert_eq!((details.metacritic, details.reviews, details.achievements), (Some(93), Some((96, 1000)), Some(78)));
        assert_eq!((details.modes, details.controller.as_deref(), details.screenshots.len()), (vec!["Solo".to_string()], Some("complète"), 1));
        let empty = read(7, &json!({}), &json!({}));
        assert_eq!((empty.metacritic, empty.reviews, empty.released), (None, None, None));
    }

    #[test]
    fn matches_only_the_same_game() {
        let results = json!({ "items": [{ "id": 1, "name": "Brume Haute 2" }, { "id": 2, "name": "Brume Haute™" }] });
        assert_eq!(same_game("Brume Haute for Windows 10", &results), Some(2));
        assert_eq!(same_game("Brume", &results), None);
    }

    #[test]
    fn keeps_old_pages_on_disk() {
        let dir = tempfile::tempdir().unwrap();
        let cache = dir.path().join("details.json");
        std::fs::write(&cache, serde_json::to_vec(&json!({ "steam:7": [1000, null] })).unwrap()).unwrap();
        assert!(fetch(&game("steam:7", "x"), &cache, 1001).unwrap().is_none());
    }

    /// Interroge le vrai magasin : cargo test -- --ignored --nocapture
    #[test]
    #[ignore]
    fn asks_the_real_store() {
        let steam = download(&game("steam:292030", "The Witcher 3")).unwrap().0.unwrap();
        println!("{steam:#?}");
        assert!(steam.metacritic.is_some() && steam.reviews.is_some() && !steam.screenshots.is_empty() && !steam.description.is_empty());
        let xbox = download(&game("xbox:x", "Hades")).unwrap().0.unwrap();
        println!("{xbox:#?}");
        assert!(xbox.url.ends_with("/1145360"));
    }
}
