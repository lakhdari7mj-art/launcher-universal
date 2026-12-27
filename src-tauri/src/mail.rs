//! Lecture seule de Gmail par IMAP : rien n'est modifié, ni marqué comme lu.

use mail_parser::MessageParser;
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

const MAX_MAILS: usize = 25;
const MAX_BODY: usize = 12_000;
/// Assez pour le texte, sans télécharger les pièces jointes.
const MAX_BYTES: usize = 200_000;
const RECENT: &str = "X-GM-RAW \"in:inbox -category:promotions -category:social newer_than:14d\"";

#[derive(Clone, Debug, Serialize)]
pub struct Mail {
    pub id: String,
    pub from: String,
    pub subject: String,
    /// Secondes depuis 1970.
    pub date: i64,
    pub unread: bool,
    pub body: String,
    pub link: String,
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

fn parse(raw: &[u8], id: String, unread: bool, received: Option<i64>, address: &str) -> Option<Mail> {
    let message = MessageParser::default().parse(raw)?;
    let sender = message.from().and_then(|a| a.first());
    let from = sender.and_then(|s| s.name().or(s.address())).unwrap_or("Expéditeur inconnu").to_string();
    let account = percent_encode(address);
    let link = match message.message_id() {
        Some(mid) => format!("https://mail.google.com/mail/?authuser={account}#search/rfc822msgid%3A{}", percent_encode(mid)),
        None => format!("https://mail.google.com/mail/?authuser={account}"),
    };
    Some(Mail {
        id,
        from,
        subject: message.subject().map(str::trim).filter(|s| !s.is_empty()).unwrap_or("Sans objet").to_string(),
        date: received.or(message.date().map(|d| d.to_timestamp())).unwrap_or(0),
        unread,
        body: tidy(&message.body_text(0).unwrap_or_default()),
        link,
    })
}

fn read_inbox<T: Read + Write>(session: &mut imap::Session<T>, address: &str) -> imap::error::Result<Vec<Mail>> {
    // EXAMINE ouvre la boîte en lecture seule, PEEK évite de marquer les mails comme lus.
    let inbox = session.examine("INBOX")?;
    let mut uids: Vec<u32> = session.uid_search(RECENT)?.into_iter().collect();
    uids.sort_unstable_by(|a, b| b.cmp(a));
    uids.truncate(MAX_MAILS);
    if uids.is_empty() {
        return Ok(Vec::new());
    }
    let set = uids.iter().map(u32::to_string).collect::<Vec<_>>().join(",");
    let validity = inbox.uid_validity.unwrap_or(0);
    let fetched = session.uid_fetch(set, format!("(UID FLAGS INTERNALDATE BODY.PEEK[]<0.{MAX_BYTES}>)"))?;
    let mut mails: Vec<Mail> = fetched
        .iter()
        .filter_map(|m| {
            let unread = !m.flags().contains(&imap::types::Flag::Seen);
            parse(m.body()?, format!("gmail:{validity}:{}", m.uid?), unread, m.internal_date().map(|d| d.timestamp()), address)
        })
        .collect();
    mails.sort_by_key(|m| std::cmp::Reverse(m.date));
    Ok(mails)
}

pub fn gmail(account: &Gmail) -> Result<Vec<Mail>, String> {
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
    let mails = read_inbox(&mut session, &account.address).map_err(|e| format!("Lecture de Gmail impossible ({e})"));
    let _ = session.logout();
    mails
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
        let raw = "From: =?utf-8?Q?Andr=C3=A9?= <andre@example.com>\r\nSubject: =?utf-8?Q?D=C3=AEner_samedi?=\r\nMessage-ID: <a+b@example.com>\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Salut,</p><p>On mange à 20 h ?</p>";
        let replies = format!(
            "a1 OK LOGIN\r\n* 3 EXISTS\r\n* OK [UIDVALIDITY 7] ok\r\na2 OK [READ-ONLY] EXAMINE\r\n* SEARCH 41 42\r\na3 OK SEARCH\r\n* 3 FETCH (UID 42 FLAGS () INTERNALDATE \"27-Dec-2026 10:12:00 +0100\" BODY[]<0> {{{}}}\r\n{raw})\r\na4 OK FETCH\r\n",
            raw.len()
        );
        let sent = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
        let client = imap::Client::new(Fake { replies: Cursor::new(replies.into_bytes()), sent: sent.clone() });
        let mut session = client.login("moi@example.com", "x").map_err(|(e, _)| e).unwrap();
        let mails = read_inbox(&mut session, "moi@example.com").unwrap();
        assert_eq!(mails.len(), 1);
        let mail = &mails[0];
        assert_eq!((mail.id.as_str(), mail.from.as_str(), mail.subject.as_str(), mail.unread), ("gmail:7:42", "André", "Dîner samedi", true));
        assert_eq!(mail.date, 1798362720);
        assert!(mail.body.contains("On mange à 20 h ?") && !mail.body.contains('<'));
        assert!(mail.link.ends_with("rfc822msgid%3Aa%2Bb%40example.com"));
        let sent = String::from_utf8(sent.lock().unwrap().clone()).unwrap();
        assert!(sent.contains("EXAMINE") && sent.contains("BODY.PEEK") && !sent.contains("SELECT") && !sent.contains("STORE"));
    }

    #[test]
    fn tidies_long_bodies() {
        assert_eq!(tidy("a\n\n\n\n  b \n"), "a\n\nb");
        assert!(tidy(&"é".repeat(MAX_BODY + 5)).ends_with('…'));
    }
}
