//! Prochaines sorties du magasin Steam, choisies d'après les étiquettes des jeux préférés. Aucune clé ni IA.

use crate::games::Game;
use crate::owned::Known;
use crate::wishlist;
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::time::Duration;

const STEAM_FAVOURITES: usize = 8;
const XBOX_FAVOURITES: usize = 4;
/// Étiquettes cherchées. Le magasin rend les jeux qui en ont au moins une.
const SEARCHED: usize = 6;
const ASKED: usize = 200;
/// Ordre du magasin : les plus demandés d'abord.
const POPULAR: u32 = 12;
const SHOWN: usize = 30;
/// Étiquettes trop répandues pour dire un goût : solo, multijoueur, action, aventure, indépendant, occasionnel, 2D, 3D, simulation, stratégie, gratuit, accès anticipé.
const COMMON: &[u64] = &[4182, 3859, 19, 21, 492, 597, 3871, 4191, 599, 9, 113, 493];

/// Jeux pour adultes : descripteurs « réservé aux adultes » et « nudité fréquente », étiquettes « NSFW » et « Hentai ».
const ADULT_DESCRIPTORS: &[u64] = &[3, 4];
const ADULT_TAGS: &[u64] = &[24904, 9130];

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Release {
    pub id: u64,
    pub name: String,
    pub image: Option<String>,
    pub url: String,
    /// Secondes depuis 1970.
    pub date: Option<i64>,
    /// « day », « month » ou « unknown » : beaucoup de jeux n'annoncent qu'un mois.
    pub precision: &'static str,
    /// Jeu préféré le plus proche.
    pub near: Option<String>,
    pub wished: bool,
}

/// Un jeu préféré : numéro Steam et nom.
type Favourite = (u64, String);

/// `page` donne le numéro Steam d'un jeu Xbox, si sa fiche est connue.
pub fn favourites(games: &[Game], page: impl Fn(&Game) -> Option<u64>) -> Vec<Favourite> {
    let mut steam: Vec<(u64, &Game)> = games.iter().filter_map(|g| Some((g.id.strip_prefix("steam:")?.parse().ok()?, g))).collect();
    steam.sort_by_key(|(_, g)| std::cmp::Reverse(g.playtime_minutes.unwrap_or(0)));
    let mut xbox: Vec<&Game> = games.iter().filter(|g| g.id.starts_with("xbox:")).collect();
    xbox.sort_by_key(|g| std::cmp::Reverse(g.last_played));
    let steam = steam.into_iter().take(STEAM_FAVOURITES).map(|(id, g)| (id, g.name.clone()));
    let xbox = xbox.into_iter().filter_map(|g| Some((page(g)?, g.name.clone()))).take(XBOX_FAVOURITES);
    steam.chain(xbox).collect()
}

/// Les étiquettes utiles d'un jeu, de la plus à la moins marquante.
fn tags(item: &Value) -> Vec<u64> {
    let listed = item["tags"].as_array().into_iter().flatten().filter_map(|t| t["tagid"].as_u64());
    listed.filter(|t| !COMMON.contains(t)).collect()
}

pub fn adult(item: &Value) -> bool {
    let described = item["content_descriptorids"].as_array().into_iter().flatten().filter_map(Value::as_u64).any(|d| ADULT_DESCRIPTORS.contains(&d));
    described || tags(item).iter().any(|t| ADULT_TAGS.contains(t))
}

/// Les étiquettes les plus présentes chez les jeux préférés, avec plus de poids pour les premières.
fn tastes(favourites: &[Vec<u64>]) -> Vec<u64> {
    let mut weights: HashMap<u64, usize> = HashMap::new();
    for tags in favourites {
        for (rank, tag) in tags.iter().take(10).enumerate() {
            *weights.entry(*tag).or_default() += 10 - rank;
        }
    }
    let mut list: Vec<(u64, usize)> = weights.into_iter().collect();
    list.sort_by_key(|(tag, weight)| (std::cmp::Reverse(*weight), *tag));
    list.into_iter().take(SEARCHED).map(|(tag, _)| tag).collect()
}

/// Part des étiquettes en commun, de 0 à 1.
fn likeness(a: &[u64], b: &[u64]) -> f64 {
    let common = a.iter().filter(|t| b.contains(t)).count() as f64;
    if a.is_empty() || b.is_empty() { 0.0 } else { common / ((a.len() * b.len()) as f64).sqrt() }
}

fn question(tastes: &[u64], sort: u32, count: usize) -> Value {
    let mut filters = json!({ "coming_soon_only": true, "type_filters": { "include_games": true } });
    if !tastes.is_empty() {
        filters["tagids_must_match"] = json!([{ "tagids": tastes }]);
    }
    json!({
        "query": { "start": 0, "count": count, "sort": sort, "filters": filters },
        "context": { "language": "french", "country_code": "FR" },
        "data_request": { "include_assets": true, "include_release": true, "include_tag_count": 20 }
    })
}

fn read(item: &Value, favourites: &[(Vec<u64>, String)], wished: bool, now: i64) -> Option<(f64, Release)> {
    let id = item["appid"].as_u64()?;
    let release = &item["release"];
    let date = release["steam_release_date"].as_i64().filter(|t| *t > 0);
    // Certains studios écrivent une date fantaisiste, comme 2080.
    if date.is_some_and(|t| t > now + 3 * 365 * 86400) {
        return None;
    }
    let precision = match (date, release["coming_soon_display"].as_str()) {
        (Some(_), Some("date_full")) => "day",
        (Some(_), Some("date_month")) => "month",
        _ => "unknown",
    };
    // Une date passée pour un jeu « à venir » n'a pas été mise à jour.
    if release["is_coming_soon"] != true || (precision == "day" && date? < now - 86400) || (!wished && adult(item)) {
        return None;
    }
    let own = tags(item);
    let best = favourites.iter().map(|(tags, name)| (likeness(&own, tags), name)).max_by(|a, b| a.0.total_cmp(&b.0));
    let score = best.map_or(0.0, |b| b.0);
    let release = Release {
        id,
        name: item["name"].as_str()?.to_string(),
        image: wishlist::image(item),
        url: format!("https://store.steampowered.com/app/{id}"),
        date: date.filter(|_| precision != "unknown"),
        precision,
        near: best.filter(|b| b.0 >= 0.3).map(|b| b.1.clone()),
        wished,
    };
    Some((score, release))
}

/// Les souhaits d'abord, puis les plus proches des goûts, rangés par date. Les jeux sans date finissent la liste.
fn choose(mut found: Vec<(f64, Release)>) -> Vec<Release> {
    let mut seen = HashSet::new();
    found.sort_by(|a, b| b.1.wished.cmp(&a.1.wished).then(b.0.total_cmp(&a.0)));
    // Un jeu sans date n'aide pas un calendrier : gardé seulement s'il est souhaité.
    let mut list: Vec<Release> = found.into_iter().map(|(_, r)| r).filter(|r| (r.wished || r.date.is_some()) && seen.insert(r.id)).take(SHOWN).collect();
    list.sort_by_key(|r| (r.date.unwrap_or(i64::MAX), r.name.clone()));
    list
}

pub fn fetch(favourites: &[Favourite], steam_id: Option<u64>, known: &Known, now: i64) -> Result<Vec<Release>, String> {
    let agent = crate::http::agent(Duration::from_secs(20))?;
    let ids: Vec<u64> = favourites.iter().map(|(id, _)| *id).collect();
    let items = if ids.is_empty() { Vec::new() } else { wishlist::items(&agent, &ids)? };
    let loved: Vec<(Vec<u64>, String)> = items
        .iter()
        .filter_map(|item| Some((tags(item), favourites.iter().find(|(id, _)| Some(*id) == item["appid"].as_u64())?.1.clone())))
        .collect();
    let tastes = tastes(&loved.iter().map(|(tags, _)| tags.clone()).collect::<Vec<_>>());
    let json = wishlist::get(&agent, "IStoreQueryService/Query", "input_json", &question(&tastes, POPULAR, ASKED).to_string())?;
    let coming = json["response"]["store_items"].as_array().ok_or("Réponse inattendue de Steam")?;

    // Une liste de souhaits privée n'empêche pas le calendrier.
    let wished = steam_id.and_then(|id| wishlist::wished_ids(&agent, id).ok()).unwrap_or_default();
    let wished_items = if wished.is_empty() { Vec::new() } else { wishlist::items(&agent, &wished).unwrap_or_default() };
    let all = wished_items.iter().chain(coming);
    Ok(choose(all.filter(|i| !known.has(i["appid"].as_u64(), i["name"].as_str().unwrap_or_default())).filter_map(|i| read(i, &loved, wished.contains(&i["appid"].as_u64()?), now)).collect()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::games::Store;

    const NOW: i64 = 1_798_000_000;

    fn item(id: u64, tags: &[u64], days: i64, display: &str) -> Value {
        json!({ "appid": id, "name": format!("Jeu {id}"), "tags": tags.iter().map(|t| json!({ "tagid": t, "weight": 1 })).collect::<Vec<_>>(),
            "release": { "is_coming_soon": true, "steam_release_date": NOW + days * 86400, "coming_soon_display": display } })
    }

    #[test]
    fn finds_tastes_without_common_tags() {
        let games = [item(1, &[19, 100, 200], 0, ""), item(2, &[100, 300, 492], 0, "")];
        assert_eq!(tastes(&games.iter().map(tags).collect::<Vec<_>>()), [100, 200, 300]);
    }

    #[test]
    fn orders_by_date_and_drops_old_ones() {
        let loved = vec![(vec![100, 200], "Mon RPG".to_string())];
        let read = |item: Value, wished| read(&item, &loved, wished, NOW);
        let found = [
            read(item(1, &[100, 200], 30, "date_month"), false),
            read(item(2, &[900], 5, "date_full"), false),
            read(item(3, &[100], -9, "date_full"), false),
            read(item(4, &[100], 90, "text_tba"), false),
            read(item(5, &[900], 90, "date_quarter"), true),
        ];
        assert!(found[2].is_none());
        assert!(read(item(8, &[100], 9000, "date_full"), false).is_none());
        assert!(read(item(6, &[100, 24904], 5, "date_full"), false).is_none());
        let mut described = item(7, &[100], 5, "date_full");
        described["content_descriptorids"] = json!([1, 3]);
        assert!(read(described, false).is_none());
        let list = choose(found.into_iter().flatten().collect());
        assert_eq!(list.iter().map(|r| (r.id, r.precision, r.near.is_some())).collect::<Vec<_>>(), [(2, "day", false), (1, "month", true), (5, "unknown", false)]);
    }

    #[test]
    fn mixes_steam_and_xbox_favourites() {
        let game = |id: &str, playtime| Game { id: id.into(), name: id.into(), store: Store::Steam, size_bytes: None, last_played: None, playtime_minutes: playtime, drive: String::new(), folder: Default::default(), launch: String::new(), header: None, hero: None, cover: None, logo: None };
        let games = [game("steam:1", Some(5)), game("steam:2", Some(50)), game("xbox:A", None), game("xbox:B", None)];
        let list = favourites(&games, |g| (g.id == "xbox:B").then_some(9));
        assert_eq!(list.iter().map(|f| f.0).collect::<Vec<_>>(), [2, 1, 9]);
    }

    #[test]
    #[ignore = "interroge le vrai Steam"]
    fn asks_the_real_calendar() {
        let agent = crate::http::agent(Duration::from_secs(20)).unwrap();
        let raw = wishlist::get(&agent, "IStoreQueryService/Query", "input_json", &question(ADULT_TAGS, POPULAR, 8).to_string()).unwrap();
        for item in raw["response"]["store_items"].as_array().unwrap() {
            println!("écarté : {} {}", item["name"], item["content_descriptorids"]);
            assert!(adult(item));
        }
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs() as i64;
        let list = fetch(&[(292030, "The Witcher 3".into()), (1145360, "Hades".into())], None, &Known::default(), now).unwrap();
        for release in &list {
            println!("sortie : {release:?}");
        }
        assert!(!list.is_empty());
    }
}
