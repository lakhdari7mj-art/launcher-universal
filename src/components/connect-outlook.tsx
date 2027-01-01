import { invoke } from "@tauri-apps/api/core";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openLink } from "@/lib/deals";

const REGISTER = "https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade";

function Link({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <a
      href={to}
      className="rounded-sm text-ring underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      onClick={(e) => {
        e.preventDefault();
        openLink(to);
      }}
    >
      {children}
    </a>
  );
}

/** L'inscription chez Microsoft, puis le code à taper sur sa page. L'app attend que ce soit fait. */
export function OutlookForm({ onDone }: { onDone: () => void }) {
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<{ code: string; interval: number; page: string } | null>(null);
  /** Ce qui vient d'être copié. */
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => setCopied(text), () => null);

  const start = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setCode(await invoke("start_outlook", { clientId: id }));
    } catch (e) {
      setError(String(e));
    }
    setBusy(false);
  };

  useEffect(() => {
    if (!code) return;
    let timer = 0;
    let current = true;
    const check = async () => {
      try {
        const done = await invoke<boolean>("finish_outlook");
        if (!current) return;
        if (done) onDone();
        else timer = window.setTimeout(() => void check(), code.interval * 1000);
      } catch (e) {
        if (!current) return;
        setError(String(e));
        setCode(null);
      }
    };
    timer = window.setTimeout(() => void check(), code.interval * 1000);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
    // `onDone` change à chaque affichage, pas ce qu'il fait.
  }, [code]);

  if (code)
    return (
      <>
        <DialogTitle>Entre ce code chez Microsoft</DialogTitle>
        <DialogDescription>Ouvre la page, colle le code, puis connecte-toi avec ton adresse Outlook et accepte la lecture des mails.</DialogDescription>
        <div className="flex items-center justify-between gap-3 rounded-xl field px-5 py-4">
          <span className="text-[32px] leading-none font-light tracking-[0.12em] select-text">{code.code}</span>
          <Button variant="ghost" size="icon" aria-label={copied === code.code ? "Copié" : "Copier le code"} onClick={() => copy(code.code)}>
            {copied === code.code ? <Check /> : <Copy />}
          </Button>
        </div>
        <Button size="lg" onClick={() => openLink(code.page)}>
          Ouvrir la page de Microsoft
        </Button>
        <div className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
          <p>Microsoft affiche une erreur ? Colle l’adresse dans une fenêtre de navigation privée, puis entre le code.</p>
          <Button variant="secondary" onClick={() => copy(code.page)}>
            {copied === code.page ? <Check /> : <Copy />} {copied === code.page ? "Adresse copiée" : "Copier l’adresse"}
          </Button>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          J’attends que ce soit fait. Laisse cette fenêtre ouverte.
        </p>
      </>
    );

  return (
    <>
      <DialogTitle>Connecter Outlook</DialogTitle>
      <DialogDescription>Microsoft demande que l’app soit inscrite à ton nom. Elle pourra lire tes mails, sans rien modifier ni envoyer.</DialogDescription>
      <ol className="flex list-decimal flex-col gap-2 pl-5">
        <li>
          Ouvre <Link to={REGISTER}>les inscriptions d’applications</Link> et choisis « Nouvelle inscription ». Il faut un compte Azure, et Microsoft demande une carte bancaire pour le créer.
        </li>
        <li>Nomme-la « Everdock », choisis un type de compte qui comprend les comptes personnels Microsoft, puis « S’inscrire ». Laisse l’URI de redirection vide.</li>
        <li>Dans « Authentification », onglet « Paramètres », active « Autoriser les flux clients publics » et enregistre.</li>
        <li>Dans « Vue d’ensemble », copie l’« ID d’application (client) » et colle-le ici.</li>
      </ol>
      <form className="flex flex-col gap-4" onSubmit={(e) => void start(e)}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="client-id">ID d’application (client)</Label>
          <Input id="client-id" required autoComplete="off" spellCheck={false} placeholder="12345678-abcd-1234-abcd-1234567890ab" value={id} onChange={(e) => setId(e.target.value)} />
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? "Je demande un code…" : "Continuer"}
        </Button>
        <p className="text-sm text-muted-foreground">Tu te connectes sur le site de Microsoft : l’app ne voit jamais ton mot de passe. L’accès reste dans le Gestionnaire d’identification de Windows.</p>
      </form>
    </>
  );
}
