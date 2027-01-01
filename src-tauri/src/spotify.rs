//! Les playlists Spotify de la personne, et de quoi les lancer. Elle se connecte sur le site de Spotify (PKCE) :
//! l'app ne voit jamais son mot de passe, et ne peut ni modifier ses playlists, ni voir ce qu'elle écoute ailleurs.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::{Duration, Instant};

const ACCOUNTS: &str = "https://accounts.spotify.com";
const API: &str = "https://api.spotify.com/v1";
const SCOPES: &str = "playlist-read-private playlist-read-collaborative user-library-read user-read-currently-playing user-read-playback-state user-modify-playback-state";
/// Le temps de se connecter sur le site de Spotify.
const PATIENCE: Duration = Duration::from_secs(300);
/// Le temps que l'app Spotify s'ouvre et se signale.
const OPENING: Duration = Duration::from_secs(20);
const PAGE: usize = 50;
const MAX_PAGES: usize = 6;
/// Spotify n'accepte pas plus de résultats par recherche.
const FOUND: usize = 10;
const MAX_URIS: usize = 100;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Account {
    pub client_id: String,
    pub refresh_token: String,
}

/// Un accès d'une heure.
#[derive(Clone)]
pub struct Access {
    pub token: String,
    pub until: Instant,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Playlist {
    pub uri: String,
    pub name: String,
    pub image: Option<String>,
    pub owner: Option<String>,
    pub tracks: u64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Track {
    pub uri: String,
    pub name: String,
    pub artist: String,
    pub image: Option<String>,
    pub seconds: u64,
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Tracks {
    pub tracks: Vec<Track>,
    /// Il en reste après ceux-ci.
    pub more: bool,
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Found {
    pub tracks: Vec<Track>,
    pub playlists: Vec<Playlist>,
}

/// Ce qu'il faut lancer : une playlist, à partir d'un titre si besoin, ou une suite de titres.
#[derive(Deserialize)]
pub struct Order {
    pub playlist: Option<String>,
    pub tracks: Vec<String>,
    /// Absent : le réglage de Spotify ne change pas.
    pub shuffle: Option<bool>,
}

/// La connexion en cours : l'adresse à ouvrir, et la porte où Spotify renverra la personne.
pub struct Joining {
    pub url: String,
    client_id: String,
    verifier: String,
    state: String,
    redirect: String,
    door: TcpListener,
}

fn random() -> Result<String, String> {
    let mut bytes = [0u8; 48];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

pub fn start(client_id: &str) -> Result<Joining, String> {
    let client_id = client_id.trim();
    if client_id.len() != 32 || !client_id.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Le Client ID fait 32 caractères, des chiffres et des lettres de a à f. Copie-le en entier.".into());
    }
    // Spotify accepte n'importe quel port sur cette adresse, tant que la fin est la même que dans son tableau de bord.
    let door = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let redirect = format!("http://127.0.0.1:{}/callback", door.local_addr().map_err(|e| e.to_string())?.port());
    let (verifier, state) = (random()?, random()?);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let query = [
        ("client_id", client_id),
        ("response_type", "code"),
        ("redirect_uri", &redirect),
        ("state", &state),
        ("scope", SCOPES),
        ("code_challenge_method", "S256"),
        ("code_challenge", &challenge),
    ];
    let url = url::Url::parse_with_params(&format!("{ACCOUNTS}/authorize"), query).map_err(|e| e.to_string())?;
    Ok(Joining { url: url.into(), client_id: client_id.into(), verifier, state, redirect, door })
}

/// Le code donné par Spotify, ou un refus. `None` : cette visite ne nous concerne pas.
fn read_visit(line: &str, state: &str) -> Option<Result<String, String>> {
    let path = line.strip_prefix("GET ")?.split(' ').next()?;
    let url = url::Url::parse(&format!("http://127.0.0.1{path}")).ok()?;
    let value = |key: &str| url.query_pairs().find(|(k, _)| k == key).map(|(_, v)| v.into_owned());
    // Sans le bon secret, la visite vient d'une autre page du navigateur.
    if url.path() != "/callback" || value("state").as_deref() != Some(state) {
        return None;
    }
    Some(value("code").ok_or_else(|| "L’accès a été refusé sur le site de Spotify.".into()))
}

fn answer(mut visitor: TcpStream, state: &str) -> Option<Result<String, String>> {
    visitor.set_nonblocking(false).ok()?;
    visitor.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    let mut line = String::new();
    BufReader::new((&visitor).take(8192)).read_line(&mut line).ok()?;
    let result = read_visit(&line, state);
    let (status, text) = match &result {
        Some(Ok(_)) => ("200 OK", "C’est fait. Tu peux fermer cette page et revenir dans Everdock."),
        Some(Err(_)) => ("200 OK", "Accès refusé. Tu peux fermer cette page et recommencer dans Everdock."),
        None => ("404 Not Found", ""),
    };
    let page = format!("<!doctype html><meta charset=utf-8><title>Everdock</title><body style=\"font:20px system-ui;background:#07090b;color:#f4f7f8;display:grid;place-items:center;height:90vh\"><p>{text}");
    let _ = write!(visitor, "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}", page.len());
    result
}

/// Attend le retour de la personne. `stop` : elle a fermé la fenêtre de connexion.
pub fn finish(joining: Joining, stop: impl Fn() -> bool) -> Result<(Account, Access), String> {
    joining.door.set_nonblocking(true).map_err(|e| e.to_string())?;
    let limit = Instant::now() + PATIENCE;
    let code = loop {
        if stop() {
            return Err("Connexion annulée.".into());
        }
        if Instant::now() > limit {
            return Err("Spotify n’a pas répondu à temps. Recommence.".into());
        }
        match joining.door.accept() {
            Ok((visitor, _)) => {
                if let Some(result) = answer(visitor, &joining.state) {
                    break result?;
                }
            }
            Err(_) => std::thread::sleep(Duration::from_millis(250)),
        }
    };
    let json = token(&[("grant_type", "authorization_code"), ("client_id", &joining.client_id), ("code", &code), ("redirect_uri", &joining.redirect), ("code_verifier", &joining.verifier)])?;
    let refresh_token = json["refresh_token"].as_str().ok_or("Réponse inattendue de Spotify")?.into();
    Ok((Account { client_id: joining.client_id, refresh_token }, access(&json)?))
}

fn agent() -> Result<ureq::Agent, String> {
    crate::http::agent(Duration::from_secs(15))
}

fn token(form: &[(&str, &str)]) -> Result<Value, String> {
    match agent()?.post(&format!("{ACCOUNTS}/api/token")).send_form(form) {
        Ok(response) => response.into_json().map_err(|e| e.to_string()),
        Err(ureq::Error::Status(_, response)) => {
            let json: Value = response.into_json().unwrap_or_default();
            Err(match json["error"].as_str() {
                Some("invalid_grant") => "L’accès à Spotify a expiré. Déconnecte puis reconnecte ton compte.".into(),
                Some("invalid_client") => "Spotify ne connaît pas ce Client ID.".into(),
                other => format!("Spotify a refusé la connexion ({})", other.unwrap_or("sans explication")),
            })
        }
        Err(e) => Err(format!("Spotify ne répond pas ({e})")),
    }
}

fn access(json: &Value) -> Result<Access, String> {
    let token = json["access_token"].as_str().ok_or("Réponse inattendue de Spotify")?.to_string();
    Ok(Access { token, until: Instant::now() + Duration::from_secs(json["expires_in"].as_u64().unwrap_or(3600).saturating_sub(60)) })
}

/// Un nouvel accès, et le compte à garder : Spotify remplace parfois l'accès durable.
pub fn renew(account: &Account) -> Result<(Access, Account), String> {
    let json = token(&[("grant_type", "refresh_token"), ("client_id", &account.client_id), ("refresh_token", &account.refresh_token)])?;
    let refresh_token = json["refresh_token"].as_str().unwrap_or(&account.refresh_token).into();
    Ok((access(&json)?, Account { client_id: account.client_id.clone(), refresh_token }))
}

fn explain(error: ureq::Error) -> String {
    match error {
        ureq::Error::Status(code, response) => {
            let json: Value = response.into_json().unwrap_or_default();
            let (reason, message) = (json["error"]["reason"].as_str().unwrap_or_default(), json["error"]["message"].as_str().unwrap_or_default());
            match (code, reason) {
                (_, "PREMIUM_REQUIRED") => "Spotify demande un compte Premium pour lancer la musique d’ici.".into(),
                (429, _) => "Spotify demande d’attendre un peu avant de réessayer.".into(),
                (401, _) => "L’accès à Spotify a expiré. Déconnecte puis reconnecte ton compte.".into(),
                _ => format!("Spotify a refusé : {}", if message.is_empty() { format!("erreur {code}") } else { message.into() }),
            }
        }
        e => format!("Spotify ne répond pas ({e})"),
    }
}

/// Sans contenu à envoyer, Spotify veut quand même une longueur : zéro.
fn call(agent: &ureq::Agent, method: &str, token: &str, path: &str) -> Result<ureq::Response, ureq::Error> {
    let request = agent.request(method, &format!("{API}/{path}")).set("Authorization", &format!("Bearer {token}"));
    if method == "GET" { request.call() } else { request.send_bytes(&[]) }
}

fn get(agent: &ureq::Agent, token: &str, path: &str) -> Result<Value, String> {
    let response = call(agent, "GET", token, path).map_err(explain)?;
    // 204 : rien ne joue.
    if response.status() == 204 { Ok(Value::Null) } else { response.into_json().map_err(|e| e.to_string()) }
}

fn read_playlist(item: &Value) -> Option<Playlist> {
    let uri = item["uri"].as_str().filter(|u| is_playlist(u))?;
    // Les images vont de la plus grande à la plus petite : 300 pixels suffisent.
    let images: Vec<&str> = item["images"].as_array().into_iter().flatten().filter_map(|i| i["url"].as_str()).filter(|u| u.starts_with("https://")).collect();
    Some(Playlist {
        uri: uri.into(),
        name: item["name"].as_str().filter(|n| !n.trim().is_empty())?.into(),
        image: images.get(1).or(images.first()).map(|u| u.to_string()),
        owner: item["owner"]["display_name"].as_str().map(str::to_string),
        // « tracks » est l'ancien nom.
        tracks: item["items"]["total"].as_u64().or(item["tracks"]["total"].as_u64()).unwrap_or(0),
    })
}

pub fn is_playlist(uri: &str) -> bool {
    uri.strip_prefix("spotify:playlist:").is_some_and(|id| !id.is_empty() && id.len() < 64 && id.chars().all(|c| c.is_ascii_alphanumeric()))
}

pub fn playlists(token: &str) -> Result<Vec<Playlist>, String> {
    let agent = agent()?;
    let mut list = Vec::new();
    for page in 0..MAX_PAGES {
        let json = get(&agent, token, &format!("me/playlists?limit={PAGE}&offset={}", page * PAGE))?;
        list.extend(json["items"].as_array().into_iter().flatten().filter_map(read_playlist));
        if json["next"].is_null() {
            break;
        }
    }
    Ok(list)
}

fn is_track(uri: &str) -> bool {
    uri.split_once("spotify:track:").or(uri.split_once("spotify:episode:")).is_some_and(|(before, id)| before.is_empty() && !id.is_empty() && id.len() < 64 && id.chars().all(|c| c.is_ascii_alphanumeric()))
}

fn read_track(item: &Value) -> Option<Track> {
    let images = item["album"]["images"].as_array().or(item["images"].as_array());
    let artists: Vec<&str> = item["artists"].as_array().into_iter().flatten().filter_map(|a| a["name"].as_str()).collect();
    Some(Track {
        uri: item["uri"].as_str().filter(|u| is_track(u))?.into(),
        name: item["name"].as_str().filter(|n| !n.is_empty())?.into(),
        artist: if artists.is_empty() { item["show"]["name"].as_str().unwrap_or_default().into() } else { artists.join(", ") },
        // La plus petite image suffit pour une ligne.
        image: images.and_then(|i| i.last()?["url"].as_str()).filter(|u| u.starts_with("https://")).map(str::to_string),
        seconds: item["duration_ms"].as_u64().unwrap_or(0) / 1000,
    })
}

/// Une page de titres. Un titre local ou retiré par Spotify est passé.
fn read_page(json: &Value) -> Tracks {
    // « track » est l'ancien nom de « item ».
    let entry = |e: &Value| read_track(&e["item"]).or_else(|| read_track(&e["track"]));
    Tracks { tracks: json["items"].as_array().into_iter().flatten().filter_map(entry).collect(), more: !json["next"].is_null() }
}

/// Les titres d'une playlist, ou les titres likés sans `playlist`.
pub fn tracks(token: &str, playlist: Option<&str>, page: usize) -> Result<Tracks, String> {
    let range = format!("limit={PAGE}&offset={}", page * PAGE);
    let path = match playlist {
        None => format!("me/tracks?{range}"),
        Some(uri) if is_playlist(uri) => format!("playlists/{}/items?{range}", &uri["spotify:playlist:".len()..]),
        Some(_) => return Err("Playlist inconnue".into()),
    };
    match call(&agent()?, "GET", token, &path) {
        Ok(response) => Ok(read_page(&response.into_json().map_err(|e| e.to_string())?)),
        Err(ureq::Error::Status(403 | 404, _)) if playlist.is_some() => Err("Spotify ne montre les titres que des playlists que tu as créées. Tu peux quand même lancer celle-ci.".into()),
        Err(e) => Err(explain(e)),
    }
}

pub fn search(token: &str, words: &str) -> Result<Found, String> {
    let words: String = words.trim().chars().take(120).collect();
    if words.is_empty() {
        return Ok(Found::default());
    }
    let query: String = url::form_urlencoded::byte_serialize(words.as_bytes()).collect();
    let json = get(&agent()?, token, &format!("search?type=track,playlist&limit={FOUND}&q={query}"))?;
    let list = |key: &str| json[key]["items"].as_array().cloned().unwrap_or_default();
    Ok(Found { tracks: list("tracks").iter().filter_map(read_track).collect(), playlists: list("playlists").iter().filter_map(read_playlist).collect() })
}

/// Le titre en cours, puis les suivants.
pub fn queue(token: &str) -> Result<Vec<Track>, String> {
    let json = get(&agent()?, token, "me/player/queue")?;
    Ok(std::iter::once(&json["currently_playing"]).chain(json["queue"].as_array().into_iter().flatten()).filter_map(read_track).collect())
}

pub fn enqueue(token: &str, uri: &str) -> Result<(), String> {
    if !is_track(uri) {
        return Err("Titre inconnu".into());
    }
    match call(&agent()?, "POST", token, &format!("me/player/queue?uri={uri}")) {
        Ok(_) => Ok(()),
        Err(ureq::Error::Status(404, _)) => Err("Lance d’abord de la musique : la file d’attente suit ce qui joue.".into()),
        Err(e) => Err(explain(e)),
    }
}

/// L'appareil qui joue déjà, sinon ce PC, sinon un autre ordinateur.
fn device(json: &Value, pc: &str) -> Option<String> {
    let usable: Vec<&Value> = json["devices"].as_array()?.iter().filter(|d| d["id"].is_string() && d["is_restricted"] != true).collect();
    let computer = |d: &&&Value| d["type"].as_str().is_some_and(|t| t.eq_ignore_ascii_case("computer"));
    let best = usable
        .iter()
        .find(|d| d["is_active"] == true)
        .or_else(|| usable.iter().find(|d| d["name"].as_str().is_some_and(|n| n.eq_ignore_ascii_case(pc))))
        .or_else(|| usable.iter().find(computer));
    best.and_then(|d| d["id"].as_str()).map(str::to_string)
}

fn body(order: &Order) -> Option<Value> {
    let tracks: Vec<&String> = order.tracks.iter().filter(|t| is_track(t)).take(MAX_URIS).collect();
    match &order.playlist {
        Some(uri) if !is_playlist(uri) => None,
        Some(uri) => Some(match tracks.first() {
            Some(first) => json!({ "context_uri": uri, "offset": { "uri": first } }),
            None => json!({ "context_uri": uri }),
        }),
        None if tracks.is_empty() => None,
        None => Some(json!({ "uris": tracks })),
    }
}

/// `open` ouvre l'app Spotify du PC si aucun appareil n'est prêt.
pub fn play(token: &str, order: &Order, pc: &str, open: impl FnOnce() -> Result<(), String>) -> Result<(), String> {
    let body = body(order).ok_or("Rien à lancer")?;
    let agent = agent()?;
    let mut ready = device(&get(&agent, token, "me/player/devices")?, pc);
    if ready.is_none() {
        open().map_err(|_| "Ouvre l’app Spotify sur ton PC, puis réessaie.")?;
        let limit = Instant::now() + OPENING;
        while ready.is_none() && Instant::now() < limit {
            std::thread::sleep(Duration::from_millis(1500));
            ready = device(&get(&agent, token, "me/player/devices")?, pc);
        }
    }
    let id = ready.ok_or("L’app Spotify ne s’est pas signalée. Ouvre-la sur ton PC, puis réessaie.")?;
    agent.put(&format!("{API}/me/player/play")).query("device_id", &id).set("Authorization", &format!("Bearer {token}")).send_json(body).map_err(explain)?;
    if let Some(on) = order.shuffle {
        // Un refus ici ne coupe pas la musique, déjà partie.
        let safe: String = url::form_urlencoded::byte_serialize(id.as_bytes()).collect();
        let _ = call(&agent, "PUT", token, &format!("me/player/shuffle?state={on}&device_id={safe}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "0123456789abcdef0123456789abcdef";

    #[test]
    fn asks_spotify_with_a_secret() {
        assert!(start("trop court").is_err());
        let joining = start(ID).unwrap();
        let url = url::Url::parse(&joining.url).unwrap();
        let value = |key: &str| url.query_pairs().find(|(k, _)| k == key).unwrap().1.into_owned();
        assert_eq!((url.host_str(), value("code_challenge_method").as_str(), value("redirect_uri")), (Some("accounts.spotify.com"), "S256", joining.redirect.clone()));
        assert_eq!(value("code_challenge"), URL_SAFE_NO_PAD.encode(Sha256::digest(joining.verifier.as_bytes())));
        assert!(joining.verifier.len() >= 43 && joining.state != joining.verifier && !joining.url.contains(&joining.verifier));
    }

    #[test]
    fn trusts_only_the_right_visit() {
        assert_eq!(read_visit("GET /callback?code=abc&state=s HTTP/1.1", "s"), Some(Ok("abc".into())));
        assert!(matches!(read_visit("GET /callback?error=access_denied&state=s HTTP/1.1", "s"), Some(Err(_))));
        for line in ["GET /callback?code=abc&state=autre HTTP/1.1", "GET /callback?code=abc HTTP/1.1", "GET /favicon.ico HTTP/1.1", "POST /callback?code=abc&state=s HTTP/1.1", ""] {
            assert_eq!(read_visit(line, "s"), None, "{line}");
        }
    }

    #[test]
    fn answers_the_browser() {
        let door = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = door.local_addr().unwrap();
        let browser = std::thread::spawn(move || {
            let mut stream = TcpStream::connect(address).unwrap();
            stream.write_all(b"GET /callback?code=abc&state=s HTTP/1.1\r\nHost: x\r\n\r\n").unwrap();
            let mut text = String::new();
            // Windows peut couper après la réponse : ce qui est arrivé suffit.
            let _ = stream.read_to_string(&mut text);
            text
        });
        assert_eq!(answer(door.accept().unwrap().0, "s"), Some(Ok("abc".into())));
        assert!(browser.join().unwrap().contains("revenir dans Everdock"));
    }

    #[test]
    fn reads_playlists_and_picks_a_device() {
        let item = json!({ "uri": "spotify:playlist:37i9", "name": "Route", "images": [{ "url": "https://i/640" }, { "url": "https://i/300" }], "owner": { "display_name": "Lina" }, "items": { "total": 42 } });
        assert_eq!(read_playlist(&item), Some(Playlist { uri: "spotify:playlist:37i9".into(), name: "Route".into(), image: Some("https://i/300".into()), owner: Some("Lina".into()), tracks: 42 }));
        assert_eq!(read_playlist(&json!({ "uri": "spotify:track:1", "name": "Titre" })), None);
        assert_eq!(read_playlist(&Value::Null), None);
        assert!(is_track("spotify:track:4uLU6") && !is_track("spotify:track:") && !is_track("x spotify:track:4uLU6") && !is_track("spotify:track:a&b"));
        let device = |list: Value| device(&json!({ "devices": list }), "BUREAU");
        let one = |id: &str, name: &str, kind: &str, active: bool| json!({ "id": id, "name": name, "type": kind, "is_active": active });
        assert_eq!(device(json!([one("a", "Téléphone", "Smartphone", false), one("b", "Portable", "Computer", false), one("c", "Bureau", "Computer", false)])).as_deref(), Some("c"));
        assert_eq!(device(json!([one("c", "Bureau", "Computer", false), one("a", "Téléphone", "Smartphone", true)])).as_deref(), Some("a"));
        assert_eq!(device(json!([one("a", "Téléphone", "Smartphone", false)])), None);
    }

    #[test]
    fn reads_tracks_and_writes_orders() {
        let song = json!({ "uri": "spotify:track:a1", "name": "Vague", "artists": [{ "name": "Lina" }, { "name": "Karim" }], "album": { "images": [{ "url": "https://i/640" }, { "url": "https://i/64" }] }, "duration_ms": 201500 });
        let page = read_page(&json!({ "items": [{ "item": song }, { "track": song }, { "item": null }, { "item": { "uri": "spotify:local:x", "name": "Local" } }], "next": "https://…" }));
        assert_eq!((page.tracks.len(), page.more), (2, true));
        assert_eq!(page.tracks[0], Track { uri: "spotify:track:a1".into(), name: "Vague".into(), artist: "Lina, Karim".into(), image: Some("https://i/64".into()), seconds: 201 });
        let order = |playlist: Option<&str>, tracks: &[&str]| body(&Order { playlist: playlist.map(Into::into), tracks: tracks.iter().map(|t| t.to_string()).collect(), shuffle: None });
        assert_eq!(order(Some("spotify:playlist:p"), &["spotify:track:a"]), Some(json!({ "context_uri": "spotify:playlist:p", "offset": { "uri": "spotify:track:a" } })));
        assert_eq!(order(None, &["spotify:track:a", "file:///c:/x"]), Some(json!({ "uris": ["spotify:track:a"] })));
        assert_eq!((order(None, &[]), order(Some("spotify:user:x"), &[])), (None, None));
    }
}
