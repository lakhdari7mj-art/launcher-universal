//! Google Agenda, par l'adresse secrète que Google donne pour chaque agenda : elle permet de lire, jamais d'écrire.

use std::io::Read;
use std::time::Duration;

const MAX_BYTES: u64 = 40 << 20;

/// L'adresse secrète d'un agenda Google, et rien d'autre : l'app n'ira pas lire un autre site.
pub fn check(address: &str) -> Result<String, String> {
    let url = url::Url::parse(address.trim()).map_err(|_| "Cette adresse n’est pas complète. Copie-la en entier, elle commence par https://calendar.google.com.")?;
    let google = url.scheme() == "https" && url.host_str() == Some("calendar.google.com") && url.port().is_none() && url.username().is_empty();
    if !google || !url.path().starts_with("/calendar/ical/") || !url.path().ends_with(".ics") {
        return Err("Ce n’est pas l’adresse au format iCal d’un agenda Google. Elle commence par https://calendar.google.com/calendar/ical/ et finit par .ics.".into());
    }
    if !url.path().contains("/private-") {
        return Err("C’est l’adresse publique de l’agenda. Prends celle qui s’appelle « Adresse secrète au format iCal ».".into());
    }
    Ok(url.into())
}

pub fn fetch(address: &str) -> Result<String, String> {
    let response = crate::http::agent(Duration::from_secs(30))?.get(address).call().map_err(|e| match e {
        // L'adresse est secrète : elle ne doit pas se retrouver dans un message.
        ureq::Error::Status(404 | 403 | 410, _) => "Google ne reconnaît plus cette adresse secrète. Copie-la de nouveau dans les paramètres de ton agenda.".to_string(),
        ureq::Error::Status(code, _) => format!("Google Agenda ne répond pas (code {code})"),
        ureq::Error::Transport(_) => "Google Agenda n’est pas joignable pour l’instant.".to_string(),
    })?;
    let mut text = String::new();
    response.into_reader().take(MAX_BYTES).read_to_string(&mut text).map_err(|_| "La réponse de Google Agenda est illisible.")?;
    if !text.trim_start().starts_with("BEGIN:VCALENDAR") {
        return Err("Google n’a pas renvoyé un agenda.".into());
    }
    Ok(text)
}

/// Le contenu d'une ligne « DTSTART;TZID=… : 20261228T… », réduit au jour.
fn day<'a>(event: &'a str, field: &str) -> Option<&'a str> {
    let line = event.lines().find(|l| l.strip_prefix(field).is_some_and(|rest| rest.starts_with([':', ';'])))?;
    line.rsplit(':').next()?.get(..8)
}

/// Retire les événements passés ou trop lointains : un agenda garde tout depuis sa création.
/// `from` et `to` : « AAAAMMJJ ». Ce qui se répète est gardé en entier, l'interface en calcule les dates.
pub fn trim(text: &str, from: &str, to: &str) -> String {
    let mut kept = String::with_capacity(text.len() / 8);
    let mut rest = text;
    while let Some(start) = rest.find("BEGIN:VEVENT") {
        let length = rest[start..].find("END:VEVENT").map_or(rest.len() - start, |end| {
            let end = start + end + "END:VEVENT".len();
            rest[end..].find('\n').map_or(rest.len(), |n| end + n + 1) - start
        });
        let event = &rest[start..start + length];
        kept.push_str(&rest[..start]);
        let repeats = event.lines().any(|l| l.starts_with("RRULE") || l.starts_with("RDATE") || l.starts_with("RECURRENCE-ID"));
        let begins = day(event, "DTSTART").unwrap_or("0");
        let ends = day(event, "DTEND").unwrap_or(begins);
        if repeats || (ends >= from && begins <= to) {
            kept.push_str(event);
        }
        rest = &rest[start + length..];
    }
    kept + rest
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_only_a_secret_google_address() {
        let good = "https://calendar.google.com/calendar/ical/moi%40gmail.com/private-0123abcd/basic.ics";
        assert_eq!(check(&format!("  {good}\n")).unwrap(), good);
        for bad in [
            "",
            "calendar.google.com",
            "http://calendar.google.com/calendar/ical/a/private-1/basic.ics",
            "https://calendar.google.com.example.com/calendar/ical/a/private-1/basic.ics",
            "https://x@calendar.google.com/calendar/ical/a/private-1/basic.ics",
            "https://calendar.google.com/calendar/ical/a/public/basic.ics",
            "https://calendar.google.com/calendar/u/0/r",
            "file:///C:/a.ics",
        ] {
            assert!(check(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn keeps_what_is_near_or_repeats() {
        let event = |name: &str, start: &str, end: &str, more: &str| format!("BEGIN:VEVENT\r\nSUMMARY:{name}\r\nDTSTART{start}\r\nDTEND{end}\r\n{more}END:VEVENT\r\n");
        let text = [
            "BEGIN:VCALENDAR\r\nX-WR-CALNAME:Perso\r\n".to_string(),
            event("vieux", ":20200101T100000Z", ":20200101T110000Z", ""),
            event("demain", ";TZID=Europe/Paris:20261229T100000", ";TZID=Europe/Paris:20261229T110000", ""),
            event("vacances", ";VALUE=DATE:20261220", ";VALUE=DATE:20270104", ""),
            event("sport", ":20200101T100000Z", ":20200101T110000Z", "RRULE:FREQ=WEEKLY\r\n"),
            event("loin", ":20290101T100000Z", ":20290101T110000Z", ""),
            "END:VCALENDAR\r\n".to_string(),
        ]
        .concat();
        let kept = trim(&text, "20261228", "20270201");
        let has = |name: &str| kept.contains(&format!("SUMMARY:{name}"));
        assert_eq!(["vieux", "demain", "vacances", "sport", "loin"].map(has), [false, true, true, true, false]);
        assert!(kept.starts_with("BEGIN:VCALENDAR\r\nX-WR") && kept.ends_with("END:VEVENT\r\nEND:VCALENDAR\r\n"));
        assert_eq!(trim("BEGIN:VEVENT", "1", "2"), "");
    }
}
