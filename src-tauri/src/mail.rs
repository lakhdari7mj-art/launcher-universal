//! Lecture seule de Gmail par IMAP : rien n'est modifié, ni marqué comme lu.

use base64::{prelude::BASE64_STANDARD, Engine};
use mail_parser::{Message, MessageParser, MimeHeaders, PartType};
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

pub const MAX_MAILS: usize = 40;
const MAX_ADS: usize = 25;
const MAX_BODY: usize = 12_000;
/// Assez pour le texte et les images incluses, sans télécharger les grosses pièces jointes.
const MAX_BYTES: usize = 500_000;
/// Pour une question, le texte suffit.
pub const SEARCH_BYTES: usize = 120_000;
/// Les pubs sont mises à part : leur texte et leur mise en page suffisent.
const AD_BYTES: usize = 200_000;
const RECENT: &str = "X-GM-RAW \"in:inbox -category:promotions -category:social newer_than:14d\"";
const ADS: &str = "X-GM-RAW \"in:inbox {category:promotions category:social} newer_than:14d\"";

#[derive(Clone, Debug, Default, Serialize)]
pub struct Mail {
    pub id: String,
    pub from: String,
    pub address: String,
    pub subject: String,
    /// Secondes depuis 1970.
    pub date: i64,
    pub unread: bool,
    /// Texte seul, pour l'IA et les mails sans mise en page.
    pub body: String,
    /// Mise en page d'origine, non fiable : l'interface la nettoie et l'isole.
    pub html: Option<String>,
    pub link: String,
    /// Envoyé à une liste : l'expéditeur propose de se désabonner.
    pub list: bool,
    /// Rangé par Gmail dans Promotions ou Réseaux sociaux.
    pub ad: bool,
}

#[derive(Serialize, Deserialize)]
pub struct Gmail {
    pub address: String,
    pub password: String,
}

/// Retire les lignes vides en trop et coupe les très longs mails.
fn tidy(body: &str) -> String {
    let mut text = String::new();
    let mut blank = 0;
    for line in body.lines().map(|l| l.trim_matches(|c: char| c.is_whitespace() || "\u{200b}\u{200c}\u{feff}\u{34f}\u{ad}".contains(c))) {
        blank = if line.is_empty() { blank + 1 } else { 0 };
        if blank < 2 {
            text.push_str(line);
            text.push('\n');
        }
    }
    let text = text.trim();
    match text.char_indices().nth(MAX_BODY) {
        Some((end, _)) => format!("{}…", &text[..end]),
        None => text.to_string(),
    }
}

fn percent_encode(text: &str) -> String {
    text.bytes()
        .map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") })
        .collect()
}

/// La mise en page du mail, avec ses images incluses écrites directement dedans.
fn html(message: &Message) -> Option<String> {
    if !message.html_body.iter().any(|&i| matches!(message.parts[i].body, PartType::Html(_))) {
        return None;
    }
    let mut html: String = (0..message.html_body.len()).filter_map(|i| message.body_html(i)).collect();
    let mut images: Vec<_> = message
        .parts
        .iter()
        .filter_map(|part| {
            let kind = part.content_type().filter(|t| t.ctype().eq_ignore_ascii_case("image"))?.subtype()?.to_lowercase();
            let known = ["png", "jpeg", "jpg", "gif", "webp"].contains(&kind.as_str());
            known.then_some((part.content_id()?, kind, part.contents()))
        })
        .collect();
    // Les noms longs d'abord : « image10 » contient « image1 ».
    images.sort_by_key(|(id, ..)| std::cmp::Reverse(id.len()));
    for (id, kind, bytes) in images {
        let source = format!("cid:{id}");
        if html.contains(&source) {
            html = html.replace(&source, &format!("data:image/{kind};base64,{}", BASE64_STANDARD.encode(bytes)));
        }
    }
    Some(html)
}

/// Adresse d'un lien de mail, seulement si elle mène à un site web.
pub fn web_link(link: &str) -> Option<String> {
    let url = url::Url::parse(link).ok()?;
    let safe = matches!(url.scheme(), "http" | "https") && !url.as_str().contains(|c: char| c.is_whitespace() || c == '"');
    safe.then(|| url.into())
}

pub fn parse(raw: &[u8], id: String, unread: bool, received: Option<i64>, address: &str) -> Option<Mail> {
    let message = MessageParser::default().parse(raw)?;
    let sender = message.from().and_then(|a| a.first());
    let from = sender.and_then(|s| s.name().or(s.address())).unwrap_or("Expéditeur inconnu").to_string();
    let sender_address = sender.and_then(|s| s.address()).unwrap_or_default().to_string();
    let account = percent_encode(address);
    let link = match message.message_id() {
        Some(mid) => format!("https://mail.google.com/mail/?authuser={account}#search/rfc822msgid%3A{}", percent_encode(mid)),
        None => format!("https://mail.google.com/mail/?authuser={account}"),
    };
    Some(Mail {
        id,
        from,
        address: sender_address,
        subject: message.subject().map(str::trim).filter(|s| !s.is_empty()).unwrap_or("Sans objet").to_string(),
        date: received.or(message.date().map(|d| d.to_timestamp())).unwrap_or(0),
        unread,
        body: tidy(&message.body_text(0).unwrap_or_default()),
        html: html(&message),
        link,
        list: ["List-Unsubscribe", "List-Id"].iter().any(|h| message.header(*h).is_some()),
        ad: false,
    })
}

/// Les mails trouvés, du plus récent au plus ancien, et combien il y en avait en tout.
fn read_folder<T: Read + Write>(session: &mut imap::Session<T>, folder: &str, search: &str, limit: usize, bytes: usize, address: &str) -> imap::error::Result<(Vec<Mail>, usize)> {
    // EXAMINE ouvre la boîte en lecture seule, PEEK évite de marquer les mails comme lus.
    let validity = session.examine(folder)?.uid_validity.unwrap_or(0);
    read_mails(session, validity, search, limit, bytes, address)
}

fn read_mails<T: Read + Write>(session: &mut imap::Session<T>, validity: u32, search: &str, limit: usize, bytes: usize, address: &str) -> imap::error::Result<(Vec<Mail>, usize)> {
    let mut uids: Vec<u32> = session.uid_search(search)?.into_iter().collect();
    let total = uids.len();
    uids.sort_unstable_by(|a, b| b.cmp(a));
    uids.truncate(limit);
    if uids.is_empty() {
        return Ok((Vec::new(), 0));
    }
    let set = uids.iter().map(u32::to_string).collect::<Vec<_>>().join(",");
    let fetched = session.uid_fetch(set, format!("(UID FLAGS INTERNALDATE BODY.PEEK[]<0.{bytes}>)"))?;
    let mut mails: Vec<Mail> = fetched
        .iter()
        .filter_map(|m| {
            let unread = !m.flags().contains(&imap::types::Flag::Seen);
            parse(m.body()?, format!("gmail:{validity}:{}", m.uid?), unread, m.internal_date().map(|d| d.timestamp()), address)
        })
        .collect();
    mails.sort_by_key(|m| std::cmp::Reverse(m.date));
    Ok((mails, total))
}

fn read_inbox<T: Read + Write>(session: &mut imap::Session<T>, address: &str) -> imap::error::Result<Vec<Mail>> {
    let validity = session.examine("INBOX")?.uid_validity.unwrap_or(0);
    let mut mails = read_mails(session, validity, RECENT, MAX_MAILS, MAX_BYTES, address)?.0;
    let ads = read_mails(session, validity, ADS, MAX_ADS, AD_BYTES, address)?.0;
    mails.extend(ads.into_iter().map(|mail| Mail { ad: true, ..mail }));
    mails.sort_by_key(|m| std::cmp::Reverse(m.date));
    Ok(mails)
}

/// Le dossier qui contient aussi les mails archivés. Son nom dépend de la langue du compte.
fn all_mail<T: Read + Write>(session: &mut imap::Session<T>) -> imap::error::Result<String> {
    let folders = session.list(Some(""), Some("*"))?;
    let all = folders.iter().find(|f| f.attributes().iter().any(|a| matches!(a, imap::types::NameAttribute::Custom(c) if c.eq_ignore_ascii_case("\\All"))));
    Ok(all.map_or("INBOX".into(), |f| f.name().to_string()))
}

pub fn search(account: &Gmail, query: &str, limit: usize) -> Result<(Vec<Mail>, usize), String> {
    search_in(account, query, limit, SEARCH_BYTES)
}

/// `query` : une recherche Gmail sans guillemet ni accent.
pub fn search_in(account: &Gmail, query: &str, limit: usize, bytes: usize) -> Result<(Vec<Mail>, usize), String> {
    with_session(account, |session| {
        let folder = all_mail(session)?;
        read_folder(session, &folder, &format!("X-GM-RAW \"{query}\""), limit, bytes, &account.address)
    })
}

/// L'identifiant écrit dans le lien d'un mail. Il part dans une commande : rien qui puisse en ouvrir une autre.
fn message_id(link: &str) -> Option<String> {
    let written = format!("id={}", link.split_once("#search/rfc822msgid%3A")?.1.replace('+', "%2B").replace('&', "%26"));
    let id = url::form_urlencoded::parse(written.as_bytes()).next()?.1.into_owned();
    (!id.is_empty() && id.len() < 500 && id.chars().all(|c| c.is_ascii_graphic() && !"\"\\(){}".contains(c))).then_some(id)
}

/// Un seul mail avec sa mise en page, retrouvé par son lien.
pub fn one(account: &Gmail, link: &str) -> Result<Mail, String> {
    let id = message_id(link).ok_or("Ce mail ne peut pas être retrouvé dans Gmail")?;
    let (mails, _) = search_in(account, &format!("rfc822msgid:{id}"), 1, MAX_BYTES)?;
    mails.into_iter().next().ok_or("Ce mail n’est plus dans Gmail".into())
}

pub fn gmail(account: &Gmail) -> Result<Vec<Mail>, String> {
    with_session(account, |session| read_inbox(session, &account.address))
}

type Session = imap::Session<native_tls::TlsStream<TcpStream>>;

fn with_session<R>(account: &Gmail, read: impl FnOnce(&mut Session) -> imap::error::Result<R>) -> Result<R, String> {
    let network = |e: std::io::Error| format!("Gmail ne répond pas ({e})");
    let server = ("imap.gmail.com", 993).to_socket_addrs().map_err(network)?.next().ok_or("Gmail ne répond pas")?;
    let tcp = TcpStream::connect_timeout(&server, Duration::from_secs(8)).map_err(network)?;
    tcp.set_read_timeout(Some(Duration::from_secs(20))).map_err(network)?;
    tcp.set_write_timeout(Some(Duration::from_secs(20))).map_err(network)?;
    let tls = native_tls::TlsConnector::new().map_err(|e| e.to_string())?.connect("imap.gmail.com", tcp).map_err(|e| format!("Connexion sécurisée à Gmail impossible ({e})"))?;
    let mut client = imap::Client::new(tls);
    client.read_greeting().map_err(|e| format!("Gmail ne répond pas ({e})"))?;
    let mut session = client.login(&account.address, &account.password).map_err(|(e, _)| match e {
        imap::Error::No(_) => "Gmail a refusé l’accès. Vérifie l’adresse et le mot de passe d’application.".to_string(),
        other => format!("Gmail ne répond pas ({other})"),
    })?;
    let result = read(&mut session).map_err(|e| format!("Lecture de Gmail impossible ({e})"));
    let _ = session.logout();
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    /// Faux serveur : ses réponses sont écrites d'avance, les commandes reçues sont gardées.
    struct Fake {
        replies: Cursor<Vec<u8>>,
        sent: std::sync::Arc<std::sync::Mutex<Vec<u8>>>,
    }
    impl Read for Fake {
        fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
            self.replies.read(buf)
        }
    }
    impl Write for Fake {
        fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
            self.sent.lock().unwrap().extend_from_slice(buf);
            Ok(buf.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    #[test]
    fn reads_recent_mails_without_changing_them() {
        let raw = "From: =?utf-8?Q?Andr=C3=A9?= <andre@example.com>\r\nSubject: =?utf-8?Q?D=C3=AEner_samedi?=\r\nList-Unsubscribe: <https://example.com/u>\r\nMessage-ID: <a+b@example.com>\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Salut,</p><p>On mange à 20 h ?</p>";
        let ad = "From: pub@example.com\r\nSubject: Soldes\r\n\r\nTout doit partir";
        let replies = format!(
            "a1 OK LOGIN\r\n* 3 EXISTS\r\n* OK [UIDVALIDITY 7] ok\r\na2 OK [READ-ONLY] EXAMINE\r\n* SEARCH 41 42\r\na3 OK SEARCH\r\n* 3 FETCH (UID 42 FLAGS () INTERNALDATE \"27-Dec-2026 10:12:00 +0100\" BODY[]<0> {{{}}}\r\n{raw})\r\na4 OK FETCH\r\n* SEARCH 43\r\na5 OK SEARCH\r\n* 2 FETCH (UID 43 FLAGS () INTERNALDATE \"26-Dec-2026 10:12:00 +0100\" BODY[]<0> {{{}}}\r\n{ad})\r\na6 OK FETCH\r\n",
            raw.len(),
            ad.len()
        );
        let sent = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
        let client = imap::Client::new(Fake { replies: Cursor::new(replies.into_bytes()), sent: sent.clone() });
        let mut session = client.login("moi@example.com", "x").map_err(|(e, _)| e).unwrap();
        let mails = read_inbox(&mut session, "moi@example.com").unwrap();
        assert_eq!(mails.iter().map(|m| (m.subject.as_str(), m.list, m.ad)).collect::<Vec<_>>(), [("Dîner samedi", true, false), ("Soldes", false, true)]);
        let mail = &mails[0];
        assert_eq!((mail.id.as_str(), mail.from.as_str(), mail.subject.as_str(), mail.unread), ("gmail:7:42", "André", "Dîner samedi", true));
        assert_eq!(mail.date, 1798362720);
        assert!(mail.body.contains("On mange à 20 h ?") && !mail.body.contains('<'));
        assert!(mail.link.ends_with("rfc822msgid%3Aa%2Bb%40example.com"));
        let sent = String::from_utf8(sent.lock().unwrap().clone()).unwrap();
        assert!(sent.contains("EXAMINE") && sent.contains("BODY.PEEK") && !sent.contains("SELECT") && !sent.contains("STORE"));
    }

    #[test]
    fn finds_the_folder_with_archived_mails() {
        let replies = "a1 OK LOGIN\r\n* LIST (\\HasNoChildren) \"/\" \"INBOX\"\r\n* LIST (\\All \\HasNoChildren) \"/\" \"[Gmail]/Tous les messages\"\r\na2 OK LIST\r\n";
        let client = imap::Client::new(Fake { replies: Cursor::new(replies.into()), sent: Default::default() });
        let mut session = client.login("moi@example.com", "x").map_err(|(e, _)| e).unwrap();
        assert_eq!(all_mail(&mut session).unwrap(), "[Gmail]/Tous les messages");
    }

    #[test]
    fn keeps_layout_and_included_images() {
        let raw = b"From: Boutique <info@example.com>\r\nContent-Type: multipart/related; boundary=b\r\n\r\n--b\r\nContent-Type: text/html\r\n\r\n<table><tr><td><img src=\"cid:a10\"><img src=\"cid:a1\"></td></tr></table>\r\n--b\r\nContent-Type: image/png\r\nContent-ID: <a1>\r\nContent-Transfer-Encoding: base64\r\n\r\nAAEC\r\n--b\r\nContent-Type: image/gif\r\nContent-ID: <a10>\r\nContent-Transfer-Encoding: base64\r\n\r\nAwQF\r\n--b--\r\n";
        let mail = parse(raw, "1".into(), false, None, "moi@example.com").unwrap();
        assert_eq!(mail.address, "info@example.com");
        let html = mail.html.unwrap();
        assert!(html.contains("<table>") && html.contains("data:image/gif;base64,AwQF\"><img src=\"data:image/png;base64,AAEC\""), "{html}");
        let text = parse(b"From: a@example.com\r\n\r\nBonjour", "2".into(), false, None, "moi@example.com").unwrap();
        assert_eq!((text.html, text.body.as_str()), (None, "Bonjour"));
    }

    #[test]
    fn opens_only_web_links() {
        assert_eq!(web_link("https://example.com/a?b=c&d").as_deref(), Some("https://example.com/a?b=c&d"));
        assert_eq!(web_link("https://example.com/a \"b").as_deref(), Some("https://example.com/a%20%22b"));
        for bad in ["file:///C:/Windows/notepad.exe", "javascript:alert(1)", "ms-settings:", "C:\\a.exe", "steam://run/1", "\\\\pc\\a"] {
            assert_eq!(web_link(bad), None, "{bad}");
        }
    }

    #[test]
    fn tidies_long_bodies() {
        assert_eq!(tidy("a\n\n\n\n  b \n"), "a\n\nb");
        assert!(tidy(&"é".repeat(MAX_BODY + 5)).ends_with('…'));
    }

    #[test]
    fn finds_a_mail_again_by_its_link() {
        let link = |id: &str| parse(format!("From: a@b.fr\r\nMessage-ID: <{id}>\r\n\r\nBonjour").as_bytes(), "x".into(), false, None, "moi@example.com").unwrap().link;
        assert_eq!(message_id(&link("01+a=b&c%d@mail.example")).as_deref(), Some("01+a=b&c%d@mail.example"));
        // Rien ne doit pouvoir sortir des guillemets de la recherche.
        for bad in ["a%22%20LOGOUT", "a%0D%0Ab", "a%20in%3Aanywhere", "a%7Db", ""] {
            assert_eq!(message_id(&format!("https://mail.google.com/mail/#search/rfc822msgid%3A{bad}")), None, "{bad}");
        }
        assert_eq!(message_id("https://example.com/"), None);
    }
}
