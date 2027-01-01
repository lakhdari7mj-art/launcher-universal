import { invoke, isTauri } from "@tauri-apps/api/core";
import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";

import { MailReader } from "@/components/mail-reader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { formatFullDate } from "@/lib/format";
import type { Mail, MailState } from "@/lib/mails";
import type { Entry } from "@/lib/purchases";

/** Le mail d'un colis, par-dessus la page. Un mail trop vieux pour la boîte affichée est relu chez Gmail ou Outlook. */
export function MailDialog({ entry, state, onClose }: { entry: Entry | null; state: MailState; onClose: () => void }) {
  // Le dernier mail reste affiché pendant que la fenêtre se ferme.
  const [shown, setShown] = useState(entry);
  if (entry && entry !== shown) setShown(entry);
  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="h-[min(56rem,calc(100dvh-4rem))] max-w-[min(60rem,calc(100%-2rem))] gap-0 overflow-hidden p-0 [&_header]:pr-16">
        <DialogTitle className="sr-only">{shown?.subject}</DialogTitle>
        {shown && <Content key={shown.id} entry={shown} state={state} />}
      </DialogContent>
    </Dialog>
  );
}

function Content({ entry, state }: { entry: Entry; state: MailState }) {
  const here = state.inbox?.mails.find((m) => m.id === entry.id) ?? null;
  const [found, setFound] = useState<Mail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const missing = !here;
  useEffect(() => {
    if (!missing) return;
    let gone = false;
    const read = isTauri() ? invoke<Mail>("read_mail", { id: entry.id, link: entry.link }) : Promise.reject("Ce mail d’exemple n’a pas de texte.");
    read.then((mail) => !gone && setFound(mail), (e) => !gone && setError(String(e)));
    return () => void (gone = true);
  }, [missing, entry.id, entry.link]);

  const mail = here ?? found;
  if (mail) return <div className="scroll-area min-h-0 flex-1"><MailReader mail={mail} state={state} /></div>;
  return (
    <>
      <header className="border-b px-7 py-5">
        <p className="line-clamp-2 text-[22px] break-words">{entry.subject}</p>
        <p className="mt-1 text-sm text-muted-foreground">{entry.from}, {formatFullDate(entry.date)}</p>
      </header>
      <div className="flex flex-1 flex-col items-start gap-4 px-7 py-5">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button variant="secondary" onClick={() => openLink(entry.link)}><ExternalLink /> Ouvrir dans le navigateur</Button>
          </>
        ) : (
          <Skeleton aria-label="Lecture du mail" className="h-64 w-full" />
        )}
      </div>
    </>
  );
}
