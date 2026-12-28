//! Les fonctions du bureau Windows veulent leur propre fil, préparé pour elles.

use std::sync::Once;
use windows::Win32::System::Com::{CoIncrementMTAUsage, CoInitializeEx, CoUninitialize, COINIT, COINIT_APARTMENTTHREADED, COINIT_MULTITHREADED};

/// `windows` garde pour toujours l'accès aux fonctions déjà utilisées (radios, musique).
/// Sans cette réserve, Windows les décharge à la fin du dernier fil, et l'appel suivant ferme l'app.
fn keep_loaded() {
    static ONCE: Once = Once::new();
    // SAFETY : un simple compteur, jamais rendu : il vaut pour toute la vie de l'app.
    ONCE.call_once(|| drop(unsafe { CoIncrementMTAUsage() }));
}

fn on_thread<T: Send + 'static>(model: COINIT, work: impl FnOnce() -> windows::core::Result<T> + Send + 'static) -> Result<T, String> {
    keep_loaded();
    std::thread::spawn(move || {
        // SAFETY : chaque préparation réussie est rendue sur le même fil, après la fin du travail.
        unsafe { CoInitializeEx(None, model).ok()? };
        let result = work();
        unsafe { CoUninitialize() };
        result
    })
    .join()
    .map_err(|_| "Windows n'a pas répondu".to_string())?
    .map_err(|e| e.message().to_string())
}

/// Pour l'Explorateur : icônes, lancement, choix d'un fichier.
pub fn shell<T: Send + 'static>(work: impl FnOnce() -> windows::core::Result<T> + Send + 'static) -> Result<T, String> {
    on_thread(COINIT_APARTMENTTHREADED, work)
}

/// Pour le son et la musique en cours.
pub fn media<T: Send + 'static>(work: impl FnOnce() -> windows::core::Result<T> + Send + 'static) -> Result<T, String> {
    on_thread(COINIT_MULTITHREADED, work)
}
