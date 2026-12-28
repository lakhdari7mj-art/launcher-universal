//! L'îlot : une petite fenêtre transparente, au-dessus des autres, en haut au milieu de l'écran principal.
//! Elle ne prend jamais le clavier. Hors du dessin, les clics vont à ce qu'il y a derrière.

use crate::games::Game;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const LABEL: &str = "island";
/// Assez grande pour l'îlot ouvert et son rebond. Les mêmes que dans `island.css`.
const WIDTH: f64 = 500.0;
const HEIGHT: f64 = 330.0;
/// La place de la pastille au repos, pour savoir si une fenêtre passe dessous.
#[cfg_attr(not(windows), allow(dead_code))]
const PILL: (f64, f64) = (170.0, 48.0);

/// Change à chaque ouverture : la surveillance d'avant s'arrête.
#[derive(Default)]
pub struct Watch(AtomicU64);

/// Une partie de la fenêtre qui répond à la souris, en pixels de la page.
#[derive(Debug, Deserialize)]
pub struct Zone {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    radius: f64,
}

/// Ce que fait la fenêtre au premier plan.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Cover {
    Free,
    /// Elle passe sous la pastille.
    Under,
    /// Elle prend tout l'écran : un jeu, une vidéo, une présentation.
    Full,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

/// `zoomed` : agrandie par Windows. Sans barre des tâches, elle fait la taille de l'écran sans être en plein écran.
#[cfg_attr(not(windows), allow(dead_code))]
fn cover(window: Rect, screen: Rect, scale: f64, zoomed: bool) -> Cover {
    if !zoomed && window.left <= screen.left && window.top <= screen.top && window.right >= screen.right && window.bottom >= screen.bottom {
        return Cover::Full;
    }
    let middle = (screen.left + screen.right) / 2;
    let half = (PILL.0 * scale / 2.0) as i32;
    let bottom = screen.top + (PILL.1 * scale) as i32;
    let under = window.left < middle + half && window.right > middle - half && window.top < bottom && window.bottom > screen.top;
    if under { Cover::Under } else { Cover::Free }
}

/// Le jeu en cours. `since` : secondes depuis 1970.
#[derive(Debug, Serialize)]
pub struct Playing {
    name: Option<String>,
    since: Option<u64>,
}

pub fn playing(games: &[Game]) -> Option<Playing> {
    crate::ai::current(games).map(|(name, since)| Playing { name, since })
}

/// À appeler hors du fil de la fenêtre : Windows y crée la nouvelle.
pub fn open(app: &AppHandle) -> Result<(), String> {
    if app.get_webview_window(LABEL).is_some() {
        return Ok(());
    }
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("island.html".into()))
        .title("Îlot Everdock")
        .inner_size(WIDTH, HEIGHT)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .focusable(false)
        .focused(false)
        // Montrée par la page, une fois dessinée.
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    place(&window);
    let turn = app.state::<Watch>().0.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    std::thread::spawn(move || watch(&app, turn));
    Ok(())
}

pub fn close(app: &AppHandle) -> Result<(), String> {
    app.state::<Watch>().0.fetch_add(1, Ordering::SeqCst);
    app.get_webview_window(LABEL).map_or(Ok(()), |w| w.destroy().map_err(|e| e.to_string()))
}

/// Suit la fenêtre au premier plan, et l'écran s'il change de taille.
fn watch(app: &AppHandle, turn: u64) {
    const EVERY: std::time::Duration = std::time::Duration::from_millis(400);
    let mut last = None;
    let mut front = 0;
    let mut screen = None;
    while app.state::<Watch>().0.load(Ordering::SeqCst) == turn {
        let Some(window) = app.get_webview_window(LABEL) else { return };
        if let Ok(Some(monitor)) = window.primary_monitor() {
            let now = (*monitor.position(), *monitor.size(), monitor.scale_factor().to_bits());
            let (handle, cover) = foreground(&window, now.0, now.1, monitor.scale_factor());
            // Un jeu sans bord peut passer devant : l'îlot reprend sa place au changement de fenêtre.
            if screen != Some(now) || handle != front {
                place(&window);
                (screen, front) = (Some(now), handle);
            }
            if last != Some(cover) && window.emit_to(LABEL, "island-cover", cover).is_ok() {
                last = Some(cover);
            }
        }
        std::thread::sleep(EVERY);
    }
}

/// Lu par la page à son ouverture : elle a pu manquer la première annonce.
pub fn cover_now(window: &WebviewWindow) -> Cover {
    match window.primary_monitor() {
        Ok(Some(m)) => foreground(window, *m.position(), *m.size(), m.scale_factor()).1,
        _ => Cover::Free,
    }
}

type Position = tauri::PhysicalPosition<i32>;
type Size = tauri::PhysicalSize<u32>;

#[cfg(windows)]
mod system {
    use super::{cover, Cover, Position, Rect, Size, Zone, HEIGHT, WIDTH};
    use tauri::WebviewWindow;
    use windows::Win32::{
        Foundation::{HWND, RECT},
        Graphics::Gdi::{CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, SetWindowRgn, RGN_OR},
        UI::WindowsAndMessaging::{
            GetClassNameW, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId, IsZoomed, SetWindowPos, ShowWindow, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SW_HIDE, SW_SHOWNOACTIVATE,
        },
    };

    /// Le bureau et la barre des tâches ne sont pas des fenêtres ouvertes.
    const DESKTOP: [&str; 4] = ["Progman", "WorkerW", "Shell_TrayWnd", "XamlExplorerHostIslandWindow"];

    fn handle(window: &WebviewWindow) -> Option<HWND> {
        window.hwnd().ok().map(|h| HWND(h.0))
    }

    pub fn place(window: &WebviewWindow) {
        let (Some(handle), Ok(Some(monitor))) = (handle(window), window.primary_monitor()) else { return };
        let scale = monitor.scale_factor();
        let (width, height) = ((WIDTH * scale).round() as i32, (HEIGHT * scale).round() as i32);
        let x = monitor.position().x + (monitor.size().width as i32 - width) / 2;
        // SAFETY : la fenêtre appartient à l'app. Elle est placée sans être activée.
        let _ = unsafe { SetWindowPos(handle, Some(HWND_TOPMOST), x, monitor.position().y, width, height, SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS) };
    }

    /// La fenêtre au premier plan, et la place qu'elle prend.
    pub fn foreground(mine: &WebviewWindow, position: Position, size: Size, scale: f64) -> (isize, Cover) {
        // SAFETY : de simples lectures, dans des variables de cette fonction.
        unsafe {
            let front = GetForegroundWindow();
            if front.is_invalid() || Some(front) == handle(mine) {
                return (0, Cover::Free);
            }
            let mut name = [0u16; 64];
            let length = GetClassNameW(front, &mut name).max(0) as usize;
            let mut frame = RECT::default();
            if DESKTOP.contains(&String::from_utf16_lossy(&name[..length]).as_str()) || GetWindowRect(front, &mut frame).is_err() {
                return (front.0 as isize, Cover::Free);
            }
            let frame = Rect { left: frame.left, top: frame.top, right: frame.right, bottom: frame.bottom };
            let screen = Rect { left: position.x, top: position.y, right: position.x + size.width as i32, bottom: position.y + size.height as i32 };
            // Everdock sur un petit écran peut le remplir : ce n'est ni un jeu ni une vidéo.
            let mut owner = 0;
            GetWindowThreadProcessId(front, Some(&mut owner));
            let mine = owner == std::process::id();
            (front.0 as isize, cover(frame, screen, scale, mine || IsZoomed(front).as_bool()))
        }
    }

    /// Hors des zones, la fenêtre n'existe pas pour la souris.
    pub fn shape(window: &WebviewWindow, zones: &[Zone]) -> Result<(), String> {
        let handle = handle(window).ok_or("Fenêtre introuvable")?;
        let scale = window.scale_factor().map_err(|e| e.to_string())?;
        let px = |v: f64| (v * scale).round() as i32;
        // SAFETY : chaque région est rendue à Windows, sauf la dernière, que la fenêtre garde.
        unsafe {
            let all = CreateRectRgn(0, 0, 0, 0);
            for z in zones {
                let one = CreateRoundRectRgn(px(z.x), px(z.y), px(z.x + z.width) + 1, px(z.y + z.height) + 1, px(z.radius * 2.0), px(z.radius * 2.0));
                CombineRgn(Some(all), Some(all), Some(one), RGN_OR);
                let _ = DeleteObject(one.into());
            }
            if SetWindowRgn(handle, Some(all), true) == 0 {
                let _ = DeleteObject(all.into());
                return Err("Windows a refusé la forme de l’îlot".into());
            }
        }
        Ok(())
    }

    /// Sans l'activer : le jeu ou le texte en cours garde le clavier.
    pub fn show(window: &WebviewWindow, on: bool) {
        let Some(handle) = handle(window) else { return };
        // SAFETY : la fenêtre appartient à l'app.
        let _ = unsafe { ShowWindow(handle, if on { SW_SHOWNOACTIVATE } else { SW_HIDE }) };
        if on {
            place(window);
        }
    }
}
#[cfg(windows)]
use system::{foreground, place};
#[cfg(windows)]
pub use system::{shape, show};

#[cfg(not(windows))]
mod elsewhere {
    use super::*;
    pub fn place(_: &WebviewWindow) {}
    pub fn foreground(_: &WebviewWindow, _: Position, _: Size, _: f64) -> (isize, Cover) {
        (0, Cover::Free)
    }
    pub fn shape(_: &WebviewWindow, zones: &[Zone]) -> Result<(), String> {
        let sane = |z: &Zone| [z.x, z.y, z.width, z.height, z.radius].iter().all(|v| v.is_finite());
        if zones.iter().all(sane) { Ok(()) } else { Err("Forme refusée".into()) }
    }
    pub fn show(window: &WebviewWindow, on: bool) {
        let _ = if on { window.show() } else { window.hide() };
    }
}
#[cfg(not(windows))]
use elsewhere::{foreground, place};
#[cfg(not(windows))]
pub use elsewhere::{shape, show};

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = Rect { left: 0, top: 0, right: 5120, bottom: 1440 };
    const fn rect(left: i32, top: i32, right: i32, bottom: i32) -> Rect {
        Rect { left, top, right, bottom }
    }

    #[test]
    fn tells_what_the_front_window_covers() {
        // Un jeu ou une vidéo.
        assert_eq!(cover(SCREEN, SCREEN, 1.0, false), Cover::Full);
        // Agrandie, barre des tâches masquée : ses onglets restent utiles.
        assert_eq!(cover(rect(-8, -8, 5128, 1448), SCREEN, 1.0, true), Cover::Under);
        // Une fenêtre calée en haut, au milieu d'un écran large.
        assert_eq!(cover(rect(1280, 0, 3840, 1400), SCREEN, 1.0, false), Cover::Under);
        // À côté, ou plus bas.
        assert_eq!(cover(rect(0, 0, 2000, 1400), SCREEN, 1.0, false), Cover::Free);
        assert_eq!(cover(rect(1280, 60, 3840, 1400), SCREEN, 1.0, false), Cover::Free);
        // À 150 %, la pastille descend plus bas.
        assert_eq!(cover(rect(1280, 60, 3840, 1400), SCREEN, 1.5, false), Cover::Under);
    }
}
