//! Temps de jeu et succès Steam, lus dans les fichiers locaux de Steam.
//! Steam ne garde que des totaux : l'app note leur progression à chaque ouverture pour en déduire les jours joués.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap};
use std::path::Path;

const DAY: i64 = 86400;

/// Compteurs d'un jeu, en minutes. `last_played` en secondes depuis 1970.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Played {
    pub total: Option<u64>,
    pub two_weeks: Option<u64>,
    pub last_played: Option<u64>,
}

/// Les jours sont comptés depuis 1970, à l'heure du PC.
#[derive(Debug, Default, Deserialize, Serialize)]
pub struct Journal {
    /// Moment de la première et de la dernière lecture.
    since: i64,
    read: i64,
    totals: HashMap<u64, u64>,
    days: BTreeMap<i64, HashMap<u64, u64>>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Achievements {
    pub id: u64,
    pub unlocked: u64,
    pub total: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub since: i64,
    /// Jour, jeu, minutes.
    pub days: Vec<(i64, u64, u64)>,
    /// Jeu, minutes sur les deux dernières semaines, d'après Steam.
    pub two_weeks: Vec<(u64, u64)>,
    pub achievements: Vec<Achievements>,
    /// Nom et image des jeux qui ne sont plus installés.
    pub others: HashMap<u64, Title>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Title {
    pub name: String,
    pub image: Option<String>,
}

impl Journal {
    pub fn load(file: &Path) -> Self {
        std::fs::read(file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }

    pub fn save(&self, file: &Path) -> Result<(), String> {
        let bytes = serde_json::to_vec(self).map_err(|e| e.to_string())?;
        crate::wishlist::replace(file, &bytes)
    }

    /// `offset` : décalage de l'heure du PC, en secondes.
    pub fn record(&mut self, played: &HashMap<u64, Played>, now: i64, offset: i64) {
        let day = |time: i64| (time + offset).div_euclid(DAY);
        let first = self.since == 0;
        // Une horloge remise en arrière ne doit pas créer de temps de jeu.
        let elapsed = ((now - self.read).max(0) / 60) as u64;
        for (id, game) in played {
            let Some(total) = game.total else { continue };
            let gained = total.saturating_sub(self.totals.get(id).copied().unwrap_or(0));
            self.totals.insert(*id, total);
            // Personne ne joue plus longtemps que le temps écoulé : au-delà, ces heures viennent d'avant ou d'un autre PC.
            if first || gained == 0 || gained > elapsed + 5 {
                continue;
            }
            let last = game.last_played.map_or(now, |t| t as i64).clamp(self.read.min(now), now);
            *self.days.entry(day(last)).or_default().entry(*id).or_default() += gained;
        }
        if first {
            self.since = now;
        }
        self.read = now;
    }

    pub fn stats(&self, played: &HashMap<u64, Played>, achievements: Vec<Achievements>) -> Stats {
        let mut two_weeks: Vec<(u64, u64)> = played.iter().filter_map(|(id, g)| Some((*id, g.two_weeks.filter(|m| *m > 0)?))).collect();
        two_weeks.sort_by_key(|(id, minutes)| (std::cmp::Reverse(*minutes), *id));
        let days = self.days.iter().flat_map(|(day, games)| games.iter().map(|(id, minutes)| (*day, *id, *minutes))).collect();
        Stats { since: self.since, days, two_weeks, achievements, others: HashMap::new() }
    }
}

impl Stats {
    /// Les jeux affichés, sans répétition.
    pub fn ids(&self) -> Vec<u64> {
        let all = self.days.iter().map(|d| d.1).chain(self.two_weeks.iter().map(|g| g.0)).chain(self.achievements.iter().map(|a| a.id));
        let mut ids: Vec<u64> = all.collect();
        ids.sort_unstable();
        ids.dedup();
        ids
    }
}

/// Le fichier que Steam tient pour sa bibliothèque. Il ne contient que les jeux dont Steam a déjà affiché les succès.
pub fn achievements(json: &Value) -> Vec<Achievements> {
    let entries = json["mapCache"].as_array().into_iter().flatten();
    let mut list: Vec<Achievements> = entries
        .filter_map(|entry| {
            let (id, facts) = (entry[0].as_u64()?, &entry[1]);
            let (unlocked, total) = (facts["unlocked"].as_u64()?, facts["total"].as_u64()?);
            (unlocked > 0 && unlocked <= total).then_some(Achievements { id, unlocked, total })
        })
        .collect();
    // Les plus proches de la fin d'abord, les jeux terminés en dernier.
    list.sort_by(|a, b| {
        let share = |x: &Achievements| if x.unlocked == x.total { -1.0 } else { x.unlocked as f64 / x.total as f64 };
        share(b).total_cmp(&share(a)).then(a.id.cmp(&b.id))
    });
    list
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const NOON: i64 = 20_000 * DAY + DAY / 2;

    fn read(journal: &mut Journal, total: u64, last: i64, now: i64) {
        let games = HashMap::from([(1, Played { total: Some(total), two_weeks: Some(30), last_played: Some(last as u64) })]);
        journal.record(&games, now, 3600);
    }

    #[test]
    fn credits_play_time_to_the_day_played() {
        let mut journal = Journal::default();
        // Les heures d'avant la première lecture ne sont pas datées.
        read(&mut journal, 6000, NOON - DAY, NOON);
        assert!(journal.days.is_empty());
        read(&mut journal, 6090, NOON + DAY, NOON + 3 * DAY);
        read(&mut journal, 6100, NOON + 3 * DAY + 600, NOON + 3 * DAY + 900);
        // 23 h 30 en temps universel : déjà le lendemain à l'heure du PC.
        let late = 20_005 * DAY - 1800;
        read(&mut journal, 6130, late, late + 60 * 60);
        assert_eq!(journal.stats(&HashMap::new(), vec![]).days, [(20_001, 1, 90), (20_003, 1, 10), (20_005, 1, 30)]);
        // Un bond impossible vient d'un autre PC ou d'un autre compte.
        read(&mut journal, 9000, late, late + 2 * 3600);
        assert_eq!(journal.stats(&HashMap::new(), vec![]).days.len(), 3);

        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("a/temps.json");
        journal.save(&file).unwrap();
        assert_eq!(Journal::load(&file).days, journal.days);
    }

    #[test]
    fn reads_achievements_and_skips_odd_entries() {
        let json = json!({ "nVersion": 2, "mapCache": [
            [10, { "unlocked": 4, "total": 50 }], [20, { "unlocked": 9, "total": 5 }], [30, { "unlocked": 0, "total": 0 }],
            [40, { "unlocked": 12, "total": 12 }], [50, { "unlocked": 40, "total": 50 }], [1], "x"
        ] });
        assert_eq!(achievements(&json).iter().map(|a| a.id).collect::<Vec<_>>(), [50, 10, 40]);
        assert!(achievements(&json!(null)).is_empty());
    }
}
