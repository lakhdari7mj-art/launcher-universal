//! Le chat : Ollama lit la conversation et répond au fil de l'écriture, ou choisit des outils.
//! Les consignes, les outils et leur exécution sont dans `src/lib/engine.ts` et `src/lib/tools.ts`.

use crate::ai::{self, Outcome};
use serde::Serialize;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader};
use std::time::{Duration, Instant};

const LENGTH: u32 = 1000;
const TEMPERATURE: f64 = 0.2;
const CHECK_EVERY: Duration = Duration::from_secs(3);

/// Un outil demandé par l'IA. Rien n'est fait ici : l'interface vérifie, puis agit.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Call {
    pub name: String,
    pub args: Value,
}

fn request(messages: Vec<Value>, tools: &Value) -> Value {
    let mut request = ai::talk(TEMPERATURE, LENGTH, messages);
    if tools.as_array().is_some_and(|t| !t.is_empty()) {
        request["tools"] = tools.clone();
    }
    request
}

/// Charge le modèle et lui fait lire ses consignes, pour que la première réponse parte tout de suite.
pub fn warm(server: &str, messages: Vec<Value>, tools: &Value) -> Outcome {
    let mut request = request(messages, tools);
    request["stream"] = json!(false);
    request["options"]["num_predict"] = json!(1);
    let agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(2)).timeout(Duration::from_secs(120)).build();
    match ai::send(&agent, server, request).map(|r| r.into_string()) {
        Ok(_) => Outcome::Said { calls: Vec::new() },
        Err(trouble) => trouble,
    }
}

/// `say` reçoit chaque bout de texte. `stopped` et `playing` arrêtent la réponse en route.
pub fn converse(server: &str, messages: Vec<Value>, tools: &Value, playing: impl Fn() -> bool, stopped: impl Fn() -> bool, say: impl Fn(&str)) -> Outcome {
    if playing() {
        return Outcome::Playing;
    }
    // Pas de durée totale : une longue réponse a le droit de prendre son temps, tant qu'elle avance.
    let agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(2)).timeout_read(Duration::from_secs(180)).build();
    let response = match ai::send(&agent, server, request(messages.clone(), tools)) {
        // Un modèle choisi à la main peut ne pas connaître les outils : il répond alors sans eux.
        Err(Outcome::Failed { reason }) if reason.contains("does not support tools") => ai::send(&agent, server, request(messages, &Value::Null)),
        other => other,
    };
    let response = match response {
        Ok(response) => response,
        Err(trouble) => return trouble,
    };
    let mut calls = Vec::new();
    let mut checked = Instant::now();
    // Quitter la boucle ferme la connexion : Ollama arrête aussitôt d'écrire.
    for line in BufReader::new(response.into_reader()).lines() {
        if stopped() {
            return Outcome::Said { calls: Vec::new() };
        }
        if checked.elapsed() >= CHECK_EVERY {
            if playing() {
                return Outcome::Playing;
            }
            checked = Instant::now();
        }
        let json: Value = match line.map_err(|e| e.to_string()).and_then(|l| serde_json::from_str(&l).map_err(|e| e.to_string())) {
            Ok(json) => json,
            Err(reason) => return Outcome::Failed { reason },
        };
        if let Some(reason) = json["error"].as_str() {
            return Outcome::Failed { reason: reason.into() };
        }
        for call in json["message"]["tool_calls"].as_array().into_iter().flatten() {
            if let Some(name) = call["function"]["name"].as_str() {
                let args = Some(&call["function"]["arguments"]).filter(|a| a.is_object()).cloned().unwrap_or_else(|| json!({}));
                calls.push(Call { name: name.into(), args });
            }
        }
        if let Some(text) = json["message"]["content"].as_str().filter(|t| !t.is_empty()) {
            say(text);
        }
        if json["done"] == true {
            return Outcome::Said { calls };
        }
    }
    Outcome::Failed { reason: "réponse interrompue".into() }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::tests::serve;
    use std::cell::RefCell;

    fn run(answer: &str, stopped: impl Fn() -> bool) -> (Outcome, String, Value) {
        let (url, thread) = serve("200 OK", answer.into());
        let said = RefCell::new(String::new());
        let tools = json!([{ "type": "function", "function": { "name": "ouvrir" } }]);
        let outcome = converse(&url, vec![json!({ "role": "user", "content": "Bonjour" })], &tools, || false, stopped, |t| said.borrow_mut().push_str(t));
        (outcome, said.into_inner(), thread.join().unwrap())
    }

    const NOTHING: Outcome = Outcome::Said { calls: Vec::new() };
    const TWO: &str = "{\"message\":{\"content\":\"Sa\"}}\n{\"message\":{\"content\":\"lut\"}}\n{\"message\":{\"content\":\"\"},\"done\":true}\n";

    #[test]
    fn says_the_answer_piece_by_piece() {
        let (outcome, said, sent) = run(TWO, || false);
        assert_eq!((outcome, said.as_str()), (NOTHING, "Salut"));
        assert_eq!((sent["stream"].as_bool(), sent["messages"][0]["role"].as_str()), (Some(true), Some("user")));
        assert_eq!(sent["tools"][0]["function"]["name"], "ouvrir");
    }

    #[test]
    fn hands_over_the_chosen_tools() {
        let answer = "{\"message\":{\"content\":\"\",\"tool_calls\":[{\"function\":{\"name\":\"ouvrir\",\"arguments\":{\"nom\":\"Alpha\"}}},{\"function\":{\"name\":\"meteo\"}}]}}\n{\"message\":{\"content\":\"\"},\"done\":true}\n";
        let calls = vec![Call { name: "ouvrir".into(), args: json!({ "nom": "Alpha" }) }, Call { name: "meteo".into(), args: json!({}) }];
        assert_eq!(run(answer, || false).0, Outcome::Said { calls });
    }

    #[test]
    fn stops_and_reports_trouble() {
        assert_eq!(run(TWO, || true).1, "");
        assert_eq!(run("{\"error\":\"plus de mémoire\"}\n", || false).0, Outcome::Failed { reason: "plus de mémoire".into() });
        assert!(matches!(run("{\"message\":{\"content\":\"Sa\"}}\n", || false).0, Outcome::Failed { .. }));
        assert_eq!(converse("http://127.0.0.1:1", vec![], &Value::Null, || true, || false, |_| ()), Outcome::Playing);
    }
}
