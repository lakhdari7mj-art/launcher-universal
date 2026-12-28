import DOMPurify from "dompurify";

/** Un lien de mail ouvert dans le navigateur. Une adresse mail ouvre un nouveau message dans Gmail. */
export function mailLink(href: string): string | null {
  if (/^https?:\/\//i.test(href)) return href;
  const address = /^mailto:([^?]+)/i.exec(href)?.[1];
  return address ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(decodeURIComponent(address))}` : null;
}

/** Découpe un texte pour rendre ses adresses web cliquables. */
export function splitLinks(text: string): { text: string; link: boolean }[] {
  return text
    .split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'’»])/i)
    .map((part, i) => ({ text: part, link: i % 2 === 1 }))
    .filter((part) => part.text);
}

const REMOTE = /^\s*(https?:)?\/\//i;
const REMOTE_CSS = /url\(\s*["']?\s*(https?:)?\/\//i;

/** Garde la place d'une image bloquée. */
const EMPTY = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

/**
 * Prépare un mail pour un cadre isolé. La protection vient d'abord du cadre, sans script,
 * et de sa politique de sécurité ; le nettoyage retire ce qui n'a rien à y faire.
 */
export function mailDocument(html: string, images: boolean): { document: string; blocked: boolean } {
  const page = DOMPurify.sanitize(html, {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    FORBID_TAGS: ["form", "input", "button", "textarea", "select", "option", "link", "meta", "base", "title", "svg", "math", "audio", "video", "source", "dialog"],
    FORBID_ATTR: ["srcset", "ping", "autofocus", "tabindex"],
  }) as HTMLElement;

  let blocked = [...page.querySelectorAll("style")].some((style) => REMOTE_CSS.test(style.textContent ?? ""));
  for (const image of page.querySelectorAll("img")) {
    if (!REMOTE.test(image.getAttribute("src") ?? "")) continue;
    // Une image d'un pixel ne sert qu'à savoir si le mail a été ouvert.
    if (Number(image.getAttribute("width") ?? 9) <= 1 && Number(image.getAttribute("height") ?? 9) <= 1) image.remove();
    else {
      blocked = true;
      if (images) continue;
      const alt = image.getAttribute("alt")?.trim();
      if (alt) image.replaceWith(alt);
      else image.src = EMPTY;
    }
  }
  blocked ||= [...page.querySelectorAll("[background], [style]")].some(
    (e) => REMOTE.test(e.getAttribute("background") ?? "") || REMOTE_CSS.test(e.getAttribute("style") ?? ""),
  );

  const head = page.querySelector("head")!;
  head.insertAdjacentHTML(
    "afterbegin",
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:${images ? " https:; upgrade-insecure-requests" : ""}">
<meta name="referrer" content="no-referrer">
<style>
:root { color-scheme: light; background: #fff; }
body { margin: 0; padding: 20px; color: #1c2529; font: 16px/1.5 "Segoe UI", system-ui, sans-serif; overflow-wrap: break-word; }
img { max-width: 100%; }
a { color: #0b57d0; }
</style>`,
  );
  // En dernier, pour l'emporter sur le mail : la hauteur suit le contenu.
  head.insertAdjacentHTML("beforeend", "<style>html, body { height: auto !important; min-height: 0 !important; } html { overflow-y: hidden !important; } body { overflow: visible !important; }</style>");
  return { document: `<!doctype html>${page.outerHTML}`, blocked: blocked && !images };
}

/** Le site où un mail s'ouvre. */
export const mailSite = (link: string): "Gmail" | "Outlook" => (link.startsWith("https://outlook.") ? "Outlook" : "Gmail");
