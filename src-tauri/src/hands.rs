//! Ce que le chat fait dans la fenêtre d'une autre app : la mettre devant, y écrire, puis relire le champ.
//! À chaque étape, la bonne fenêtre doit être devant. Sinon, rien n'est écrit : ce serait dans l'app de quelqu'un d'autre.

/// Le texte réduit à ses lettres et ses chiffres : Word change les guillemets, les espaces et la première lettre.
#[cfg_attr(not(windows), allow(dead_code))]
fn bare(text: &str) -> String {
    text.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

/// Le texte est-il arrivé à la fin du champ ? `None` : le champ ne se laisse pas lire. `before` et `after` : la fin du champ.
#[cfg_attr(not(windows), allow(dead_code))]
fn arrived(before: Option<&str>, after: Option<&str>, text: &str, replace: bool) -> Option<bool> {
    let (after, wanted) = (after?, bare(text));
    if wanted.is_empty() {
        // Un texte sans lettre, comme « :) ».
        return Some(after.trim_end().ends_with(text.trim()) && before != Some(after));
    }
    let now = bare(after);
    Some(if replace { now == wanted } else { now.ends_with(&wanted) && before != Some(after) })
}

/// Ce qui sépare le nouveau texte de ce qui est déjà écrit.
#[cfg_attr(not(windows), allow(dead_code))]
fn joint(before: Option<&str>, several_lines: bool) -> &'static str {
    // Un éditeur de texte compte la fin de sa dernière ligne comme un caractère.
    let before = before.unwrap_or_default();
    let before = before.strip_suffix("\r\n").or_else(|| before.strip_suffix(['\r', '\n'])).unwrap_or(before);
    match before.chars().last() {
        None => "",
        Some(c) if c.is_whitespace() || c == '\u{7}' => "",
        Some(_) if several_lines => "\n",
        Some(_) => " ",
    }
}

#[cfg(windows)]
pub use win::{front, has_point, write};

#[cfg(windows)]
mod win {
    use super::{arrived, joint};
    use std::time::{Duration, Instant};
    use windows::{
        Win32::{
            Foundation::{HWND, POINT},
            System::{
                Com::{CoCreateInstance, CLSCTX_INPROC_SERVER},
                Threading::{AttachThreadInput, GetCurrentThreadId},
            },
            UI::{
                Accessibility::{
                    CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationTextPattern, IUIAutomationValuePattern, TextPatternRangeEndpoint_End, TextPatternRangeEndpoint_Start,
                    TextUnit_Character, UIA_ComboBoxControlTypeId, UIA_DocumentControlTypeId, UIA_EditControlTypeId, UIA_TextPatternId, UIA_ValuePatternId,
                },
                Input::KeyboardAndMouse::{SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, VIRTUAL_KEY, VK_A, VK_CONTROL, VK_END, VK_RETURN},
                WindowsAndMessaging::{
                    BringWindowToTop, GetAncestor, GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId, IsIconic, SetForegroundWindow, ShowWindow, WindowFromPoint, GA_ROOT, GA_ROOTOWNER, SW_RESTORE,
                },
            },
        },
    };

    /// Assez pour retrouver un texte à la fin d'un long document sans le lire en entier.
    const TAIL: i32 = 300;
    const PIECE: usize = 40;

    fn window(hwnd: isize) -> HWND {
        HWND(hwnd as *mut _)
    }

    /// La fenêtre, ou une boîte de dialogue ouverte par elle.
    fn belongs(other: HWND, hwnd: isize) -> bool {
        // SAFETY : Windows accepte une fenêtre disparue, et ne rend alors rien.
        other == window(hwnd) || unsafe { GetAncestor(other, GA_ROOTOWNER) == window(hwnd) || GetAncestor(other, GA_ROOT) == window(hwnd) }
    }

    fn in_front(hwnd: isize) -> bool {
        // SAFETY : lecture seule. Une fenêtre réduite peut garder le clavier : on n'y verrait rien.
        let (front, reduced) = unsafe { (GetForegroundWindow(), IsIconic(window(hwnd)).as_bool()) };
        !reduced && belongs(front, hwnd)
    }

    pub fn front(hwnd: isize) -> Result<String, String> {
        let target = window(hwnd);
        // SAFETY : la fenêtre vient de la liste de l'app. Les deux fils ne restent liés que le temps du changement.
        unsafe {
            // Une fenêtre agrandie doit le rester : seule une fenêtre réduite est rouverte.
            if IsIconic(target).as_bool() {
                let _ = ShowWindow(target, SW_RESTORE);
            }
            if !in_front(hwnd) {
                let _ = SetForegroundWindow(target);
            }
            if !settled(hwnd, Duration::from_millis(400)) {
                let (mine, theirs) = (GetCurrentThreadId(), GetWindowThreadProcessId(GetForegroundWindow(), None));
                let linked = theirs != 0 && theirs != mine && AttachThreadInput(mine, theirs, true).as_bool();
                let _ = BringWindowToTop(target);
                let _ = SetForegroundWindow(target);
                if linked {
                    let _ = AttachThreadInput(mine, theirs, false);
                }
            }
        }
        if !settled(hwnd, Duration::from_millis(1200)) {
            return Err("Windows n’a pas laissé cette fenêtre passer devant. Clique une fois dessus, puis redemande-moi.".into());
        }
        let mut title = [0u16; 512];
        // SAFETY : `title` a la taille que Windows reçoit.
        let length = unsafe { GetWindowTextW(GetForegroundWindow(), &mut title) };
        Ok(String::from_utf16_lossy(&title[..length.max(0) as usize]).trim().to_string())
    }

    fn settled(hwnd: isize, patience: Duration) -> bool {
        let end = Instant::now() + patience;
        while !in_front(hwnd) {
            if Instant::now() > end {
                return false;
            }
            std::thread::sleep(Duration::from_millis(40));
        }
        true
    }

    pub fn has_point(hwnd: isize, x: i32, y: i32) -> bool {
        // SAFETY : lecture seule.
        in_front(hwnd) && belongs(unsafe { WindowFromPoint(POINT { x, y }) }, hwnd)
    }

    fn key(vk: VIRTUAL_KEY, scan: u16, flags: KEYBD_EVENT_FLAGS) -> INPUT {
        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0 } } }
    }
    fn press(vk: VIRTUAL_KEY) -> [INPUT; 2] {
        let extended = if vk == VK_END { KEYEVENTF_EXTENDEDKEY } else { KEYBD_EVENT_FLAGS(0) };
        [key(vk, 0, extended), key(vk, 0, extended | KEYEVENTF_KEYUP)]
    }
    fn with_control(vk: VIRTUAL_KEY) -> Vec<INPUT> {
        let [down, up] = press(vk);
        vec![key(VK_CONTROL, 0, KEYBD_EVENT_FLAGS(0)), down, up, key(VK_CONTROL, 0, KEYEVENTF_KEYUP)]
    }

    /// Envoie des touches, seulement si la bonne fenêtre est encore devant.
    fn send(hwnd: isize, keys: &[INPUT]) -> Result<(), String> {
        if !in_front(hwnd) {
            return Err("Une autre fenêtre est passée devant pendant que j’écrivais. Je me suis arrêté.".into());
        }
        // SAFETY : la taille donnée est celle d'un élément.
        let sent = unsafe { SendInput(keys, size_of::<INPUT>() as i32) };
        if sent as usize == keys.len() { Ok(()) } else { Err("Windows a refusé la saisie. Cette app tourne peut-être en administrateur.".into()) }
    }

    fn spell(text: &str) -> Vec<Vec<INPUT>> {
        let letters: Vec<char> = text.replace("\r\n", "\n").chars().collect();
        let one = |c: &char| -> Vec<INPUT> {
            if *c == '\n' {
                return press(VK_RETURN).to_vec();
            }
            c.encode_utf16(&mut [0; 2]).iter().flat_map(|&unit| [key(VIRTUAL_KEY(0), unit, KEYEVENTF_UNICODE), key(VIRTUAL_KEY(0), unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP)]).collect()
        };
        letters.chunks(PIECE).map(|piece| piece.iter().flat_map(one).collect()).collect()
    }

    /// Le champ actif : comment le relire, et s'il s'étend sur plusieurs lignes.
    struct Field {
        element: IUIAutomationElement,
        several_lines: bool,
    }

    impl Field {
        fn focused(uia: &IUIAutomation) -> Result<Self, String> {
            // SAFETY : appels ordinaires sur le fil préparé par `com`.
            unsafe {
                let element = uia.GetFocusedElement().map_err(|_| "Aucun champ n’est actif dans cette fenêtre.".to_string())?;
                if element.CurrentIsPassword().is_ok_and(|p| p.as_bool()) {
                    return Err("C’est un champ de mot de passe : je n’y écris jamais.".into());
                }
                let kind = element.CurrentControlType().unwrap_or_default();
                let value = element.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId).ok();
                let locked = value.as_ref().and_then(|v| v.CurrentIsReadOnly().ok()).map(|r| r.as_bool());
                let readable = element.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId).is_ok();
                let field = kind == UIA_EditControlTypeId || kind == UIA_DocumentControlTypeId || kind == UIA_ComboBoxControlTypeId || locked == Some(false) || (locked.is_none() && readable);
                if !field || locked == Some(true) {
                    return Err("Cet endroit n’est pas un champ où écrire.".into());
                }
                Ok(Field { several_lines: kind == UIA_DocumentControlTypeId, element })
            }
        }

        /// Les derniers caractères du champ.
        fn tail(&self) -> Option<String> {
            // SAFETY : comme ci-dessus.
            unsafe {
                if let Ok(pattern) = self.element.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId) {
                    let read = || -> windows::core::Result<String> {
                        let whole = pattern.DocumentRange()?;
                        let end = whole.Clone()?;
                        end.MoveEndpointByRange(TextPatternRangeEndpoint_Start, &whole, TextPatternRangeEndpoint_End)?;
                        end.MoveEndpointByUnit(TextPatternRangeEndpoint_Start, TextUnit_Character, -TAIL)?;
                        Ok(end.GetText(TAIL * 2)?.to_string())
                    };
                    if let Ok(text) = read() {
                        return Some(text);
                    }
                }
                let value = self.element.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId).ok()?.CurrentValue().ok()?.to_string();
                let skip = value.chars().count().saturating_sub(TAIL as usize);
                Some(value.chars().skip(skip).collect())
            }
        }
    }

    /// Écrit à la fin du champ actif, ou remplace son texte. Rend ce que la relecture a montré : `None` quand le champ ne se laisse pas lire.
    pub fn write(hwnd: isize, text: String, replace: bool, enter: bool) -> Result<Option<bool>, String> {
        crate::com::media(move || Ok(type_it(hwnd, &text, replace, enter)))?
    }

    fn type_it(hwnd: isize, text: &str, replace: bool, enter: bool) -> Result<Option<bool>, String> {
        if !in_front(hwnd) {
            return Err("La fenêtre n’est plus devant.".into());
        }
        // SAFETY : le fil est préparé par `com`.
        let uia: IUIAutomation = unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }.map_err(|e| e.message().to_string())?;
        let field = Field::focused(&uia)?;
        let before = field.tail();
        send(hwnd, &with_control(if replace { VK_A } else { VK_END }))?;
        std::thread::sleep(Duration::from_millis(120));
        // Dans un champ d'une ligne, la touche Entrée validerait.
        let text = if field.several_lines { text.to_string() } else { text.split_whitespace().collect::<Vec<_>>().join(" ") };
        let whole = if replace { text.clone() } else { format!("{}{text}", joint(before.as_deref(), field.several_lines)) };
        for piece in spell(&whole) {
            send(hwnd, &piece)?;
            std::thread::sleep(Duration::from_millis(25));
        }
        // Seule la fin d'un long texte se relit.
        let last: String = text.chars().skip(text.chars().count().saturating_sub(TAIL as usize / 2)).collect();
        let whole_seen = replace && text.chars().count() <= TAIL as usize / 2;
        let end = Instant::now() + Duration::from_secs(3);
        let seen = loop {
            let seen = arrived(before.as_deref(), field.tail().as_deref(), &last, whole_seen);
            if seen != Some(false) || Instant::now() > end {
                break seen;
            }
            std::thread::sleep(Duration::from_millis(150));
        };
        // Un texte mal arrivé ne doit pas partir.
        if enter && seen != Some(false) {
            send(hwnd, &press(VK_RETURN))?;
        }
        Ok(seen)
    }
}

#[cfg(not(windows))]
mod other {
    const NO: &str = "Cette action ne marche que sur Windows.";
    pub fn front(_: isize) -> Result<String, String> {
        Err(NO.into())
    }
    pub fn has_point(_: isize, _: i32, _: i32) -> bool {
        false
    }
    pub fn write(_: isize, _: String, _: bool, _: bool) -> Result<Option<bool>, String> {
        Err(NO.into())
    }
}
#[cfg(not(windows))]
pub use other::{front, has_point, write};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_if_the_text_has_arrived() {
        // Word a mis une majuscule, de vrais guillemets et une fin de paragraphe.
        assert_eq!(arrived(Some("Avant.\r"), Some("Avant.\rIl dit « oui ».\r"), "il dit \"oui\".", false), Some(true));
        assert_eq!(arrived(Some("Avant."), Some("Avant."), "bonjour", false), Some(false));
        // Le texte était déjà là, et rien n'a bougé.
        assert_eq!(arrived(Some("bonjour"), Some("bonjour"), "bonjour", false), Some(false));
        assert_eq!(arrived(Some("vieux"), Some("vieux bonjour"), "bonjour", true), Some(false));
        assert_eq!(arrived(Some("vieux"), Some("bonjour"), "bonjour", true), Some(true));
        assert_eq!(arrived(None, None, "bonjour", false), None);
        assert_eq!(arrived(Some(""), Some(":)"), ":)", false), Some(true));
    }

    #[test]
    fn never_glues_the_text_to_what_is_there() {
        assert_eq!(joint(None, true), "");
        assert_eq!(joint(Some("\r"), true), "");
        assert_eq!(joint(Some("Une phrase.\r"), true), "\n");
        assert_eq!(joint(Some("Une phrase.\r\r"), true), "");
        assert_eq!(joint(Some("recherche"), false), " ");
        assert_eq!(joint(Some("recherche "), false), "");
    }

    /// Le vrai Windows-MCP dans un vrai Bloc-notes. Seulement sur la machine de test : il ouvre une fenêtre et y écrit.
    #[cfg(windows)]
    #[test]
    #[ignore = "ouvre une fenêtre et écrit dedans"]
    fn writes_in_a_real_window() {
        if std::env::var_os("GITHUB_ACTIONS").is_none() {
            return;
        }
        let file = std::env::temp_dir().join("essai-everdock.txt");
        std::fs::write(&file, "Une ligne.").unwrap();
        let mut notepad = std::process::Command::new("notepad.exe").arg(&file).spawn().unwrap();
        std::thread::sleep(std::time::Duration::from_secs(4));
        let window = crate::skills::list_windows(0).into_iter().find(|w| w.title.contains("essai-everdock")).expect("le Bloc-notes est ouvert");
        let title = front(window.hwnd).unwrap();
        let cfg = crate::mcp::McpServerConfig { id: "w".into(), name: "Windows-MCP".into(), command: "uvx".into(), args: ["windows-mcp", "serve", "--transport", "stdio"].map(String::from).to_vec(), enabled: true };
        let snapshot = || {
            let start = std::time::Instant::now();
            let text = crate::mcp::call_tool(&cfg, "Snapshot", serde_json::json!({ "use_vision": false, "use_ui_tree": true })).unwrap();
            println!("Snapshot : {:?}, {} caractères", start.elapsed(), text.len());
            text
        };
        // Le premier lancement télécharge le serveur.
        snapshot();
        front(window.hwnd).unwrap();
        let text = snapshot();
        println!("Titre : {title}\n{text}");
        assert!(text.contains(&format!("window \"{title}\"")), "la fenêtre a sa ligne");
        let line = text.lines().find(|l| l.contains(") document \"") || l.contains(") edit \"") || l.contains(") text editor \"")).expect("un champ");
        let (x, y) = line.split_once('(').unwrap().1.split_once(')').unwrap().0.split_once(',').unwrap();
        let (x, y): (i32, i32) = (x.parse().unwrap(), y.parse().unwrap());
        assert!(has_point(window.hwnd, x, y));
        println!("{}", crate::mcp::call_tool(&cfg, "Click", serde_json::json!({ "loc": [x, y], "button": "left", "clicks": 1 })).unwrap());
        assert_eq!(write(window.hwnd, "Écrit à la « suite », l’été : 1 + 1 = 2.\nEt une autre ligne.".into(), false, false), Ok(Some(true)));
        assert_eq!(write(window.hwnd, "Tout est remplacé.".into(), true, false), Ok(Some(true)));
        println!("{}", crate::mcp::call_tool(&cfg, "Shortcut", serde_json::json!({ "shortcut": "ctrl+s" })).unwrap());
        std::thread::sleep(std::time::Duration::from_secs(1));
        assert_eq!(std::fs::read_to_string(&file).unwrap().trim_start_matches('\u{feff}'), "Tout est remplacé.");
        // Une autre fenêtre passe devant : plus rien ne s'écrit.
        crate::skills::control_window(window.hwnd, "minimize").unwrap();
        std::thread::sleep(std::time::Duration::from_secs(1));
        assert!(write(window.hwnd, "perdu".into(), false, false).is_err());
        crate::mcp::keep_only(&[]);
        let _ = notepad.kill();
    }
}
