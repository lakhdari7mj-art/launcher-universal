//! Les jeux que la personne a déjà, installés ou non : on ne les lui propose nulle part.

use crate::details::plain;
use crate::games::Game;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::Path;

/// Un jeu que la personne a marqué « Je l'ai déjà ».
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct Mark {
    /// Numéro Steam, s'il est connu.
    pub id: Option<u64>,
    pub name: String,
}

pub fn marks(file: &Path) -> Vec<Mark> {
    std::fs::read(file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub fn mark(file: &Path, mark: Mark, owned: bool) -> Result<(), String> {
    let mut list = marks(file);
    list.retain(|m| plain(&m.name) != plain(&mark.name));
    if owned {
        list.push(mark);
    }
    crate::wishlist::replace(file, &serde_json::to_vec(&list).map_err(|e| e.to_string())?)
}

#[derive(Default)]
pub struct Known {
    ids: HashSet<u64>,
    /// Noms simplifiés, pour reconnaître un jeu d'un autre magasin.
    names: HashSet<String>,
}

impl Known {
    pub fn new(installed: &[Game], steam: impl IntoIterator<Item = u64>, names: &[String], marks: &[Mark]) -> Self {
        let own = installed.iter().filter_map(|g| g.id.strip_prefix("steam:")?.parse().ok());
        Self {
            ids: steam.into_iter().chain(own).chain(marks.iter().filter_map(|m| m.id)).collect(),
            names: installed.iter().map(|g| &g.name).chain(names).chain(marks.iter().map(|m| &m.name)).map(|n| plain(n)).filter(|n| !n.is_empty()).collect(),
        }
    }

    pub fn has(&self, id: Option<u64>, name: &str) -> bool {
        id.is_some_and(|id| self.ids.contains(&id)) || self.names.contains(&plain(name))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remembers_what_is_owned() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("possedes.json");
        mark(&file, Mark { id: Some(5), name: "Brume Haute".into() }, true).unwrap();
        mark(&file, Mark { id: None, name: "Bocal".into() }, true).unwrap();
        mark(&file, Mark { id: None, name: "brume haute™".into() }, true).unwrap();
        assert_eq!(marks(&file).len(), 2);
        let known = Known::new(&[], [1203620], &["Orbite Neuf".into()], &marks(&file));
        assert!(known.has(Some(1203620), "?") && known.has(None, "ORBITE NEUF") && known.has(Some(9), "Bocal"));
        assert!(!known.has(Some(9), "Autre") && !known.has(None, "™"));
        mark(&file, Mark { id: None, name: "Bocal".into() }, false).unwrap();
        assert_eq!(marks(&file).len(), 1);
    }
}
