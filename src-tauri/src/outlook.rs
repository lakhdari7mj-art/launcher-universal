//! Lecture seule d'une adresse Outlook personnelle, par Microsoft Graph et le seul droit « Mail.Read ».
//! La personne se connecte sur le site de Microsoft : l'app ne voit jamais son mot de passe.

use crate::mail::{parse, Mail, MAX_MAILS};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::io::Read;
use std::time::Duration;

const LOGIN: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0";
const GRAPH: &str = "https://graph.microsoft.com/v1.0/me";
const SCOPE: &str = "offline_access https://graph.microsoft.com/Mail.Read";
const FIELDS: &str = "id,receivedDateTime,isRead,isDraft,webLink";
/// Assez pour le texte et les images incluses, sans télécharger les grosses pièces jointes.
const MAX_BYTES: u64 = 500_000;
/// Microsoft refuse plus de quatre demandes à la fois pour une même boîte.
const AT_ONCE: usize = 4;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Outlook {
    pub client_id: String,
    pub refresh_token: String,
}

/// Connexion en cours : la personne tape un code sur le site de Microsoft.
#[derive(Clone)]
pub struct Pending {
    client_id: String,
    device_code: String,
}

#[derive(Serialize)]
pub struct Code {
    pub code: String,
    /// Secondes à laisser entre deux vérifications.
    pub interval: u64,
    /// La page de Microsoft où taper le code.
    pub page: &'static str,
}

/// Où Microsoft demande le code. L'app n'ouvre que ces adresses, quoi que réponde le serveur.
pub const DEVICE_PAGES: [&str; 5] = ["https://www.microsoft.com/link", "https://microsoft.com/link", "https://microsoft.com/devicelogin", "https://www.microsoft.com/devicelogin", "https://login.microsoft.com/device"];

fn page(json: &Value) -> &'static str {
    DEVICE_PAGES.into_iter().find(|p| json["verification_uri"] == *p).unwrap_or(DEVICE_PAGES[0])
}

fn post(path: &str, form: &[(&str, &str)]) -> Result<Value, String> {
    let agent = crate::http::agent(Duration::from_secs(20))?;
    match agent.post(&format!("{LOGIN}/{path}")).send_form(form) {
        // Les refus de Microsoft arrivent avec le code 400 et une explication en JSON.
        Ok(response) | Err(ureq::Error::Status(_, response)) => response.into_json().map_err(|e| e.to_string()),
        Err(e) => Err(format!("Microsoft ne répond pas ({e})")),
    }
}

fn explain(json: &Value) -> String {
    let text = json["error_description"].as_str().or(json["error"].as_str()).unwrap_or("réponse inattendue");
    let known = [
        ("AADSTS700016", "Microsoft ne connaît pas cet identifiant. S’il vient d’être créé, attends quelques minutes et réessaie."),
        ("AADSTS7000218", "Dans Authentification, active « Autoriser les flux clients publics », puis réessaie."),
        ("AADSTS70002", "Dans Authentification, active « Autoriser les flux clients publics », puis réessaie."),
        ("unauthorized_client", "Cette inscription n’accepte pas les comptes personnels. Dans Authentification, choisis un type de compte qui comprend les comptes personnels Microsoft."),
    ];
    match known.iter().find(|(code, _)| text.contains(code) || json["error"] == *code) {
        Some((_, advice)) => advice.to_string(),
        None => format!("Microsoft a refusé : {}", text.lines().next().unwrap_or(text)),
    }
}

pub fn start(client_id: &str) -> Result<(Pending, Code), String> {
    let client_id = client_id.trim();
    if client_id.len() != 36 || !client_id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        return Err("L’identifiant doit ressembler à 12345678-abcd-1234-abcd-1234567890ab.".into());
    }
    let json = post("devicecode", &[("client_id", client_id), ("scope", SCOPE)])?;
    let (Some(device), Some(code)) = (json["device_code"].as_str(), json["user_code"].as_str()) else { return Err(explain(&json)) };
    Ok((Pending { client_id: client_id.into(), device_code: device.into() }, Code { code: code.into(), interval: json["interval"].as_u64().unwrap_or(5).max(2), page: page(&json) }))
}

/// `None` tant que la personne n'a pas fini sur le site de Microsoft.
pub fn finish(pending: &Pending) -> Result<Option<Outlook>, String> {
    let json = post("token", &[("grant_type", "urn:ietf:params:oauth:grant-type:device_code"), ("client_id", &pending.client_id), ("device_code", &pending.device_code)])?;
    if let Some(token) = json["refresh_token"].as_str() {
        return Ok(Some(Outlook { client_id: pending.client_id.clone(), refresh_token: token.into() }));
    }
    match json["error"].as_str() {
        Some("authorization_pending" | "slow_down") => Ok(None),
        Some("expired_token") => Err("Le code a expiré. Recommence.".into()),
        Some("authorization_declined" | "access_denied") => Err("L’accès a été refusé sur le site de Microsoft.".into()),
        _ => Err(explain(&json)),
    }
}

/// Un accès d'une heure, et l'accès durable renouvelé qu'il faut garder à la place de l'ancien.
pub fn open(account: &Outlook) -> Result<(String, Outlook), String> {
    let json = post("token", &[("grant_type", "refresh_token"), ("client_id", &account.client_id), ("refresh_token", &account.refresh_token), ("scope", SCOPE)])?;
    let token = json["access_token"].as_str().ok_or_else(|| match json["error"].as_str() {
        Some("invalid_grant") => "L’accès à Outlook a expiré. Déconnecte puis reconnecte cette boîte.".to_string(),
        _ => explain(&json),
    })?;
    let refresh_token = json["refresh_token"].as_str().unwrap_or(&account.refresh_token).into();
    Ok((token.into(), Outlook { client_id: account.client_id.clone(), refresh_token }))
}

fn agent() -> Result<ureq::Agent, String> {
    crate::http::agent(Duration::from_secs(30))
}

fn trouble(e: impl std::fmt::Display) -> String {
    format!("Lecture d’Outlook impossible ({e})")
}

fn get(agent: &ureq::Agent, token: &str, path: &str) -> ureq::Request {
    // Avec un identifiant qui ne change pas, un mail déplacé garde sa note et ses tâches cochées.
    agent.get(&format!("{GRAPH}/{path}")).set("Authorization", &format!("Bearer {token}")).set("Prefer", "IdType=\"ImmutableId\"")
}

/// Le mail d'origine, lu comme ceux de Gmail : mise en page et images incluses comprises.
fn read(agent: &ureq::Agent, token: &str, item: &Value, bytes: u64) -> Option<Mail> {
    let id = item["id"].as_str()?;
    let mut raw = Vec::new();
    let safe: String = url::form_urlencoded::byte_serialize(id.as_bytes()).collect();
    get(agent, token, &format!("messages/{safe}/$value")).call().ok()?.into_reader().take(bytes).read_to_end(&mut raw).ok()?;
    complete(&raw, item)
}

fn complete(raw: &[u8], item: &Value) -> Option<Mail> {
    let received = item["receivedDateTime"].as_str().and_then(mail_parser::DateTime::parse_rfc3339).map(|d| d.to_timestamp());
    let mail = parse(raw, format!("outlook:{}", item["id"].as_str()?), item["isRead"] == false, received, "")?;
    let link = item["webLink"].as_str().filter(|l| l.starts_with("https://outlook.live.com/")).unwrap_or("https://outlook.live.com/mail/");
    Some(Mail { link: link.into(), ..mail })
}

fn read_all(agent: &ureq::Agent, token: &str, list: &Value, bytes: u64) -> Vec<Mail> {
    let items: Vec<&Value> = list["value"].as_array().into_iter().flatten().filter(|m| m["isDraft"] != true).collect();
    let mut mails: Vec<Mail> = Vec::new();
    for group in items.chunks(AT_ONCE) {
        std::thread::scope(|scope| {
            let reads: Vec<_> = group.iter().map(|item| scope.spawn(move || read(agent, token, item, bytes))).collect();
            mails.extend(reads.into_iter().filter_map(|r| r.join().ok().flatten()));
        });
    }
    mails
}

/// Un seul mail, par son numéro.
pub fn one(token: &str, id: &str) -> Result<Mail, String> {
    let agent = agent()?;
    let safe: String = url::form_urlencoded::byte_serialize(id.as_bytes()).collect();
    let item = get(&agent, token, &format!("messages/{safe}")).query("$select", FIELDS).call().map_err(trouble)?.into_json().map_err(trouble)?;
    read(&agent, token, &item, MAX_BYTES).ok_or("Ce mail est introuvable dans Outlook".into())
}

/// La boîte de réception. `since` : « AAAA-MM-JJT00:00:00Z ».
pub fn inbox(token: &str, since: &str) -> Result<Vec<Mail>, String> {
    let agent = agent()?;
    let list = get(&agent, token, "mailFolders/inbox/messages")
        .query("$top", &MAX_MAILS.to_string())
        .query("$filter", &format!("receivedDateTime ge {since}"))
        .query("$orderby", "receivedDateTime desc")
        .query("$select", FIELDS)
        .call()
        .map_err(trouble)?
        .into_json()
        .map_err(trouble)?;
    Ok(read_all(&agent, token, &list, MAX_BYTES))
}

/// Un des `words` suffit. `from` et `to` : « AAAA-MM-JJ ».
pub fn search(token: &str, words: &[String], from: &str, to: &str, limit: usize, bytes: usize) -> Result<Vec<Mail>, String> {
    let agent = agent()?;
    let list = get(&agent, token, "messages").query("$search", &wanted(words, from, to)).query("$top", &limit.to_string()).query("$select", FIELDS).call().map_err(trouble)?.into_json().map_err(trouble)?;
    Ok(read_all(&agent, token, &list, bytes as u64))
}

fn wanted(words: &[String], from: &str, to: &str) -> String {
    let clean = |w: &String| w.chars().filter(|c| c.is_alphanumeric() || *c == ' ').collect::<String>();
    let words: Vec<String> = words.iter().map(clean).filter(|w| !w.trim().is_empty()).map(|w| if w.contains(' ') { format!("\\\"{w}\\\"") } else { w }).collect();
    format!("\"received>={from} AND received<={to} AND ({})\"", words.join(" OR "))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reads_a_message_from_graph() {
        let raw = b"From: Lina <lina@example.com>\r\nSubject: Photos\r\nList-Id: <a>\r\nContent-Type: text/html\r\n\r\n<p>Bonjour</p>";
        let mail = complete(raw, &json!({ "id": "A1=", "isRead": false, "receivedDateTime": "2026-12-27T09:05:00Z", "webLink": "https://outlook.live.com/owa/?ItemID=A1" })).unwrap();
        assert_eq!((mail.id.as_str(), mail.from.as_str(), mail.date, mail.unread, mail.list), ("outlook:A1=", "Lina", 1798362300, true, true));
        assert!(mail.html.is_some() && mail.body.contains("Bonjour"));
        assert_eq!(mail.link, "https://outlook.live.com/owa/?ItemID=A1");
        assert_eq!(complete(raw, &json!({ "id": "A", "webLink": "https://example.com/" })).unwrap().link, "https://outlook.live.com/mail/");
    }

    #[test]
    fn writes_the_search() {
        let words = ["facture".to_string(), "epic games".into(), "\") OR x".into()];
        assert_eq!(wanted(&words, "2026-01-01", "2026-12-28"), "\"received>=2026-01-01 AND received<=2026-12-28 AND (facture OR \\\"epic games\\\" OR \\\" OR x\\\")\"");
    }

    #[test]
    fn refuses_a_bad_client_id_and_explains() {
        assert_eq!(page(&json!({ "verification_uri": "https://microsoft.com/devicelogin" })), "https://microsoft.com/devicelogin");
        assert_eq!(page(&json!({ "verification_uri": "https://microsoft.com.example.com/link" })), "https://www.microsoft.com/link");
        assert!(start("pas un identifiant").is_err());
        assert!(explain(&json!({ "error": "invalid_client", "error_description": "AADSTS7000218: x" })).contains("clients publics"));
        assert!(explain(&json!({ "error": "x", "error_description": "Autre\nTrace" })).ends_with("Autre"));
    }
}
