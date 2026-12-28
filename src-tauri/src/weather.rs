//! Météo d'Open-Meteo, sans clé. Seule la ville choisie est envoyée.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;

#[derive(Debug, Deserialize, Serialize)]
pub struct City {
    name: String,
    region: Option<String>,
    latitude: f64,
    longitude: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Day {
    /// « AAAA-MM-JJ », à l'heure de la ville.
    date: String,
    code: u64,
    low: f64,
    high: f64,
    /// Risque de pluie, en pour cent.
    rain: Option<u64>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Weather {
    temperature: f64,
    code: u64,
    daylight: bool,
    days: Vec<Day>,
}

fn get(url: &str, query: &[(&str, &str)]) -> Result<Value, String> {
    let mut request = crate::http::agent(Duration::from_secs(15))?.get(url);
    for (key, value) in query {
        request = request.query(key, value);
    }
    request.call().map_err(|_| "La météo ne répond pas".to_string())?.into_json().map_err(|e| e.to_string())
}

pub fn cities(name: &str) -> Result<Vec<City>, String> {
    let json = get("https://geocoding-api.open-meteo.com/v1/search", &[("name", name.trim()), ("count", "5"), ("language", "fr")])?;
    Ok(read_cities(&json))
}

fn read_cities(json: &Value) -> Vec<City> {
    let read = |c: &Value| {
        let parts: Vec<&str> = ["admin1", "country"].iter().filter_map(|k| c[*k].as_str()).collect();
        Some(City {
            name: c["name"].as_str()?.into(),
            region: (!parts.is_empty()).then(|| parts.join(", ")),
            latitude: c["latitude"].as_f64()?,
            longitude: c["longitude"].as_f64()?,
        })
    };
    json["results"].as_array().into_iter().flatten().filter_map(read).collect()
}

pub fn forecast(latitude: f64, longitude: f64) -> Result<Weather, String> {
    let json = get(
        "https://api.open-meteo.com/v1/forecast",
        &[
            ("latitude", &latitude.to_string()),
            ("longitude", &longitude.to_string()),
            ("current", "temperature_2m,weather_code,is_day"),
            ("daily", "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"),
            ("timezone", "auto"),
            ("forecast_days", "5"),
        ],
    )?;
    read(&json).ok_or_else(|| "Réponse météo illisible".into())
}

fn read(json: &Value) -> Option<Weather> {
    let (now, daily) = (&json["current"], &json["daily"]);
    let day = |(i, date): (usize, &Value)| {
        Some(Day {
            date: date.as_str()?.into(),
            code: daily["weather_code"][i].as_u64()?,
            low: daily["temperature_2m_min"][i].as_f64()?,
            high: daily["temperature_2m_max"][i].as_f64()?,
            rain: daily["precipitation_probability_max"][i].as_u64(),
        })
    };
    Some(Weather {
        temperature: now["temperature_2m"].as_f64()?,
        code: now["weather_code"].as_u64()?,
        daylight: now["is_day"].as_u64() == Some(1),
        days: daily["time"].as_array()?.iter().enumerate().filter_map(day).collect(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reads_the_forecast() {
        let json = json!({
            "current": { "temperature_2m": 6.4, "weather_code": 61, "is_day": 0 },
            "daily": { "time": ["2026-12-28", "2026-12-29"], "weather_code": [61, 3], "temperature_2m_max": [8.1, 7.0], "temperature_2m_min": [3.2, null], "precipitation_probability_max": [90, 10] }
        });
        let weather = read(&json).unwrap();
        assert!(!weather.daylight);
        assert_eq!(weather.days, [Day { date: "2026-12-28".into(), code: 61, low: 3.2, high: 8.1, rain: Some(90) }]);
        assert_eq!(read(&json!({ "error": true })), None);
        assert!(read_cities(&json!({ "generationtime_ms": 0.5 })).is_empty());
    }

    #[test]
    #[ignore = "demande internet"]
    fn finds_a_real_city() {
        let list = cities("Saint-Étienne").unwrap();
        let weather = forecast(list[0].latitude, list[0].longitude).unwrap();
        println!("{list:?}\n{weather:?}");
        assert_eq!(weather.days.len(), 5);
    }
}
