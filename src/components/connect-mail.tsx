import { Mails } from "lucide-react";
import { useState } from "react";

import { GmailForm } from "@/components/connect-gmail";
import { OutlookForm } from "@/components/connect-outlook";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import type { MailState } from "@/lib/mails";

type Box = "gmail" | "outlook";

function Window({ box, mail, onClose }: { box: Box | null; mail: MailState; onClose: () => void }) {
  return (
    <Dialog open={box !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {box === "gmail" && <GmailForm connect={mail.connect} onDone={onClose} />}
        {box === "outlook" && (
          <OutlookForm
            onDone={() => {
              onClose();
              void mail.refresh();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Quand aucune boîte n'est encore là. */
export function ConnectMail({ mail }: { mail: MailState }) {
  const [box, setBox] = useState<Box | null>(null);
  return (
    <div className="flex flex-wrap gap-2.5">
      <Button onClick={() => setBox("gmail")}>Connecter Gmail</Button>
      <Button variant="secondary" onClick={() => setBox("outlook")}>
        Connecter Outlook
      </Button>
      <Window box={box} mail={mail} onClose={() => setBox(null)} />
    </div>
  );
}

/** Les boîtes connectées : en ajouter une, en retirer une. */
export function MailboxMenu({ mail }: { mail: MailState }) {
  const [box, setBox] = useState<Box | null>(null);
  const { inbox } = mail;
  if (!inbox) return null;
  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <Button variant="ghost">
            <Mails /> {[inbox.gmail, inbox.outlook && "Outlook"].filter(Boolean).join(" et ")}
          </Button>
        </MenuTrigger>
        <MenuContent>
          {inbox.gmail ? (
            <MenuItem onSelect={() => void mail.disconnect("gmail")}>Déconnecter Gmail</MenuItem>
          ) : (
            <MenuItem onSelect={() => setBox("gmail")}>Connecter Gmail</MenuItem>
          )}
          {inbox.outlook ? (
            <MenuItem onSelect={() => void mail.disconnect("outlook")}>Déconnecter Outlook</MenuItem>
          ) : (
            <MenuItem onSelect={() => setBox("outlook")}>Connecter Outlook</MenuItem>
          )}
        </MenuContent>
      </Menu>
      <Window box={box} mail={mail} onClose={() => setBox(null)} />
    </>
  );
}
