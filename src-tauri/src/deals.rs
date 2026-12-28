//! Promos du magasin Steam et jeux offerts par Epic. Aucun compte ni clé.

use crate::games::Game;
use crate::owned::Known;
use serde::Serialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::Duration;

const STEAM: &str = "https://store.steampowered.com/api/featuredcategories/?cc=fr&l=french";
const EPIC: &str = "https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=fr&country=FR&allowCountries=FR";
/// Genres trop répandus pour rapprocher deux jeux : action, indépendant, occasionnel, gratuit, accès anticipé.
const COMMON_GENRES: &[&str] = &["1", "23", "4", "37", "70"];
const MAX_DEALS: usize = 20;
const FAVOURITES: usize = 6;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Deal {
    pub id: String,
    pub name: String,
    pub store: &'static str,
    /// 100 pour un jeu offert.
    pub percent: u64,
    pub price: f64,
    pub old_price: f64,
    pub currency: String,
    /// Secondes depuis 1970.
    pub ends: Option<i64>,
    pub url: String,
    pub image: Option<String>,
    /// Jeu installé du même genre.
    pub near: Option<String>,
}

type Genres = HashMap<u64, Vec<String>>;

fn steam_deals(json: &Value, known: &Known) -> Vec<(u64, Deal)> {
    let mut seen = HashSet::new();
    let mut deals = Vec::new();
    // « specials » d'abord, puis les remises des autres rubriques.
    let sections = ["specials", "top_sellers", "new_releases"];
    for item in sections.iter().filter_map(|s| json[s]["items"].as_array()).flatten() {
        let (Some(id), Some(name)) = (item["id"].as_u64(), item["name"].as_str()) else { continue };
        let percent = item["discount_percent"].as_u64().unwrap_or(0);
        let (Some(price), Some(old)) = (item["final_price"].as_f64(), item["original_price"].as_f64()) else { continue };
        // Le type 0 est une application, les autres sont des lots.
        let is_app = item["type"].as_u64().unwrap_or(0) == 0;
        let windows = item["windows_available"].as_bool().unwrap_or(true);
        if percent == 0 || !is_app || !windows || known.has(Some(id), name) || !seen.insert(id) {
            continue;
        }
        deals.push((
            id,
            Deal {
                id: format!("steam:{id}"),
                name: name.to_string(),
                store: "Steam",
                percent,
                price: price / 100.0,
                old_price: old / 100.0,
                currency: item["currency"].as_str().unwrap_or("EUR").to_string(),
                ends: item["discount_expiration"].as_i64(),
                url: format!("https://store.steampowered.com/app/{id}"),
                image: https(&item["header_image"]).or_else(|| https(&item["large_capsule_image"])),
                near: None,
            },
        ));
    }
    deals.truncate(MAX_DEALS);
    deals
}

fn https(value: &Value) -> Option<String> {
    value.as_str().filter(|s| s.starts_with("https://")).map(str::to_string)
}

fn epic_image(element: &Value) -> Option<String> {
    let images = element["keyImages"].as_array()?;
    ["OfferImageWide", "DieselStoreFrontWide", "Thumbnail", "OfferImageTall"].iter().find_map(|kind| https(&images.iter().find(|i| i["type"] == **kind)?["url"]))
}

fn timestamp(text: &str) -> Option<i64> {
    mail_parser::DateTime::parse_rfc3339(text).map(|d| d.to_timestamp())
}

fn epic_free_games(json: &Value, now: i64) -> Vec<Deal> {
    let empty = Vec::new();
    let elements = json["data"]["Catalog"]["searchStore"]["elements"].as_array().unwrap_or(&empty);
    elements
        .iter()
        .filter_map(|e| {
            let offers = e["promotions"]["promotionalOffers"].as_array()?;
            let offer = offers.iter().filter_map(|o| o["promotionalOffers"].as_array()).flatten().find(|o| {
                let time = |key: &str| o[key].as_str().and_then(timestamp);
                o["discountSetting"]["discountPercentage"].as_u64() == Some(0)
                    && time("startDate").is_some_and(|t| t <= now)
                    && time("endDate").is_some_and(|t| t > now)
            })?;
            let price = &e["price"]["totalPrice"];
            let slug = [&e["catalogNs"]["mappings"][0]["pageSlug"], &e["offerMappings"][0]["pageSlug"], &e["productSlug"]]
                .into_iter()
                .find_map(|s| s.as_str())
                .filter(|s| s.chars().all(|c| c.is_ascii_alphanumeric() || "-_/".contains(c)));
            Some(Deal {
                id: format!("epic:{}", e["id"].as_str()?),
                name: e["title"].as_str()?.to_string(),
                store: "Epic",
                percent: 100,
                price: 0.0,
                old_price: price["originalPrice"].as_f64().unwrap_or(0.0) / 10f64.powi(price["currencyInfo"]["decimals"].as_i64().unwrap_or(2) as i32),
                currency: price["currencyCode"].as_str().unwrap_or("EUR").to_string(),
                ends: offer["endDate"].as_str().and_then(timestamp),
                url: slug.map_or("https://store.epicgames.com/fr/free-games".into(), |s| format!("https://store.epicgames.com/fr/p/{s}")),
                image: epic_image(e),
                near: None,
            })
        })
        .collect()
}

/// Un genre précis compte deux fois plus qu'un genre répandu.
fn likeness(a: &[String], b: &[String]) -> u32 {
    a.iter().filter(|g| b.contains(g)).map(|g| if COMMON_GENRES.contains(&g.as_str()) { 1 } else { 2 }).sum()
}

fn rank(deals: Vec<(u64, Deal)>, favourites: &[(u64, String)], genres: &Genres) -> Vec<Deal> {
    let none = Vec::new();
    let mut scored: Vec<(u32, Deal)> = deals
        .into_iter()
        .map(|(id, mut deal)| {
            let own = genres.get(&id).unwrap_or(&none);
            let mut best: (u32, Option<&String>) = (0, None);
            for (game, name) in favourites {
                let score = likeness(own, genres.get(game).unwrap_or(&none));
                if score > best.0 {
                    best = (score, Some(name));
                }
            }
            // Il faut au moins un genre précis et un autre en commun.
            let score = if best.0 >= 3 { best.0 } else { 0 };
            deal.near = best.1.filter(|_| score > 0).cloned();
            (score, deal)
        })
        .collect();
    scored.sort_by(|a, b| b.0.cmp(&a.0).then(b.1.percent.cmp(&a.1.percent)));
    scored.into_iter().map(|(_, deal)| deal).collect()
}

fn steam_id(game: &Game) -> Option<u64> {
    game.id.strip_prefix("steam:")?.parse().ok()
}

/// Les genres d'un jeu ne changent presque jamais : ils sont gardés sur le disque.
fn read_genres(agent: &ureq::Agent, ids: &[u64], cache: &Path) -> Genres {
    let mut genres: Genres = std::fs::read(cache).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let before = genres.len();
    for id in ids {
        if genres.contains_key(id) {
            continue;
        }
        let url = format!("https://store.steampowered.com/api/appdetails?appids={id}&filters=genres&cc=fr&l=french");
        // En cas de refus, inutile d'insister : les promos s'affichent sans rapprochement.
        let Ok(response) = agent.get(&url).call() else { break };
        let Ok(json) = response.into_json::<Value>() else { break };
        let list = json[id.to_string()]["data"]["genres"].as_array().cloned().unwrap_or_default();
        genres.insert(*id, list.iter().filter_map(|g| g["id"].as_str().map(str::to_string)).collect());
    }
    if genres.len() > before {
        if let (Some(dir), Ok(bytes)) = (cache.parent(), serde_json::to_vec(&genres)) {
            let _ = std::fs::create_dir_all(dir).and_then(|_| std::fs::write(cache, bytes));
        }
    }
    genres
}

/// `known` : les jeux déjà achetés, qu'une promo n'intéresse plus.
pub fn fetch(games: &[Game], known: &Known, cache: &Path, now: i64) -> Result<Vec<Deal>, String> {
    let agent = crate::http::agent(Duration::from_secs(20))?;
    let get = |url: &str| -> Result<Value, String> {
        agent.get(url).call().map_err(|e| e.to_string())?.into_json().map_err(|e| e.to_string())
    };
    let steam = get(STEAM);
    let epic = get(EPIC);
    if let (Err(error), Err(_)) = (&steam, &epic) {
        return Err(error.clone());
    }
    let mut result = epic.map(|json| epic_free_games(&json, now)).unwrap_or_default();
    result.retain(|d| !known.has(None, &d.name));
    if let Ok(json) = steam {
        let mut played: Vec<(u64, &Game)> = games.iter().filter_map(|g| Some((steam_id(g)?, g))).collect();
        let deals = steam_deals(&json, known);
        played.sort_by_key(|(_, g)| std::cmp::Reverse(g.playtime_minutes.unwrap_or(0)));
        let favourites: Vec<(u64, String)> = played.iter().take(FAVOURITES).map(|(id, g)| (*id, g.name.clone())).collect();
        let ids: Vec<u64> = favourites.iter().map(|(id, _)| *id).chain(deals.iter().map(|(id, _)| *id)).collect();
        let genres = if favourites.is_empty() { Genres::new() } else { read_genres(&agent, &ids, cache) };
        result.extend(rank(deals, &favourites, &genres));
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn keeps_real_discounts_and_puts_similar_games_first() {
        let item = |id: u64, name: &str, percent: u64| json!({ "id": id, "type": 0, "name": name, "discount_percent": percent, "original_price": 2999, "final_price": 1499, "currency": "EUR", "windows_available": true, "discount_expiration": 1798400000 });
        let json = json!({
            "specials": { "items": [item(1, "Course", 80), item(2, "Quête", 50), item(9, "Déjà installé", 50)] },
            "top_sellers": { "items": [item(2, "Quête", 50), item(3, "Plein tarif", 0)] }
        });
        let deals = steam_deals(&json, &Known::new(&[], [9], &[], &[]));
        assert_eq!(deals.len(), 2);
        assert_eq!((deals[0].1.price, deals[0].1.old_price), (14.99, 29.99));
        let list = |ids: &[&str]| ids.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let genres = Genres::from([(1, list(&["9", "1"])), (2, list(&["3", "1"])), (50, list(&["3", "1"]))]);
        let ranked = rank(deals, &[(50, "Mon RPG".into())], &genres);
        assert_eq!((ranked[0].name.as_str(), ranked[0].near.as_deref()), ("Quête", Some("Mon RPG")));
        assert_eq!(ranked[1].near, None);
    }

    #[test]
    fn keeps_only_current_free_games() {
        let element = |title: &str, start: &str, percent: u64| json!({ "id": title, "title": title, "keyImages": [{ "type": "Thumbnail", "url": "https://cdn.example.com/a.jpg" }], "productSlug": null, "catalogNs": { "mappings": [{ "pageSlug": "bocal-1" }] },
            "price": { "totalPrice": { "originalPrice": 999, "currencyCode": "EUR", "currencyInfo": { "decimals": 2 } } },
            "promotions": { "promotionalOffers": [{ "promotionalOffers": [{ "startDate": start, "endDate": "2026-12-31T16:00:00.000Z", "discountSetting": { "discountPercentage": percent } }] }] } });
        let json = json!({ "data": { "Catalog": { "searchStore": { "elements": [
            element("Bocal", "2026-12-24T16:00:00.000Z", 0), element("Remise", "2026-12-24T16:00:00.000Z", 50), element("Plus tard", "2026-12-30T16:00:00.000Z", 0), { "title": "Sans promo", "promotions": null }
        ] } } } });
        let deals = epic_free_games(&json, timestamp("2026-12-27T12:00:00Z").unwrap());
        assert_eq!(deals.len(), 1);
        assert_eq!((deals[0].name.as_str(), deals[0].old_price, deals[0].url.as_str()), ("Bocal", 9.99, "https://store.epicgames.com/fr/p/bocal-1"));
        assert!(deals[0].ends.is_some());
        assert_eq!(deals[0].image.as_deref(), Some("https://cdn.example.com/a.jpg"));
    }
}
