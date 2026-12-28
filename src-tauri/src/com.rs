//! Les fonctions du bureau Windows veulent leur propre fil, préparé pour elles.

use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT, COINIT_APARTMENTTHREADED, COINIT_MULTITHREADED};

fn on_thread<T: Send + 'static>(model: COINIT, work: impl FnOnce() -> windows::core::Result<T> + Send + 'static) -> Result<T, String> {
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
