//! Raccourcis vers des apps, des fichiers, des dossiers et des sites. L'interface ne connaît que leur numéro :
//! un chemin ne vient que de la fenêtre de choix de Windows, et une app que de la liste du menu Démarrer.

use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    App,
    File,
    Folder,
    Site,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct Shortcut {
    pub id: u64,
    pub name: String,
    pub kind: Kind,
    /// Identifiant du menu Démarrer, chemin ou adresse.
    pub target: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct App {
    /// Identifiant du menu Démarrer.
    pub id: String,
    pub name: String,
}

pub fn read(file: &Path) -> Vec<Shortcut> {
    std::fs::read(file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub fn write(file: &Path, list: &[Shortcut]) -> Result<(), String> {
    crate::wishlist::replace(file, &serde_json::to_vec(list).map_err(|e| e.to_string())?)
}

/// Le dock de l'accueil n'en montre pas plus. La même limite est dans `shortcuts.ts`.
pub const MAX: usize = 10;

/// Un raccourci déjà présent n'est pas ajouté deux fois.
pub fn add(list: &mut Vec<Shortcut>, name: String, kind: Kind, target: String) -> Result<(), String> {
    if list.iter().any(|s| s.kind == kind && s.target == target) {
        return Ok(());
    }
    if list.len() >= MAX {
        return Err(format!("Ton dock est plein : {MAX} raccourcis au plus"));
    }
    let id = list.iter().map(|s| s.id).max().unwrap_or(0) + 1;
    list.push(Shortcut { id, name, kind, target });
    Ok(())
}

/// Garde les raccourcis donnés, dans cet ordre. Les autres sont retirés.
pub fn arrange(list: Vec<Shortcut>, ids: &[u64]) -> Vec<Shortcut> {
    ids.iter().filter_map(|id| list.iter().find(|s| s.id == *id).cloned()).collect()
}

/// « youtube.com » devient « https://youtube.com/ ». Seul le web est accepté.
pub fn site(address: &str) -> Result<(String, String), String> {
    let address = address.trim();
    let full = if address.contains("://") { address.to_string() } else { format!("https://{address}") };
    let url = url::Url::parse(&full).ok().filter(|u| matches!(u.scheme(), "http" | "https"));
    let host = url.as_ref().and_then(|u| u.host_str()).filter(|h| h.contains('.') || *h == "localhost");
    match (&url, host) {
        (Some(url), Some(host)) => Ok((host.strip_prefix("www.").unwrap_or(host).to_string(), url.to_string())),
        _ => Err("Cette adresse n’est pas celle d’un site".into()),
    }
}

/// Les raccourcis de désinstallation encombrent le menu Démarrer.
#[cfg_attr(not(windows), allow(dead_code))]
fn useful(app: &App) -> bool {
    let name = app.name.to_lowercase();
    !["uninstall", "désinstaller", "désinstallation"].iter().any(|w| name.starts_with(w)) && !app.id.starts_with("http")
}

#[cfg(windows)]
pub use desktop::{apps, icon, open, pick, start};

#[cfg(windows)]
mod desktop {
    use super::{useful, App, Kind, Shortcut};
    use crate::com;
    use std::path::Path;
    use windows::{
        core::{HSTRING, PCWSTR},
        Win32::{
            Foundation::{HWND, SIZE},
            Graphics::Gdi::{DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS, HBITMAP},
            System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_INPROC_SERVER},
            UI::{
                Shell::{
                    BHID_EnumItems, FOLDERID_AppsFolder, FileOpenDialog, IEnumShellItems, IFileOpenDialog, IShellItem, IShellItemImageFactory,
                    SHCreateItemFromParsingName, SHGetKnownFolderItem, ShellExecuteExW, FOS_FORCEFILESYSTEM, FOS_NODEREFERENCELINKS, FOS_PICKFOLDERS, KF_FLAG_DEFAULT,
                    SEE_MASK_FLAG_NO_UI, SEE_MASK_NOASYNC, SHELLEXECUTEINFOW, SIGDN, SIGDN_FILESYSPATH, SIGDN_NORMALDISPLAY, SIGDN_PARENTRELATIVEPARSING, SIIGBF_ICONONLY,
                },
                WindowsAndMessaging::SW_SHOWNORMAL,
            },
        },
    };

    const ICON: i32 = 96;

    fn parsing_name(kind: Kind, target: &str) -> String {
        if kind == Kind::App { format!("shell:AppsFolder\\{target}") } else { target.into() }
    }

    fn name(item: &IShellItem, form: SIGDN) -> windows::core::Result<String> {
        // SAFETY : Windows alloue le texte, copié puis rendu.
        unsafe {
            let text = item.GetDisplayName(form)?;
            let copy = text.to_string().unwrap_or_default();
            CoTaskMemFree(Some(text.0 as *const _));
            Ok(copy)
        }
    }

    pub fn apps() -> Result<Vec<App>, String> {
        let mut list = com::shell(|| {
            let mut list = Vec::new();
            // SAFETY : l'élément n'est lu que si Windows annonce l'avoir rempli.
            unsafe {
                let folder: IShellItem = SHGetKnownFolderItem(&FOLDERID_AppsFolder, KF_FLAG_DEFAULT, None)?;
                let items: IEnumShellItems = folder.BindToHandler(None, &BHID_EnumItems)?;
                loop {
                    let mut next = [None];
                    let mut count = 0;
                    items.Next(&mut next, Some(&mut count))?;
                    let Some(item) = next[0].take().filter(|_| count == 1) else { break };
                    if let (Ok(name), Ok(id)) = (name(&item, SIGDN_NORMALDISPLAY), name(&item, SIGDN_PARENTRELATIVEPARSING)) {
                        list.push(App { id, name });
                    }
                }
            }
            Ok(list)
        })?;
        list.retain(useful);
        list.sort_by_key(|a| a.name.to_lowercase());
        list.dedup_by(|a, b| a.id == b.id);
        Ok(list)
    }

    /// L'icône en rouge, vert, bleu et opacité, précédée de sa largeur sur quatre octets.
    pub fn icon(kind: Kind, target: &str) -> Result<Vec<u8>, String> {
        let path = parsing_name(kind, target);
        com::shell(move || {
            // SAFETY : l'image rendue par Windows est lue puis supprimée.
            unsafe {
                let item: IShellItemImageFactory = SHCreateItemFromParsingName(&HSTRING::from(path), None)?;
                let image = item.GetImage(SIZE { cx: ICON, cy: ICON }, SIIGBF_ICONONLY)?;
                let pixels = pixels(image);
                let _ = DeleteObject(image.into());
                Ok(pixels)
            }
        })
    }

    unsafe fn pixels(image: HBITMAP) -> Vec<u8> {
        let mut size = BITMAP::default();
        GetObjectW(image.into(), size_of::<BITMAP>() as i32, Some(&mut size as *mut _ as *mut _));
        let (width, height) = (size.bmWidth.max(0) as usize, size.bmHeight.unsigned_abs() as usize);
        let mut info = BITMAPINFO {
            // Hauteur négative : la première ligne est celle du haut.
            bmiHeader: BITMAPINFOHEADER { biSize: size_of::<BITMAPINFOHEADER>() as u32, biWidth: width as i32, biHeight: -(height as i32), biPlanes: 1, biBitCount: 32, ..Default::default() },
            ..Default::default()
        };
        let mut data = vec![0u8; width * height * 4];
        let screen = GetDC(None);
        GetDIBits(screen, image, 0, height as u32, Some(data.as_mut_ptr() as *mut _), &mut info, DIB_RGB_COLORS);
        ReleaseDC(None, screen);
        super::straighten(&mut data);
        (width as u32).to_le_bytes().into_iter().chain(data).collect()
    }

    pub fn open(shortcut: &Shortcut) -> Result<(), String> {
        let folder = match shortcut.kind {
            // Un programme cherche souvent ses fichiers à côté de lui.
            Kind::File => Path::new(&shortcut.target).parent().map(|p| p.to_string_lossy().into_owned()),
            _ => None,
        };
        start(&parsing_name(shortcut.kind, &shortcut.target), folder).map_err(|e| format!("{} n’a pas pu s’ouvrir : {e}", shortcut.name))
    }

    /// Comme un double-clic dans l'Explorateur.
    pub fn start(target: &str, folder: Option<String>) -> Result<(), String> {
        let (target, folder) = (HSTRING::from(target), folder.map(HSTRING::from));
        com::shell(move || {
            let mut order = SHELLEXECUTEINFOW {
                cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
                // Ce fil s'arrête juste après : Windows doit avoir fini avant de rendre la main.
                // L'app affiche elle-même l'erreur : la boîte de Windows bloquerait ce fil.
                fMask: SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI,
                lpFile: PCWSTR(target.as_ptr()),
                lpDirectory: folder.as_ref().map_or(PCWSTR::null(), |f| PCWSTR(f.as_ptr())),
                nShow: SW_SHOWNORMAL.0,
                ..Default::default()
            };
            // SAFETY : les textes vivent jusqu'à la fin de l'appel.
            unsafe { ShellExecuteExW(&mut order) }
        })
    }

    /// La fenêtre de choix de Windows. `None` si la personne annule. `window` : celle de l'app, qui passe dessous.
    pub fn pick(folder: bool, window: isize) -> Result<Option<(String, String)>, String> {
        com::shell(move || {
            // SAFETY : la fenêtre de l'app existe tant que cette commande tourne.
            unsafe {
                let dialog: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
                // Un raccourci .lnk garde ses arguments s'il est pris tel quel.
                let mut options = dialog.GetOptions()? | FOS_FORCEFILESYSTEM | FOS_NODEREFERENCELINKS;
                if folder {
                    options |= FOS_PICKFOLDERS;
                }
                dialog.SetOptions(options)?;
                if dialog.Show(Some(HWND(window as *mut _))).is_err() {
                    return Ok(None);
                }
                let item = dialog.GetResult()?;
                let path = name(&item, SIGDN_FILESYSPATH)?;
                let label = Path::new(&path).file_stem().filter(|_| !folder).map(|s| s.to_string_lossy().into_owned());
                Ok(Some((label.map_or_else(|| name(&item, SIGDN_NORMALDISPLAY), Ok)?, path)))
            }
        })
    }
}

/// Windows donne bleu, vert, rouge, déjà mêlés à l'opacité. Une page web veut rouge, vert, bleu, intacts.
#[cfg_attr(not(windows), allow(dead_code))]
fn straighten(pixels: &mut [u8]) {
    // Une vieille icône sans opacité serait invisible.
    let opaque = pixels.chunks_exact(4).all(|p| p[3] == 0);
    for p in pixels.chunks_exact_mut(4) {
        p.swap(0, 2);
        if opaque {
            p[3] = 255;
        } else if p[3] > 0 {
            let alpha = u32::from(p[3]);
            for c in &mut p[..3] {
                *c = (u32::from(*c) * 255 / alpha).min(255) as u8;
            }
        }
    }
}

#[cfg(not(windows))]
mod elsewhere {
    use super::{App, Kind, Shortcut};
    const NO: &str = "Les raccourcis demandent Windows";
    pub fn apps() -> Result<Vec<App>, String> {
        Err(NO.into())
    }
    pub fn icon(_: Kind, _: &str) -> Result<Vec<u8>, String> {
        Err(NO.into())
    }
    pub fn open(_: &Shortcut) -> Result<(), String> {
        Err(NO.into())
    }
    pub fn start(_: &str, _: Option<String>) -> Result<(), String> {
        Err(NO.into())
    }
    pub fn pick(_: bool, _: isize) -> Result<Option<(String, String)>, String> {
        Err(NO.into())
    }
}
#[cfg(not(windows))]
pub use elsewhere::*;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_web_addresses() {
        assert_eq!(site(" www.youtube.com "), Ok(("youtube.com".into(), "https://www.youtube.com/".into())));
        assert_eq!(site("http://example.com/a?b=c").unwrap().1, "http://example.com/a?b=c");
        for bad in ["", "bonjour", "file:///C:/Windows/a.exe", "javascript:alert(1)", "ms-settings://sound", "C:\\a.exe"] {
            assert!(site(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn adds_once_moves_and_removes() {
        let mut list = Vec::new();
        for target in ["a", "b", "a", "c"] {
            add(&mut list, target.into(), Kind::App, target.into()).unwrap();
        }
        assert_eq!(list.iter().map(|s| s.id).collect::<Vec<_>>(), [1, 2, 3]);
        let list = arrange(list, &[3, 1, 99]);
        assert_eq!(list.iter().map(|s| s.target.as_str()).collect::<Vec<_>>(), ["c", "a"]);
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("raccourcis.json");
        write(&file, &list).unwrap();
        assert_eq!(read(&file), list);
    }

    #[test]
    fn stops_at_ten() {
        let mut list = Vec::new();
        for i in 0..MAX {
            add(&mut list, i.to_string(), Kind::App, i.to_string()).unwrap();
        }
        assert!(add(&mut list, "de trop".into(), Kind::App, "de trop".into()).is_err());
        assert!(add(&mut list, "0".into(), Kind::App, "0".into()).is_ok());
        assert_eq!(list.len(), MAX);
    }

    #[test]
    fn straightens_icon_colours() {
        let mut pixels = [10, 20, 100, 128, 0, 0, 0, 0];
        straighten(&mut pixels);
        assert_eq!(pixels, [199, 39, 19, 128, 0, 0, 0, 0]);
        let mut old = [1, 2, 3, 0];
        straighten(&mut old);
        assert_eq!(old, [3, 2, 1, 255]);
    }

    #[test]
    #[cfg(windows)]
    fn lists_apps_with_their_icons() {
        let apps = apps().unwrap();
        println!("{} apps, dont {:?}", apps.len(), &apps[..apps.len().min(12)]);
        assert!(!apps.is_empty());
        let drawn = apps.iter().take(12).filter(|a| icon(Kind::App, &a.id).is_ok_and(|i| i.len() > 4 && i[4..].iter().any(|b| *b != 0))).count();
        println!("{drawn} icônes lues sur {}", apps.len().min(12));
        assert!(drawn > 0);
        assert!(icon(Kind::Folder, "C:\\Windows").unwrap().len() > 4);
        assert!(open(&Shortcut { id: 1, name: "Rien".into(), kind: Kind::File, target: "C:\\absent\\rien.txt".into() }).is_err());
    }
}
