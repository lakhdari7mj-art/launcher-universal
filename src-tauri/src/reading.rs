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

/// Au-delà, ce n'est pas une dépense de tous les jours : plutôt un numéro collé à une monnaie.
const TOO_MUCH: i64 = 100_000 * 100;
/// Ce qui suit ces mots est un numéro, même si une monnaie traîne à côté.
const LABELS: [&str; 22] = ["n°", "nº", "no", "num", "numéro", "numero", "number", "adhérent", "adherent", "contrat", "dossier", "référence", "reference", "réf", "ref", "client", "assuré", "sociétaire", "identifiant", "id", "siret", "iban"];

/// « N° adhérent : 1234567 » : cinq chiffres d'affilée ou plus, juste après un de ces mots.
fn labelled(before: &str, digits: &str) -> bool {
    let word = before.trim_end_matches(|c: char| c.is_whitespace() || [':', '.', '#', '-'].contains(&c)).rsplit(|c: char| c.is_whitespace() || c == '(').next().unwrap_or_default();
    digits.len() >= 5 && digits.bytes().all(|b| b.is_ascii_digit()) && LABELS.contains(&word)
}

/// Toutes les sommes d'un texte, dans l'ordre. Un nombre sans monnaie à côté n'en est pas une.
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
        // Dans « 45 € 30512 » ou « 45 €\n30512 », la monnaie est celle du premier nombre.
        let ahead = BEFORE.iter().find(|(s, _)| {
            sign.strip_suffix(s).is_some_and(|rest| before.len() - sign.len() <= 2 && !before[sign.len()..].contains('\n') && !rest.trim_end().ends_with(|c: char| c.is_ascii_digit()) && !(s.starts_with(|c: char| c.is_ascii_alphabetic()) && rest.ends_with(char::is_alphanumeric)))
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
        if labelled(before, &digits) {
            continue;
        }
        if let Some(cents) = cents(&digits).filter(|c| *c > 0 && *c < TOO_MUCH) {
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

/// Les étapes d'un colis, dans l'ordre.
pub const STEPS: [&str; 5] = ["ordered", "shipped", "arriving", "pickup", "delivered"];

/// Ce que dit un objet de mail, où un seul mot suffit : « Expédié : … ».
const TITLES: [&[&str]; 5] = [
    &["commandé", "commande confirmé", "commande enregistré", "commande validé", "confirmation de commande", "confirmation de votre commande", "confirmation de ta commande", "merci pour votre commande", "merci pour ta commande", "merci de votre commande", "en préparation", "order confirmation", "order confirmed", "ordered", "thanks for your order", "thank you for your order"],
    &["expédié", "expedie", "en route", "en chemin", "en transit", "d expédition", "remis au transporteur", "shipped", "dispatched", "shipping confirmation", "on its way", "on the way", "in transit"],
    &["en cours de livraison", "en livraison", "out for delivery"],
    &["à retirer", "prêt à être retiré", "vous attend", "t attend", "disponible en point", "ready for pickup", "ready for collection", "ready to collect", "available for pickup"],
    &["livré", "a ete livre", "colis livre", "livraison effectué", "delivered"],
];
/// Ce que dit le texte, où il faut une phrase : « Livré » seul peut n'être qu'une étape de la barre de suivi.
const PHRASES: [&[&str]; 5] = [
    &[],
    &["a été expédié", "ont été expédié", "est expédié", "sont expédié", "avons expédié", "a ete expedie", "remis au transporteur", "confié au transporteur", "pris en charge par", "est parti", "a quitté", "est en route", "sont en route", "est en chemin", "est en transit", "en cours d acheminement", "has shipped", "have shipped", "has been shipped", "was shipped", "been dispatched", "is on its way", "is on the way", "is in transit"],
    &["est en cours de livraison", "sont en cours de livraison", "est en livraison", "livreur est en route", "is out for delivery"],
    &["colis vous attend", "commande vous attend", "colis t attend", "commande t attend", "colis est disponible", "commande est disponible en", "commande est disponible au", "est à retirer", "prêt à être retiré", "retirez le", "retire le", "ready for pickup", "ready for collection", "ready to collect", "available for pickup"],
    &["a été livré", "ont été livré", "est livré", "sont livré", "avons livré", "a ete livre", "a été remis dans", "a été remis en main", "a été remis à", "a été déposé", "has been delivered", "have been delivered", "was delivered", "were delivered"],
];
/// Avant l'étape, ces mots disent qu'elle n'a pas eu lieu, ou pas forcément.
const NOT_YET: [&str; 28] = [
    "si", "quand", "lorsque", "lorsqu", "dès", "une fois", "après", "avant", "jusqu", "en cas", "pas", "non", "jamais", "pourra", "pourrez", "bientôt", "prochainement", "if", "when", "once", "after", "before", "until", "as soon", "not", "never", "can", "soon",
];
const LATER: [&str; 10] = ["sera", "seront", "va", "vont", "devrait", "doit", "will", "should", "expected", "estimated"];
/// Après l'étape, ces mots en font une promesse : « est expédié sous 48 h », ou le nom du vendeur.
const PROMISE: [&str; 9] = ["sous", "entre", "dans les", "dans un délai", "en moins", "d ici", "within", "in 1", "in 2"];
const CARRIERS: [&str; 16] = ["colissimo", "laposte", "la poste", "chronopost", "dhl", "ups", "dpd", "gls", "mondial relay", "mondialrelay", "fedex", "relais colis", "relaiscolis", "colis privé", "colisprive", "vinted go"];

/// Des mots séparés par une espace, au masculin singulier : « Expédiées » devient « expédié ».
fn plain_words(text: &str) -> String {
    let text = even(text);
    let words = text.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty() && !["bien", "déjà", "désormais", "maintenant", "enfin", "already", "now", "just", "successfully"].contains(w));
    let word = |w: &str| match w {
        "remise" | "remises" => "remis".to_string(),
        "partie" | "partis" | "parties" => "parti".to_string(),
        "prête" | "prêts" | "prêtes" => "prêt".to_string(),
        "prévue" | "prévus" | "prévues" => "prévu".to_string(),
        w => ["ées", "ée", "és"].iter().find_map(|end| w.strip_suffix(end)).map_or(w.to_string(), |stem| format!("{stem}é")),
    };
    format!(" {} ", words.map(word).collect::<Vec<_>>().join(" "))
}

/// Sans les noms de produits entre guillemets.
fn unquoted(text: &str) -> String {
    [('«', '»'), ('“', '”'), ('"', '"')].iter().fold(text.to_string(), |mut text, (open, close)| {
        while let Some(start) = text.find(*open) {
            let after = start + open.len_utf8();
            // Un guillemet jamais refermé ne cache pas la suite du mail.
            let end = text[after..].find(*close).filter(|n| *n <= 300).map_or(after, |n| after + n + close.len_utf8());
            text.replace_range(start..end, " ");
        }
        text
    })
}

/// Les phrases d'un texte. Une ligne coupée au milieu d'une phrase est recollée à la suivante.
fn sentences(text: &str) -> Vec<String> {
    let mut whole = String::new();
    for line in unquoted(text).lines().map(str::trim) {
        whole.push(if line.starts_with(char::is_lowercase) { ' ' } else { '\n' });
        whole.push_str(line);
    }
    whole.replace(". ", "\n").split(['\n', '!', '?', ';']).map(plain_words).filter(|s| !s.trim().is_empty()).collect()
}

/// Les mêmes phrases sans leurs numéros : « votre commande n° EX-12 a été annulée » devient « votre commande a été annulée ».
fn unnumbered(sentences: &[String]) -> Vec<String> {
    let digit = |w: &str| w.contains(|c: char| c.is_ascii_digit());
    let strip = |sentence: &String| {
        let words: Vec<&str> = sentence.split_whitespace().collect();
        // Le début d'un numéro, comme « EX » ou « n° », juste devant ses chiffres.
        let prefix = |i: usize| words[i].len() <= 3 && !["a", "est", "pas"].contains(&words[i]) && words.get(i + 1).is_some_and(|w| digit(w));
        let kept = (0..words.len()).filter(|i| !digit(words[*i]) && !prefix(*i) && !["n", "numéro"].contains(&words[*i]));
        format!(" {} ", kept.map(|i| words[i]).collect::<Vec<_>>().join(" "))
    };
    sentences.iter().map(strip).collect()
}

/// L'étape la plus avancée que cette phrase affirme.
fn stated(sentence: &str, signs: &[&[&str]; 5], moving: bool) -> Option<usize> {
    let has = |text: &str, list: &[&str]| list.iter().any(|w| text.contains(&format!(" {w} ")));
    let said = |sign: &str| {
        let sign = format!(" {sign} ");
        sentence.match_indices(&sign).any(|(at, _)| {
            let (before, after) = (&sentence[..=at], &sentence[at + sign.len() - 1..]);
            let seller = after.starts_with(" par ") && before.ends_with(" vendu et ");
            !has(before, &NOT_YET) && !has(before, &LATER) && !seller && !PROMISE.iter().any(|w| after.starts_with(&format!(" {w} ")))
        })
    };
    let step = (0..STEPS.len()).rev().find(|i| signs[*i].iter().any(|s| said(s)));
    // « Votre colis sera livré aujourd'hui » : vrai s'il est déjà parti, simple promesse sinon.
    let today = moving && has(sentence, &["aujourd hui", "today"]) && ["livr", "arriv", "deliver"].iter().any(|w| sentence.contains(&format!(" {w}"))) && !has(sentence, &NOT_YET);
    step.max(today.then_some(2))
}

/// Une livraison annoncée : il y a bien un colis, mais rien ne dit qu'il est parti.
const EXPECTED: [&str; 18] = [
    "livraison aujourd hui", "livraison demain", "livraison le", "livraison entre", "arrive", "arrivera", "livraison prévu", "livraison estimé", "date de livraison", "sera livré", "seront livré", "serez livré", "seras livré", "estimated delivery", "expected delivery", "delivery date", "arriving", "will be delivered",
];
/// Une commande passée, dans le texte. Un simple « votre commande » se lit aussi dans une publicité.
const PLACED: [&str; 24] = [
    "commande confirmé", "commande est confirmé", "commande enregistré", "commande est enregistré", "commande validé", "commande a été confirmé", "commande a été enregistré", "commande a été validé", "commande a été reçu", "confirmation de commande", "confirmons votre commande", "confirmons ta commande",
    "confirmons la réception de votre commande", "avons reçu votre commande", "avons reçu ta commande", "merci pour votre commande", "merci pour ta commande", "merci de votre commande", "préparons votre commande", "en cours de préparation", "thanks for your order", "thank you for your order", "received your order", "order is confirmed",
];
/// Un article renvoyé : la commande avait donc été reçue.
const RETURNED: [&str; 5] = ["retour", "retours", "return", "returns", "returned"];
/// Une vente, un avis demandé : pas un colis attendu.
const NOT_MINE: [&str; 17] = [
    "vendu", "vente", "bordereau", "votre avis", "ton avis", "vos avis", "évaluez", "évalue", "notez", "votre expérience", "satisfaction", "enquête", "questionnaire", "sold", "review", "feedback", "survey",
];
/// Le rappel d'une livraison programmée, encore modifiable : rien n'est acheté.
const PLANNED: [&str; 5] = ["prochaine livraison", "prochaines livraisons", "next delivery", "upcoming delivery", "upcoming subscription"];
const SELLING: [&str; 9] = ["bordereau d envoi", "article a été vendu", "article est vendu", "déposez votre colis", "dépose ton colis", "expédiez votre colis", "expédie ton colis", "you sold", "your item sold"];
const CANCELLED: [&str; 11] = [
    "commande annulé", "commande a été annulé", "commande est annulé", "annulation de votre commande", "annulation de ta commande", "avons annulé votre commande", "order cancelled", "order canceled", "order has been cancelled", "order has been canceled", "order was cancelled",
];

/// Où en est un colis d'après ce que le mail affirme : son objet d'abord, son texte ensuite.
/// `None` : rien ne prouve qu'un colis est attendu. Une date prévue annonce un colis, jamais son départ.
/// `tracked` : le mail donne un numéro de suivi. `bought` : il donne un numéro de commande et la somme payée pour un objet.
pub fn parcel_step(mail: &Mail, tracked: bool, bought: bool) -> Option<&'static str> {
    let has = |list: &[String], words: &[&str]| list.iter().any(|s| words.iter().any(|w| s.contains(&format!(" {w} "))));
    let firm = |list: &[String], words: &[&str]| list.iter().any(|s| words.iter().any(|w| s.split_once(&format!(" {w} ")).is_some_and(|(before, _)| !NOT_YET.iter().any(|n| format!("{before} ").contains(&format!(" {n} "))))));
    let (subject, body) = (sentences(&mail.subject), sentences(&mail.body));
    if has(&subject, &RETURNED) {
        return Some("returned");
    }
    if has(&subject, &NOT_MINE) || has(&body, &SELLING) {
        return None;
    }
    let (title, text) = (unnumbered(&subject), unnumbered(&body));
    if firm(&title, &CANCELLED) || firm(&text, &CANCELLED) {
        return Some("cancelled");
    }
    let sender = plain_words(&format!("{} {}", mail.from, mail.address));
    let carrier = CARRIERS.iter().any(|c| sender.contains(&format!(" {c} ")));
    let moving = tracked || carrier;
    let furthest = |list: &[String], signs, moving| list.iter().filter_map(|s| stated(s, signs, moving)).max();
    if let Some(step) = furthest(&subject, &TITLES, moving) {
        return Some(STEPS[step]);
    }
    let left = furthest(&body, &PHRASES, false).is_some();
    if let Some(step) = furthest(&body, &PHRASES, moving || left) {
        return Some(STEPS[step]);
    }
    if has(&subject, &PLANNED) {
        return None;
    }
    let expected = firm(&subject, &EXPECTED) || firm(&body, &EXPECTED);
    // Un transporteur qui parle de « votre colis » l'a déjà.
    let parcel = ["votre colis", "ton colis", "your parcel", "your package"];
    if carrier && (tracked || expected || has(&subject, &parcel) || has(&body, &parcel)) {
        return Some("shipped");
    }
    (expected || bought || firm(&text, &PLACED)).then_some("ordered")
}

/// Vrai si le mail donne une livraison à venir, et pas seulement un achat.
pub fn awaited(mail: &Mail) -> bool {
    sentences(&mail.subject).iter().chain(&sentences(&mail.body)).any(|s| EXPECTED.iter().any(|w| s.contains(&format!(" {w} "))))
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

    #[test]
    fn a_number_is_not_a_sum() {
        for text in ["N° adhérent : 48120733 €", "Dossier 48120733\n€", "Cotisation 45,50 € 48120733", "45,50 €\n48120733", "EUR 48120733", "contrat 48120 €"] {
            assert!(amounts(text).iter().all(|m| m.cents == 4550), "{text}");
            assert_eq!(confirmed("48120733,00 €", &mail(text)), None, "{text}");
        }
        assert_eq!(amounts("Facture : 12 500 € ou $5").len(), 2);
    }

    #[test]
    fn a_parcel_is_where_the_mail_proves_it_is() {
        let step = |from: &str, subject: &str, body: &str| parcel_step(&Mail { from: from.into(), subject: subject.into(), body: body.into(), ..Mail::default() }, false, false).unwrap_or("none");
        let cases = [
            // Une date prévue ne prouve rien, ni les étapes d'une barre de suivi.
            ("Boutique", "Commandé : « Lampe pliante... »", "Arrive vendredi\nCommandé\nExpédié\nEn cours de livraison\nLivré", "ordered"),
            ("Boutique", "Votre commande 88412", "Livraison prévue vendredi 1 janvier.", "ordered"),
            ("Boutique", "Votre commande 88412", "Livraison aujourd'hui avant 22 h.", "ordered"),
            ("Boutique", "Merci pour votre commande", "Votre colis est expédié sous 48 h.", "ordered"),
            // Ce qui arrivera plus tard, ou peut-être.
            // Aucun colis attendu.
            ("Boutique", "Votre commande 88412", "Vendu et expédié par Boutique.", "none"),
            ("Boutique", "Votre facture", "Voici la facture de votre commande.", "none"),
            ("Colissimo", "Nos tarifs changent", "Découvrez nos nouvelles offres.", "none"),
            ("Boutique", "Votre avis compte", "Votre commande a été livrée. Notez-la.", "none"),
            ("Boutique", "Votre retour est enregistré", "Votre colis a été expédié.", "returned"),
            ("Boutique", "Consultez votre prochaine livraison", "Elle arrivera le 6 janvier.", "none"),
            ("Boutique", "Votre colis arrivera entre le 31/12 et le 08/01", "", "ordered"),
            ("Occasion", "Félicitations", "Votre article a été vendu. Déposez votre colis avant jeudi.", "none"),
            ("Boutique", "Votre commande 88412", "Votre commande a été annulée.", "cancelled"),
            ("Boutique", "Votre commande", "Votre commande n° TS-1188 a été annulée.", "cancelled"),
            ("Boutique", "Votre commande", "Votre commande 88412 est confirmée.", "ordered"),
            ("Boutique", "Votre commande", "Votre commande TS-1188 n'a pas été annulée.", "none"),
            ("Boutique", "Votre commande 88412", "Nous avons bien reçu votre commande.", "ordered"),
            ("Boutique", "Votre commande 88412", "Merci pour votre commande. Nous vous écrirons dès que votre colis\na été expédié. Vous recevrez un mail lorsqu'il est en cours de livraison.", "ordered"),
            ("Boutique", "Votre commande 88412", "Vendu et expédié par Boutique. Votre colis sera livré vendredi.", "ordered"),
            ("Shop", "Your order 88412", "We'll email you when your order has shipped. It will be delivered Friday.", "ordered"),
            // Le nom d'un produit n'est pas une étape.
            ("Boutique", "Commandé : « Tampon encreur Colis livré »", "", "ordered"),
            ("Boutique", "Expédié : « Lampe pliante... »", "Arrive demain", "shipped"),
            ("Boutique", "Votre commande 88412", "Vos chaussures ont bien été expédiées et seront livrées vendredi.", "shipped"),
            ("Shop", "Your order is on its way", "Expected delivery: Friday", "shipped"),
            ("Colissimo", "Votre colis arrive demain", "Il sera livré demain entre 9 h et 13 h.", "shipped"),
            ("Chronopost", "Votre livraison", "Votre colis n'a pas été livré : vous étiez absent.", "shipped"),
            ("Boutique", "En cours de livraison : « Lampe pliante... »", "", "arriving"),
            ("Colissimo", "Votre livraison", "Votre colis sera livré aujourd'hui.", "arriving"),
            ("Shop", "Your parcel", "Your parcel is out for delivery.", "arriving"),
            ("UPS", "Package Ready for Pickup", "", "pickup"),
            ("Mondial Relay", "Votre colis est arrivé", "Votre colis vous attend. Retirez-le avant le 4 janvier.", "pickup"),
            ("Boutique", "Livré : « Lampe pliante... »", "", "delivered"),
            ("Colissimo", "Votre colis", "Votre colis a été remis dans votre boîte aux lettres.", "delivered"),
            ("Shop", "Your parcel", "Your parcel was delivered today.", "delivered"),
        ];
        for (from, subject, body, want) in cases {
            assert_eq!(step(from, subject, body), want, "{subject} / {body}");
        }
        assert_eq!(parcel_step(&Mail { from: "Colissimo".into(), ..Mail::default() }, true, false), Some("shipped"));
        assert_eq!(parcel_step(&mail("Ihr Paket"), true, false), None);
        assert_eq!(parcel_step(&mail("Récapitulatif"), false, true), Some("ordered"));
    }
}
