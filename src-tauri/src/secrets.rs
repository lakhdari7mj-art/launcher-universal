//! Accès à Gmail, gardé dans le Gestionnaire d'identification de Windows.

#[cfg(windows)]
mod vault {
    use keyring::{Entry, Error};

    /// Windows refuse plus de 2560 octets par entrée : les longs secrets sont découpés.
    const PART: usize = 2400;

    fn entry(name: &str, part: usize) -> Result<Entry, String> {
        // Le premier nom de l'app, gardé : le mot de passe Gmail et la clé Twitch sont rangés là.
        Entry::new("Desktop Launcher", &format!("{name}-{part}")).map_err(|e| e.to_string())
    }

    pub fn read(name: &str) -> Option<String> {
        let mut bytes = Vec::new();
        for part in 0.. {
            match entry(name, part).ok()?.get_secret() {
                Ok(chunk) => bytes.extend(chunk),
                Err(_) => break,
            }
        }
        String::from_utf8(bytes).ok().filter(|s| !s.is_empty())
    }

    pub fn delete(name: &str) -> Result<(), String> {
        for part in 0.. {
            match entry(name, part)?.delete_credential() {
                Ok(()) => {}
                Err(Error::NoEntry) => break,
                Err(e) => return Err(e.to_string()),
            }
        }
        Ok(())
    }

    pub fn write(name: &str, value: &str) -> Result<(), String> {
        delete(name)?;
        for (part, chunk) in value.as_bytes().chunks(PART).enumerate() {
            entry(name, part)?.set_secret(chunk).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[cfg(not(windows))]
mod vault {
    pub fn read(_: &str) -> Option<String> {
        None
    }
    pub fn delete(_: &str) -> Result<(), String> {
        Ok(())
    }
    pub fn write(_: &str, _: &str) -> Result<(), String> {
        Err("Disponible seulement sous Windows".into())
    }
}

pub use vault::{delete, read, write};

#[cfg(all(test, windows))]
mod tests {
    #[test]
    fn keeps_long_secrets() {
        let long = "é".repeat(3000);
        super::write("test", &long).unwrap();
        assert_eq!(super::read("test").as_deref(), Some(long.as_str()));
        super::write("test", "court").unwrap();
        assert_eq!(super::read("test").as_deref(), Some("court"));
        super::delete("test").unwrap();
        assert_eq!(super::read("test"), None);
    }
}
