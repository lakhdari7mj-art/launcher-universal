//! Liste de souhaits Steam et prix du moment. Aucun compte ni clé : la liste doit être visible de tous.

use crate::stats::Title;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;

const API: &str = "https://api.steampowered.com";
const IMAGES: &str = "https://shared.akamai.steamstatic.com/store_item_assets/";
/// Nombre de jeux demandés à la fois au magasin.
const BATCH: usize = 50;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Wish {
    pub id: u64,
    pub name: String,
    /// Absent si le jeu n'est pas encore en vente.
    pub price: Option<f64>,
    pub old_price: Option<f64>,
    pub percent: u64,
    pub currency: &'static str,
    /// Fin de la promo, en secondes depuis 1970.
    pub ends: Option<i64>,
    pub url: String,
    pub image: Option<String>,
    /// Prix à partir duquel prévenir. Sans lui, toute promo compte.
    pub target: Option<f64>,
    pub wanted_price: bool,
}

/// Réglages des alertes, gardés sur le PC.
#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct Settings {
    pub alerts: bool,
    /// Programme lancé par Windows pour vérifier les prix.
    pub exe: String,
    pub targets: HashMap<u64, f64>,
    /// Prix déjà annoncés : une même promo n'est signalée qu'une fois.
    pub told: HashMap<u64, f64>,
    pub checked: i64,
}

impl Settings {
    pub fn read(file: &Path) -> Self {
        std::fs::read(file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }

    pub fn write(&self, file: &Path) -> Result<(), String> {
        replace(file, &serde_json::to_vec(self).map_err(|e| e.to_string())?)
    }

    /// Les jeux à annoncer : au bon prix, et pas déjà signalés à ce prix.
    pub fn news<'a>(&mut self, wishes: &'a [Wish]) -> Vec<&'a Wish> {
        let wanted: HashMap<u64, f64> = wishes.iter().filter(|w| w.wanted_price).filter_map(|w| Some((w.id, w.price?))).collect();
        let news = wishes.iter().filter(|w| wanted.get(&w.id).is_some_and(|price| self.told.get(&w.id) != Some(price))).collect();
        self.told = wanted;
        news
    }
}

/// Passe par un second fichier : une coupure ne peut pas abîmer le premier.
pub fn replace(file: &Path, bytes: &[u8]) -> Result<(), String> {
    let draft = file.with_extension("tmp");
    file.parent()
        .map_or(Ok(()), std::fs::create_dir_all)
        .and_then(|_| std::fs::write(&draft, bytes))
        .and_then(|_| std::fs::rename(&draft, file))
        .map_err(|e| e.to_string())
}

/// Les identifiants dans l'ordre choisi sur Steam. `None` : liste privée ou vide, Steam ne fait pas la différence.
fn wished(json: &Value) -> Option<Vec<u64>> {
    let mut items: Vec<(u64, u64)> = json["response"]["items"]
        .as_array()?
        .iter()
        // Les jeux jamais classés ont la priorité 0 : ils passent à la fin.
        .filter_map(|i| Some((i["priority"].as_u64().filter(|p| *p > 0).unwrap_or(u64::MAX), i["appid"].as_u64()?)))
        .collect();
    items.sort_by_key(|(priority, _)| *priority);
    Some(items.into_iter().map(|(_, id)| id).collect())
}

/// Steam écrit certains nombres comme du texte.
pub fn cents(value: &Value) -> Option<f64> {
    value.as_f64().or_else(|| value.as_str()?.parse().ok()).map(|c| c / 100.0)
}

fn seconds(value: &Value) -> Option<i64> {
    value.as_i64().or_else(|| value.as_str()?.parse().ok())
}

pub fn image(item: &Value) -> Option<String> {
    let assets = &item["assets"];
    let (format, file) = assets["asset_url_format"].as_str().zip(assets["header"].as_str())?;
    Some(format!("{IMAGES}{}", format.replace("${FILENAME}", file)))
}

fn read_item(item: &Value, targets: &HashMap<u64, f64>) -> Option<Wish> {
    let id = item["appid"].as_u64()?;
    let offer = &item["best_purchase_option"];
    let price = if item["is_free"] == true { Some(0.0) } else { cents(&offer["final_price_in_cents"]) };
    let percent = offer["discount_pct"].as_u64().unwrap_or(0);
    let target = targets.get(&id).copied();
    Some(Wish {
        id,
        name: item["name"].as_str()?.to_string(),
        price,
        old_price: cents(&offer["original_price_in_cents"]).filter(|_| percent > 0),
        percent,
        currency: "EUR",
        ends: offer["active_discounts"].as_array().into_iter().flatten().filter_map(|d| seconds(&d["discount_end_date"])).filter(|t| *t > 0).min(),
        url: format!("https://store.steampowered.com/app/{id}"),
        image: image(item),
        target,
        wanted_price: price.is_some_and(|p| target.map_or(percent > 0, |t| p <= t)),
    })
}

pub fn get(agent: &ureq::Agent, method: &str, parameter: &str, value: &str) -> Result<Value, String> {
    let request = agent.get(&format!("{API}/{method}/v1/")).query(parameter, value);
    request.call().map_err(|e| e.to_string())?.into_json().map_err(|e| e.to_string())
}

/// Ce qu'il faut pour présenter un jeu : image, date, étiquettes, avis et description.
pub fn full() -> Value {
    json!({ "include_assets": true, "include_release": true, "include_tag_count": 20, "include_reviews": true, "include_basic_info": true })
}

/// Les fiches courtes du magasin, dans l'ordre demandé.
pub fn items(agent: &ureq::Agent, ids: &[u64]) -> Result<Vec<Value>, String> {
    items_with(agent, ids, &json!({ "include_assets": true, "include_release": true, "include_tag_count": 20 }))
}

pub fn items_with(agent: &ureq::Agent, ids: &[u64], data: &Value) -> Result<Vec<Value>, String> {
    let mut items = Vec::new();
    for batch in ids.chunks(BATCH) {
        let question = json!({
            "ids": batch.iter().map(|id| json!({ "appid": id })).collect::<Vec<_>>(),
            "context": { "language": "french", "country_code": "FR" },
            "data_request": data
        });
        let json = get(agent, "IStoreBrowseService/GetItems", "input_json", &question.to_string())?;
        let found = json["response"]["store_items"].as_array().ok_or("Réponse inattendue de Steam")?;
        // Steam ne garantit pas l'ordre des réponses.
        items.extend(batch.iter().filter_map(|id| found.iter().find(|i| i["appid"].as_u64() == Some(*id)).cloned()));
    }
    Ok(items)
}

/// Nom et image de quelques jeux.
pub fn titles(ids: &[u64]) -> Result<HashMap<u64, Title>, String> {
    let agent = crate::http::agent(Duration::from_secs(10))?;
    let title = |item: &Value| Some((item["appid"].as_u64()?, Title { name: item["name"].as_str()?.to_string(), image: image(item) }));
    Ok(items(&agent, ids)?.iter().filter_map(title).collect())
}

/// Les jeux de la liste, sans leurs prix.
pub fn wished_ids(agent: &ureq::Agent, steam_id: u64) -> Result<Vec<u64>, String> {
    Ok(wished(&get(agent, "IWishlistService/GetWishlist", "steamid", &steam_id.to_string())?).unwrap_or_default())
}

/// `None` si la liste est privée ou vide.
pub fn fetch(steam_id: u64, targets: &HashMap<u64, f64>) -> Result<Option<Vec<Wish>>, String> {
    let agent = crate::http::agent(Duration::from_secs(20))?;
    let Some(ids) = wished(&get(&agent, "IWishlistService/GetWishlist", "steamid", &steam_id.to_string())?) else {
        return Ok(None);
    };
    let mut wishes: Vec<Wish> = items(&agent, &ids)?.iter().filter_map(|item| read_item(item, targets)).collect();
    // Les jeux au bon prix d'abord, puis les autres promos, chacun dans l'ordre de la liste.
    wishes.sort_by_key(|w| (!w.wanted_price, w.percent == 0));
    Ok(Some(wishes))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: u64, cents: &str, percent: u64) -> Value {
        json!({ "appid": id, "name": format!("Jeu {id}"), "assets": { "asset_url_format": "steam/apps/1/${FILENAME}?t=2", "header": "header.jpg" },
            "best_purchase_option": { "final_price_in_cents": cents, "original_price_in_cents": "2999", "discount_pct": percent, "active_discounts": [{ "discount_end_date": 1798400000 }] } })
    }

    #[test]
    fn reads_the_list_and_the_prices() {
        assert_eq!(wished(&json!({ "response": {} })), None);
        let list = json!({ "response": { "items": [{ "appid": 1, "priority": 0 }, { "appid": 2, "priority": 5 }, { "appid": 3, "priority": 1 }] } });
        assert_eq!(wished(&list), Some(vec![3, 2, 1]));

        let promo = read_item(&item(1, "1499", 50), &HashMap::new()).unwrap();
        assert_eq!((promo.price, promo.old_price, promo.ends, promo.wanted_price), (Some(14.99), Some(29.99), Some(1798400000), true));
        assert_eq!(promo.image.as_deref(), Some("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/header.jpg?t=2"));
        assert!(!read_item(&item(1, "1499", 50), &HashMap::from([(1, 10.0)])).unwrap().wanted_price);
        let unreleased = read_item(&json!({ "appid": 4, "name": "À venir" }), &HashMap::from([(4, 10.0)])).unwrap();
        assert_eq!((unreleased.price, unreleased.wanted_price), (None, false));
    }

    #[test]
    fn tells_each_promo_once() {
        let promo = |cents| vec![read_item(&item(1, cents, 50), &HashMap::new()).unwrap()];
        let mut settings = Settings::default();
        assert_eq!(settings.news(&promo("1499")).len(), 1);
        assert_eq!(settings.news(&promo("1499")).len(), 0);
        assert_eq!(settings.news(&promo("999")).len(), 1);
        // Promo finie, puis une nouvelle au même prix.
        assert_eq!(settings.news(&[]).len(), 0);
        assert_eq!(settings.news(&promo("999")).len(), 1);

        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("souhaits.json");
        settings.targets.insert(7, 12.5);
        settings.write(&file).unwrap();
        settings.write(&file).unwrap();
        assert_eq!(Settings::read(&file).targets, HashMap::from([(7, 12.5)]));
    }

    /// Le compte public donné en exemple dans la documentation de Steam.
    #[test]
    #[ignore = "interroge le vrai Steam"]
    fn asks_the_real_wishlist() {
        let agent = crate::http::agent(Duration::from_secs(20)).unwrap();
        let raw = get(&agent, "IWishlistService/GetWishlist", "steamid", "76561197960435530");
        println!("souhaits : {}", format!("{raw:?}").chars().take(600).collect::<String>());
        let question = json!({ "ids": [{ "appid": 1145360 }, { "appid": 292030 }], "context": { "language": "french", "country_code": "FR" }, "data_request": { "include_assets": true, "include_release": true } });
        let raw = get(&agent, "IStoreBrowseService/GetItems", "input_json", &question.to_string());
        println!("magasin : {}", format!("{raw:?}").chars().take(6000).collect::<String>());
        let wishes = fetch(76561197960435530, &HashMap::new());
        println!("lus : {:?}", wishes.as_ref().map(|w| w.as_ref().map(|w| (w.len(), w.iter().take(3).cloned().collect::<Vec<_>>()))));
        assert!(wishes.is_ok());
    }
}
