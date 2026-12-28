import { CalendarPlus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import type { AgendaState } from "@/lib/agenda";
import { openLink } from "@/lib/deals";

const SETTINGS = "https://calendar.google.com/calendar/u/0/r/settings";

/** Connecte un agenda, en ajoute un autre ou les retire tous. */
export function AgendaMenu({ agenda }: { agenda: AgendaState }) {
  const [open, setOpen] = useState(false);
  if (!agenda.loaded) return null;
  return (
    <>
      {agenda.connected ? (
        <Menu>
          <MenuTrigger asChild>
            <Button variant="secondary">
              <CalendarPlus /> Google Agenda
            </Button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={() => setOpen(true)}>Ajouter un autre agenda</MenuItem>
            <MenuItem onSelect={() => void agenda.refresh()}>Relire maintenant</MenuItem>
            <MenuItem onSelect={() => void agenda.disconnect()}>Déconnecter</MenuItem>
          </MenuContent>
        </Menu>
      ) : (
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <CalendarPlus /> Connecter Google Agenda
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <Form connect={agenda.connect} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Form({ connect, onDone }: { connect: AgendaState["connect"]; onDone: () => void }) {
  const [address, setAddress] = useState("");
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setState({ busy: true });
    try {
      await connect(address);
      onDone();
    } catch (e) {
      setState({ busy: false, error: String(e) });
    }
  };
  return (
    <>
      <DialogTitle>Connecter Google Agenda</DialogTitle>
      <DialogDescription>Google donne à chaque agenda une adresse secrète qui permet de le lire, sans pouvoir le modifier.</DialogDescription>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5">
        <li>
          <a
            href={SETTINGS}
            className="rounded-sm text-ring underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            onClick={(e) => {
              e.preventDefault();
              openLink(SETTINGS);
            }}
          >
            Ouvre les paramètres de Google Agenda
          </a>
          , puis clique sur ton agenda dans la colonne de gauche.
        </li>
        <li>Descends jusqu’à « Intégrer l’agenda ».</li>
        <li>Copie l’« Adresse secrète au format iCal » et colle-la ici.</li>
      </ol>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="agenda">Adresse secrète</Label>
          <Input id="agenda" type="password" required autoComplete="off" value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        {state.error && (
          <p role="alert" className="text-destructive">
            {state.error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={state.busy}>
          {state.busy ? "Lecture…" : "Connecter"}
        </Button>
        <p className="text-sm text-muted-foreground">
          Cette adresse reste sur ton PC, dans le Gestionnaire d’identification de Windows. Tu peux la réinitialiser à tout moment dans les mêmes paramètres.
        </p>
      </form>
    </>
  );
}
