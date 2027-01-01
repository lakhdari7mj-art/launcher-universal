//! Les fichiers gardés de côté dans l'îlot. L'app ne retient que leur place sur le disque : rien n'est copié ni déplacé.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Au-delà, les plus anciens sortent de la liste. Les fichiers, eux, ne bougent pas.
const MOST: usize = 12;

#[derive(Default)]
pub struct Shelf(Mutex<Vec<PathBuf>>);

#[derive(Debug, PartialEq, Serialize)]
pub struct Kept {
    name: String,
    folder: bool,
}

fn add(kept: &mut Vec<PathBuf>, new: Vec<PathBuf>) {
    for path in new.into_iter().filter(|p| p.is_absolute() && p.exists()) {
        kept.retain(|p| *p != path);
        kept.push(path);
    }
    kept.drain(..kept.len().saturating_sub(MOST));
}

fn show(kept: &[PathBuf]) -> Vec<Kept> {
    let name = |p: &Path| p.file_name().map_or_else(|| p.display().to_string(), |n| n.to_string_lossy().into_owned());
    kept.iter().map(|p| Kept { name: name(p), folder: p.is_dir() }).collect()
}

impl Shelf {
    pub fn add(&self, new: Vec<PathBuf>) -> Result<Vec<Kept>, String> {
        let mut kept = self.0.lock().map_err(|e| e.to_string())?;
        add(&mut kept, new);
        Ok(show(&kept))
    }

    /// Ceux qui existent encore.
    pub fn list(&self) -> Result<Vec<Kept>, String> {
        let mut kept = self.0.lock().map_err(|e| e.to_string())?;
        kept.retain(|p| p.exists());
        Ok(show(&kept))
    }

    /// Sort un fichier de la liste, ou tous. Le fichier reste sur le disque.
    pub fn forget(&self, place: Option<usize>) -> Result<(), String> {
        let mut kept = self.0.lock().map_err(|e| e.to_string())?;
        match place {
            Some(n) if n < kept.len() => drop(kept.remove(n)),
            Some(_) => {}
            None => kept.clear(),
        }
        Ok(())
    }

    /// `place` : un seul fichier, sinon tous.
    pub fn paths(&self, place: Option<usize>) -> Result<Vec<PathBuf>, String> {
        let kept = self.0.lock().map_err(|e| e.to_string())?;
        let chosen: Vec<PathBuf> = kept.iter().enumerate().filter(|(i, p)| place.is_none_or(|n| n == *i) && p.exists()).map(|(_, p)| p.clone()).collect();
        if chosen.is_empty() { Err("Ce fichier n’est plus là".into()) } else { Ok(chosen) }
    }
}

/// Sort les fichiers de l'îlot avec la souris, bouton enfoncé. Une copie : l'original reste où il est.
/// À appeler sur le fil de la fenêtre. Rend la main au lâcher, vrai si les fichiers ont été déposés.
#[cfg(windows)]
pub fn drag_out(window: &tauri::WebviewWindow, paths: &[PathBuf]) -> Result<bool, String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::System::Com::IDataObject;
    use windows::Win32::System::Ole::{DROPEFFECT_COPY, DROPEFFECT_NONE};
    use windows::Win32::UI::Shell::{BHID_DataObject, Common::ITEMIDLIST, ILCreateFromPathW, ILFree, IShellItemArray, SHCreateShellItemArrayFromIDLists, SHDoDragDrop};
    let handle = window.hwnd().map_err(|e| e.to_string())?;
    let handle = windows::Win32::Foundation::HWND(handle.0 as *mut _);
    // SAFETY : chaque adresse de fichier est rendue après la création de la liste, qui en garde une copie.
    unsafe {
        let ids: Vec<*const ITEMIDLIST> = paths
            .iter()
            .map(|p| {
                let wide: Vec<u16> = p.as_os_str().encode_wide().chain([0]).collect();
                ILCreateFromPathW(PCWSTR(wide.as_ptr())) as *const ITEMIDLIST
            })
            .filter(|id| !id.is_null())
            .collect();
        let list: windows::core::Result<IShellItemArray> = SHCreateShellItemArrayFromIDLists(&ids);
        ids.iter().for_each(|id| ILFree(Some(*id)));
        let work = || -> windows::core::Result<bool> {
            let data: IDataObject = list?.BindToHandler(None, &BHID_DataObject)?;
            Ok(SHDoDragDrop(Some(handle), &data, None, DROPEFFECT_COPY)? != DROPEFFECT_NONE)
        };
        work().map_err(|e| e.message().to_string())
    }
}

#[cfg(not(windows))]
pub fn drag_out(_: &tauri::WebviewWindow, _: &[PathBuf]) -> Result<bool, String> {
    Err("Windows requis".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_places_only_once_and_forgets_missing_files() {
        let folder = tempfile::tempdir().unwrap();
        let file = |name: &str| {
            let path = folder.path().join(name);
            std::fs::write(&path, "a").unwrap();
            path
        };
        let shelf = Shelf::default();
        let (a, b) = (file("a.txt"), file("b.txt"));
        shelf.add(vec![a.clone(), b.clone(), "relatif.txt".into(), folder.path().join("absent")]).unwrap();
        assert_eq!(shelf.add(vec![a.clone(), folder.path().into()]).unwrap().iter().map(|k| k.folder).collect::<Vec<_>>(), [false, false, true]);
        assert_eq!(shelf.paths(Some(1)).unwrap(), [a.clone()]);
        std::fs::remove_file(&b).unwrap();
        assert_eq!(shelf.list().unwrap()[0].name, "a.txt");
        shelf.add((0..20).map(|i| file(&format!("{i}"))).collect()).unwrap();
        assert_eq!(shelf.paths(None).unwrap().len(), MOST);
        shelf.forget(Some(0)).unwrap();
        assert_eq!(shelf.paths(None).unwrap().len(), MOST - 1);
        shelf.forget(None).unwrap();
        assert!(shelf.paths(None).is_err());
        assert!(a.exists());
    }
}
