//! Ce qui se lit dans un mail sans IA : ses montants, ses jours, ses lignes utiles.
//! Sert à vérifier l'IA : un montant ou un jour absent du mail est refusé.

use crate::mail::Mail;

const DAY: i64 = 86400;

/// Une somme et sa monnaie.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Money {
    pub cents: i64,
    pub currency: &'static str,
}

impl Money {
    /// « 1029,50 € », comme l'interface sait le lire.
    pub fn text(self) -> String {
        let sign = match self.currency {
            "EUR" => "€",
            "USD" => "$",
            "GBP" => "£",
            other => other,
        };
        format!("{},{:02} {sign}", self.cents / 100, self.cents % 100)
    }
}

const AFTER: [(&str, &str); 10] = [("€", "EUR"), ("euros", "EUR"), ("euro", "EUR"), ("eur", "EUR"), ("£", "GBP"), ("gbp", "GBP"), ("chf", "CHF"), ("cad", "CAD"), ("usd", "USD"), ("$", "USD")];
const BEFORE: [(&str, &str); 9] = [("ca$", "CAD"), ("€", "EUR"), ("eur", "EUR"), ("£", "GBP"), ("gbp", "GBP"), ("chf", "CHF"), ("cad", "CAD"), ("usd", "USD"), ("$", "USD")];

fn even(text: &str) -> String {
    text.to_lowercase().replace(['\u{a0}', '\u{202f}', '\u{2009}', '’'], " ")
}

/// Les chiffres d'un nombre, avec ses séparateurs. Une espace ne compte que devant trois chiffres : « 1 029,99 ».
fn number(text: &str) -> usize {
    let bytes = text.as_bytes();
    let digit = |i: usize| bytes.get(i).is_some_and(u8::is_ascii_digit);
    let mut end = 0;
    let mut group = 0;
    while end < bytes.len() {
        if digit(end) {
            group += 1;
            end += 1;
        } else if matches!(bytes[end], b'.' | b',') && digit(end + 1) {
            group = 0;
            end += 1;
        } else if matches!(bytes[end], b' ' | b'\'') && group <= 3 && digit(end + 1) && digit(end + 2) && digit(end + 3) && !digit(end + 4) && !text[..end].contains([',', '.']) {
            group = 0;
            end += 1;
        } else {
            break;
        }
    }
    end
}

/// Le dernier signe suivi d'un ou deux chiffres sépare les centimes, les autres séparent les milliers.
fn cents(digits: &str) -> Option<i64> {
    let (whole, rest) = match digits.rfind(['.', ',']) {
        Some(at) if digits.len() - at <= 3 => (&digits[..at], &digits[at + 1..]),
        _ => (digits, ""),
    };
    let whole: String = whole.chars().filter(char::is_ascii_digit).collect();
    let rest = match rest.len() {
        0 => 0,
        1 => rest.parse::<i64>().ok()? * 10,
        _ => rest.parse().ok()?,
    };
    (whole.len() <= 9).then(|| Some(whole.parse::<i64>().ok()? * 100 + rest))?
}

/// Toutes les sommes d'un texte, dans l'ordre.
pub fn amounts(text: &str) -> Vec<Money> {
    let text = even(text);
    let mut found = Vec::new();
    let mut at = 0;
    while let Some(start) = text[at..].find(|c: char| c.is_ascii_digit()).map(|i| i + at) {
        let mut end = start + number(&text[start..]);
        at = end;
        let before = &text[..start];
        // « EX-204 » ou « v2.5 » ne sont pas des prix, « eur20 » en est un.
        let sign = before.trim_end();
        let ahead = BEFORE.iter().find(|(s, _)| {
            sign.strip_suffix(s).is_some_and(|rest| before.len() - sign.len() <= 2 && !(s.starts_with(|c: char| c.is_ascii_alphabetic()) && rest.ends_with(char::is_alphanumeric)))
        });
        let glued = before.chars().next_back().is_some_and(|c| c.is_alphanumeric() || c == '-' && before[..before.len() - 1].ends_with(char::is_alphanumeric));
        let after = text[end..].trim_start();
        let gap = text[end..].len() - after.len();
        let behind = AFTER.iter().find(|(s, _)| after.strip_prefix(s).is_some_and(|rest| s.len() == 1 || !s.is_ascii() || !rest.starts_with(char::is_alphabetic))).filter(|_| gap <= 4 && !glued);
        let Some((mark, currency)) = behind.or(ahead) else { continue };
        let mut digits = text[start..end].to_string();
        // « 29€99 »
        if behind.is_some() && gap == 0 && !digits.contains([',', '.']) {
            let rest = &text[end + mark.len()..];
            if rest.len() >= 2 && rest.is_char_boundary(2) && rest[..2].bytes().all(|b| b.is_ascii_digit()) && !rest[2..].starts_with(|c: char| c.is_ascii_digit()) {
                digits = format!("{digits},{}", &rest[..2]);
                end += mark.len() + 2;
                at = end;
            }
        }
        if let Some(cents) = cents(&digits).filter(|c| *c > 0) {
            found.push(Money { cents, currency });
        }
    }
    found
}

fn text(mail: &Mail) -> String {
    format!("{}\n{}", mail.subject, mail.body)
}

/// La somme donnée par l'IA, seulement si le mail la contient. La monnaie est celle du mail.
pub fn confirmed(answer: &str, mail: &Mail) -> Option<Money> {
    let written = amounts(&text(mail));
    if let Some(wanted) = amounts(answer).into_iter().next() {
        return written.into_iter().find(|m| *m == wanted);
    }
    // Un nombre sans monnaie.
    let start = answer.find(|c: char| c.is_ascii_digit())?;
    let value = cents(&answer[start..start + number(&answer[start..])])?;
    written.into_iter().find(|m| m.cents == value)
}

/// La somme payée, quand le mail n'en donne qu'une sur ses lignes de total, ou une seule en tout.
pub fn total(mail: &Mail) -> Option<Money> {
    let only = |mut list: Vec<Money>| {
        list.dedup();
        (!list.is_empty() && list.iter().all(|m| *m == list[0])).then(|| list[0])
    };
    let lines: Vec<&str> = mail.body.lines().filter(|l| !l.trim().is_empty()).collect();
    let totals: Vec<Money> = lines
        .iter()
        .enumerate()
        .filter(|(_, l)| {
            let l = l.to_lowercase();
            l.contains("total") && !l.contains("sous-total") && !l.contains("subtotal") && !l.contains(" ht") && !l.contains("hors")
        })
        .flat_map(|(i, l)| {
            let here = amounts(l);
            // Dans un tableau, la somme est souvent sur la ligne d'après.
            if here.is_empty() { lines.get(i + 1).map(|l| amounts(l)).unwrap_or_default() } else { here }
        })
        .collect();
    only(totals).or_else(|| only(amounts(&text(mail))))
}

/// Le début du mail, puis ses lignes utiles : le total est souvent tout en bas.
pub fn excerpt(mail: &Mail, length: usize, useful: impl Fn(&str) -> bool) -> String {
    if mail.body.chars().count() <= length {
        return mail.body.clone();
    }
    let start: String = mail.body.chars().take(length / 2).collect();
    let rest = mail.body[start.len()..].lines().filter(|l| useful(&l.to_lowercase())).collect::<Vec<_>>().join("\n");
    format!("{start}\n[…]\n{}", rest.chars().take(length / 2).collect::<String>())
}

pub fn about_money(line: &str) -> bool {
    line.contains("total") || !amounts(line).is_empty()
}

const MONTHS: [&[&str]; 12] = [
    &["janv", "jan"], &["fév", "fev", "feb"], &["mars", "mar"], &["avr", "apr"], &["mai", "may"], &["juin", "jun"], &["juil", "jul"], &["août", "aout", "aug"], &["sept", "sep"], &["oct"], &["nov"], &["déc", "dec"],
];
const WEEK: [[&str; 2]; 7] = [["jeudi", "thursday"], ["vendredi", "friday"], ["samedi", "saturday"], ["dimanche", "sunday"], ["lundi", "monday"], ["mardi", "tuesday"], ["mercredi", "wednesday"]];

pub fn days(day: &str) -> Option<i64> {
    mail_parser::DateTime::parse_rfc3339(&format!("{day}T12:00:00Z")).filter(|d| d.is_valid()).map(|d| d.to_timestamp().div_euclid(DAY))
}

/// Le jour de réception écrit dans « lundi 28 décembre 2026 (2026-12-28) », à l'heure du PC.
pub fn received_day(received: &str, mail: &Mail) -> i64 {
    received.split(['(', ')']).find_map(|part| days(part.trim())).unwrap_or(mail.date.div_euclid(DAY))
}

/// Vrai si ce jour, « AAAA-MM-JJ », est écrit dans le mail, en toutes lettres, en chiffres, ou par un mot comme « demain » ou « samedi ».
pub fn dated(day: &str, mail: &Mail, received: i64) -> bool {
    let Some(wanted) = days(day) else { return false };
    let (Ok(month), Ok(date)) = (day[5..7].parse::<usize>(), day[8..10].parse::<u32>()) else { return false };
    let text = even(&text(mail));
    let words: Vec<&str> = text.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).collect();
    let numbers = |w: &str| w.split(|c: char| !c.is_ascii_digit()).filter(|n| !n.is_empty() && n.len() <= 2).filter_map(|n| n.parse::<u32>().ok()).collect::<Vec<_>>();
    let has_date = words.iter().any(|w| numbers(w).contains(&date));
    let has_month = words.iter().any(|w| MONTHS[month - 1].iter().any(|m| w.starts_with(m)) || numbers(w).contains(&(month as u32)));
    if has_date && has_month {
        return true;
    }
    let away = wanted - received;
    let says = |list: &[&str]| list.iter().any(|w| text.contains(w));
    if (0..=1).contains(&away) && says(&["aujourd'hui", "aujourd hui", "ce jour", "ce soir", "ce matin", "cet après-midi", "today", "tonight"]) {
        return true;
    }
    if (1..=2).contains(&away) && says(&["demain", "tomorrow"]) {
        return true;
    }
    if (-1..=13).contains(&away) && says(&WEEK[wanted.rem_euclid(7) as usize]) {
        return true;
    }
    // « sous 5 jours », « within 48 hours », « fin du mois »
    let counted = words.windows(2).any(|w| {
        let unit = if w[1].starts_with("jour") || w[1].starts_with("day") { 1 } else if ["h", "heures", "hours"].contains(&w[1]) { 24 } else { return false };
        w[0].parse::<i64>().is_ok_and(|n| n >= unit && (away - n / unit).abs() <= 1)
    });
    let last = days(&format!("{}-{:02}-01", day[..4].parse::<i32>().unwrap_or(0) + i32::from(month == 12), month % 12 + 1)).is_some_and(|next| next - 1 == wanted);
    counted || (last && says(&["fin du mois", "fin de mois", "end of the month", "end of month"]))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Lundi 28 décembre 2026.
    fn mail(body: &str) -> Mail {
        Mail { subject: "Objet".into(), date: 1_798_459_200, body: body.into(), ..Mail::default() }
    }

    #[test]
    fn reads_every_way_to_write_a_price() {
        let cases: [(&str, &[(i64, &str)]); 12] = [
            ("18,37 € EUR", &[(1837, "EUR")]),
            ("Total: €18.37", &[(1837, "EUR")]),
            ("1 029,99 €, 1\u{202f}029,99\u{a0}€", &[(102_999, "EUR"), (102_999, "EUR")]),
            ("1,029.50 USD et 1.250 €", &[(102_950, "USD"), (125_000, "EUR")]),
            ("29€99 par mois", &[(2999, "EUR")]),
            ("Total\n23,48 EUR", &[(2348, "EUR")]),
            ("12 euros, 5 europes", &[(1200, "EUR")]),
            ("EUR 20", &[(2000, "EUR")]),
            ("commande 88412, le 24 décembre 2026", &[]),
            ("EX-204 €", &[]),
            ("$5 puis CA$7.5", &[(500, "USD"), (750, "CAD")]),
            ("2 articles 10 €", &[(1000, "EUR")]),
        ];
        for (text, want) in cases {
            assert_eq!(amounts(text).iter().map(|m| (m.cents, m.currency)).collect::<Vec<_>>(), want, "{text}");
        }
        assert_eq!(amounts("1029,5 €")[0].text(), "1029,50 €");
    }

    #[test]
    fn confirms_only_a_written_price() {
        let paypal = mail("Paiement de 18,37 € EUR à Pixelkeys");
        for answer in ["18,37 EUR", "18,37 €", "18.37", "€18.37"] {
            assert_eq!(confirmed(answer, &paypal).map(|m| m.cents), Some(1837), "{answer}");
        }
        assert_eq!(confirmed("8,37 €", &paypal), None);
        assert_eq!(confirmed("18,37 $", &paypal), None);
        assert_eq!(confirmed("", &paypal), None);
    }

    #[test]
    fn finds_the_total_alone() {
        assert_eq!(total(&mail("Lampe 74,00 €\nSous-total 74,00 €\nLivraison 5,90 €\nTotal\n\n79,90 €")).map(|m| m.cents), Some(7990));
        assert_eq!(total(&mail("Un seul prix : 12 €")).map(|m| m.cents), Some(1200));
        assert_eq!(total(&mail("Lampe 10 €, vis 2 €")), None);
    }

    #[test]
    fn keeps_the_useful_lines_of_long_mails() {
        let long = mail(&format!("{}\nTotal payé : 42,00 €\nMerci", "é bla\n".repeat(2000)));
        let text = excerpt(&long, 2400, about_money);
        assert!(text.contains("42,00 €") && !text.contains("Merci") && text.chars().count() <= 2410);
        assert_eq!(excerpt(&mail("court"), 2400, about_money), "court");
    }

    #[test]
    fn accepts_only_days_the_mail_gives() {
        let sent = days("2026-12-28").unwrap();
        let ok = |body: &str, day: &str| dated(day, &mail(body), sent);
        assert!(ok("avant le 29/12/2026", "2026-12-29") && ok("by Dec 29th", "2026-12-29") && ok("le 1er janvier", "2027-01-01") && ok("mardi 5 janv.", "2027-01-05"));
        assert!(ok("livré demain", "2026-12-29") && ok("dîner samedi à 20 h", "2027-01-02") && ok("aujourd’hui avant 19 h", "2026-12-28"));
        assert!(ok("sous 5 jours", "2027-01-02") && ok("within 48 hours", "2026-12-30") && ok("avant la fin du mois", "2026-12-31"));
        assert!(!ok("avant le 29/12/2026", "2026-12-22") && !ok("Merci pour ton achat", "2026-12-28") && !ok("dîner samedi", "2026-12-31") && !ok("fin du mois", "2026-12-30"));
        assert_eq!(received_day("lundi 28 décembre 2026 (2026-12-28)", &mail("")), sent);
    }
}
