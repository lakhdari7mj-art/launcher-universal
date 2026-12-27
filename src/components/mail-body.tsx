import { ImageOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { mailDocument, mailLink, splitLinks } from "@/lib/mail-html";
import { openMailLink, type Mail } from "@/lib/mails";

const MAX_HEIGHT = 20_000;

/** Le mail tel que l'expéditeur l'a dessiné, dans un cadre isolé où aucun script ne tourne. */
function MailFrame({ html, onHover }: { html: string; onHover: (link: string | null) => void }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const frame = ref.current!;
    let stop = () => {};
    const start = () => {
      stop();
      const page = frame.contentDocument;
      if (!page?.body) return;
      const measure = () => setHeight(Math.min(MAX_HEIGHT, Math.ceil(page.documentElement.getBoundingClientRect().height)));
      let width = 0;
      const fit = () => {
        // Un mail plus large que le cadre est réduit, plutôt que coupé.
        page.body.style.zoom = "1";
        const wide = page.documentElement.scrollWidth;
        if (wide > frame.clientWidth) page.body.style.zoom = String(Math.max(0.5, frame.clientWidth / wide));
        measure();
      };
      const observer = new ResizeObserver(() => {
        if (frame.clientWidth !== width) {
          width = frame.clientWidth;
          fit();
        } else measure();
      });
      observer.observe(page.documentElement);
      observer.observe(frame);
      const linkOf = (e: Event) => {
        const href = (e.target as Element | null)?.closest?.("a, area")?.getAttribute("href");
        return href ? mailLink(href) : null;
      };
      const open = (e: Event) => {
        if (!(e.target as Element | null)?.closest?.("a, area")) return;
        e.preventDefault();
        const link = linkOf(e);
        if (link) openMailLink(link);
      };
      const hover = (e: Event) => onHover(linkOf(e));
      const leave = () => onHover(null);
      page.addEventListener("click", open);
      page.addEventListener("auxclick", open);
      page.addEventListener("mouseover", hover);
      page.addEventListener("focusin", hover);
      page.addEventListener("focusout", leave);
      page.documentElement.addEventListener("mouseleave", leave);
      page.addEventListener("load", fit, true);
      stop = () => observer.disconnect();
    };
    frame.addEventListener("load", start);
    if (frame.contentDocument?.readyState === "complete") start();
    return () => {
      frame.removeEventListener("load", start);
      stop();
      onHover(null);
    };
  }, [html, onHover]);

  return (
    <iframe
      ref={ref}
      title="Contenu du mail"
      // Sans « allow-scripts » : l'app peut mesurer le mail, le mail ne peut rien exécuter.
      sandbox="allow-same-origin"
      referrerPolicy="no-referrer"
      srcDoc={html}
      className="block w-full shrink-0 rounded-lg bg-white scheme-light transition-opacity duration-250 ease-out"
      style={{ height: height || 320, opacity: height ? 1 : 0 }}
    />
  );
}

export function MailBody({ mail }: { mail: Mail }) {
  const [images, setImages] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const page = useMemo(() => (mail.html ? mailDocument(mail.html, images) : null), [mail.html, images]);

  return (
    <>
      {page?.blocked && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
          <ImageOff className="size-4.5 shrink-0" />
          <p className="min-w-0 flex-1">Images bloquées : les afficher peut prévenir l’expéditeur que tu as ouvert ce mail.</p>
          <Button variant="secondary" onClick={() => setImages(true)}>Afficher les images</Button>
        </div>
      )}
      {page ? (
        <MailFrame html={page.document} onHover={setHovered} />
      ) : (
        <p className="max-w-[68ch] text-[17px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">
          {mail.body
            ? splitLinks(mail.body).map((part, i) =>
                part.link ? (
                  <a
                    key={i}
                    href={part.text}
                    className="rounded-sm text-ring underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                    onClick={(e) => {
                      e.preventDefault();
                      openMailLink(part.text);
                    }}
                  >
                    {part.text}
                  </a>
                ) : (
                  part.text
                ),
              )
            : "Ce mail ne contient pas de texte."}
        </p>
      )}
      {hovered && (
        <p className="pointer-events-none fixed bottom-3 left-3 z-50 max-w-[min(90vw,720px)] truncate rounded-md bg-popover px-3 py-1.5 text-sm shadow-lg">{hovered}</p>
      )}
    </>
  );
}
