import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openLink } from "@/lib/deals";
import type { MailState } from "@/lib/mails";

const PASSWORDS = "https://myaccount.google.com/apppasswords";

export function ConnectGmail({ connect }: { connect: MailState["connect"] }) {
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setState({ busy: true });
    try {
      await connect(address, password);
      setState({ busy: false });
      setOpen(false);
    } catch (e) {
      setState({ busy: false, error: String(e) });
    }
    setPassword("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="self-start">Connecter Gmail</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Connecter Gmail</DialogTitle>
        <DialogDescription>
          L’app lit tes mails sans les modifier ni les marquer comme lus. Il lui faut un mot de passe d’application, pas ton mot de passe habituel.
        </DialogDescription>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5">
          <li>Active la validation en deux étapes sur ton compte Google, si ce n’est pas fait.</li>
          <li>
            <a
              href={PASSWORDS}
              className="rounded-sm text-ring underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              onClick={(e) => {
                e.preventDefault();
                openLink(PASSWORDS);
              }}
            >
              Crée un mot de passe d’application
            </a>
            , par exemple « Desktop Launcher ».
          </li>
          <li>Colle ici les 16 lettres que Google affiche.</li>
        </ol>
        <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
          <div className="flex flex-col gap-1">
            <Label htmlFor="address">Adresse Gmail</Label>
            <Input id="address" type="email" required autoComplete="off" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="password">Mot de passe d’application</Label>
            <Input id="password" type="password" required autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
          <Button type="submit" size="lg" disabled={state.busy}>{state.busy ? "Connexion…" : "Connecter"}</Button>
          <p className="text-sm text-muted-foreground">
            Ce mot de passe reste sur ton PC, dans le Gestionnaire d’identification de Windows. Tu peux le supprimer à tout moment sur le site de Google.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
