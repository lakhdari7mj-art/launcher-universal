//! « Je joue à quoi ce soir ? » : l'IA choisit parmi les jeux installés.

use crate::ai::{self, Outcome, Pick};
use crate::details::Details;
use crate::games::Game;
use serde_json::{json, Value};

const MAX_GAMES: usize = 60;
const MAX_WISH: usize = 300;

fn line(number: usize, game: &Game, details: Option<&Details>, now: i64) -> String {
    let mut facts = Vec::new();
    if let Some(d) = details {
        facts.push(format!("genres : {}", d.genres.join(", ")));
        facts.push(format!("modes : {}", d.modes.join(", ")));
        facts.push(d.description.chars().take(140).collect());
    }
    facts.push(match game.playtime_minutes {
        Some(m) if m >= 60 => format!("déjà joué {} h", m / 60),
        Some(m) if m > 0 => "à peine commencé".into(),
        Some(_) => "jamais lancé".into(),
        None => "temps de jeu inconnu".into(),
    });
    if let Some(last) = game.last_played {
        facts.push(format!("dernière partie il y a {} jours", (now - last as i64).max(0) / 86400));
    }
    format!("{number}. {} ({})", game.name, facts.join(" ; "))
}

fn request(games: &[(Game, Option<Details>)], minutes: u32, mood: &str, wish: &str, now: i64) -> Value {
    let list: Vec<String> = games.iter().enumerate().map(|(i, (g, d))| line(i + 1, g, d.as_ref(), now)).collect();
    let wish: String = wish.chars().take(MAX_WISH).collect();
    ai::chat(
        // Un peu de variété : redemander doit pouvoir donner autre chose.
        0.7,
        400,
        json!({
            "type": "object",
            "properties": { "choix": { "type": "array", "minItems": 1, "maxItems": 3, "items": {
                "type": "object",
                "properties": { "numero": { "type": "integer" }, "raison": { "type": "string" } },
                "required": ["numero", "raison"]
            } } },
            "required": ["choix"]
        }),
        "Tu aides une personne à choisir un jeu pour ce soir, parmi ses jeux installés seulement. Tu écris en français et tu la tutoies. \
Donne trois jeux différents, du meilleur choix au moins bon, ou moins si la liste est plus courte. Tiens compte du temps disponible, de l'envie et de ce que tu sais des jeux. \
Ignore les logiciels qui ne sont pas des jeux. « numero » : le numéro du jeu dans la liste. \
« raison » : une phrase courte et concrète qui dit pourquoi ce jeu convient ce soir. N'invente ni durée ni chiffre.",
        &format!("Temps disponible : {minutes} minutes.\nEnvie : {mood}.\nPrécision : {}\n\nJeux installés :\n{}", if wish.trim().is_empty() { "aucune" } else { wish.trim() }, list.join("\n")),
    )
}

fn read(answer: &Value, games: &[(Game, Option<Details>)]) -> Outcome {
    let mut picks: Vec<Pick> = Vec::new();
    for choice in answer["choix"].as_array().into_iter().flatten() {
        // Un numéro inventé ou répété est ignoré.
        let game = choice["numero"].as_u64().and_then(|n| games.get((n as usize).checked_sub(1)?));
        let (Some((game, _)), Some(reason)) = (game, choice["raison"].as_str()) else { continue };
        if picks.len() < 3 && picks.iter().all(|p| p.id != game.id) {
            picks.push(Pick { id: game.id.clone(), reason: reason.trim().to_string() });
        }
    }
    if picks.is_empty() {
        return Outcome::Failed { reason: "aucun jeu choisi".into() };
    }
    Outcome::Picked { picks }
}

/// `describe` donne la fiche d'un jeu, si elle est déjà là ou vite trouvée.
pub fn choose(games: &[Game], minutes: u32, mood: &str, wish: &str, now: i64, describe: impl Fn(&Game) -> Option<Details>) -> Outcome {
    if ai::playing(games) {
        return Outcome::Playing;
    }
    let mut games = games.to_vec();
    games.sort_by_key(|g| std::cmp::Reverse(g.last_played));
    games.truncate(MAX_GAMES);
    let games: Vec<_> = games.into_iter().map(|g| { let d = describe(&g); (g, d) }).collect();
    let outcome = ai::ask(ai::OLLAMA, request(&games, minutes, mood, wish, now)).map_or_else(|e| e, |answer| read(&answer, &games));
    if outcome != Outcome::OllamaClosed {
        ai::release();
    }
    outcome
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::games::Store;

    fn game(id: &str, playtime: Option<u64>) -> (Game, Option<Details>) {
        (Game { id: id.into(), name: format!("Jeu {id}"), store: Store::Steam, size_bytes: None, last_played: Some(86400), playtime_minutes: playtime, drive: String::new(), folder: Default::default(), launch: String::new(), header: None, hero: None, cover: None }, None)
    }

    #[test]
    fn describes_games_and_the_evening() {
        let sent = request(&[game("a", Some(125)), game("b", None)], 60, "détente", "avec ma sœur", 3 * 86400);
        let text = sent["messages"][1]["content"].as_str().unwrap();
        assert!(text.contains("60 minutes") && text.contains("détente") && text.contains("avec ma sœur"));
        assert!(text.contains("1. Jeu a (déjà joué 2 h ; dernière partie il y a 2 jours)") && text.contains("2. Jeu b (temps de jeu inconnu"), "{text}");
    }

    #[test]
    fn keeps_only_real_games_once() {
        let games = [game("a", None), game("b", None)];
        let answer = json!({ "choix": [{ "numero": 2, "raison": " Court. " }, { "numero": 9, "raison": "x" }, { "numero": 0, "raison": "x" }, { "numero": 2, "raison": "x" }] });
        assert_eq!(read(&answer, &games), Outcome::Picked { picks: vec![Pick { id: "b".into(), reason: "Court.".into() }] });
        assert!(matches!(read(&json!({}), &games), Outcome::Failed { .. }));
    }
}
