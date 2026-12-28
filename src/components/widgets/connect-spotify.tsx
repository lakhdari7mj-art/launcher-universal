import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openLink } from "@/lib/deals";
import type { SpotifyState } from "@/lib/spotify";
import { cn } from "@/lib/utils";

const PERSONAL = "https://developer.spotify.com/personal";
const DASHBOARD = "https://developer.spotify.com/dashboard";
/** À recopier tel quel chez Spotify, qui accepte ensuite n'importe quel port. */
const REDIRECT = "http://127.0.0.1:8321/callback";
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

function Link({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <a
      href={to}
      className={cn("rounded-sm text-ring underline underline-offset-4", FOCUS)}
      onClick={(e) => {
        e.preventDefault();
        openLink(to);
      }}
    >
      {children}
    </a>
  );
}

/** Les étapes chez Spotify, puis le Client ID. */
export function ConnectSpotify({ connect }: { connect: SpotifyState["connect"] }) {
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Fermer la fenêtre arrête l'attente.
  useEffect(() => () => void (isTauri() && invoke("cancel_spotify")), []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await connect(id);
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  };
  return (
    <>
      <h3 className="text-[22px]">Connecter Spotify</h3>
      <p className="text-muted-foreground">Spotify demande que l’app soit inscrite à ton nom. C’est gratuit avec ton compte Premium.</p>
      <ol className="flex list-decimal flex-col gap-2 pl-5">
        <li>
          Ouvre <Link to={PERSONAL}>l’accès personnel de Spotify</Link> et connecte-toi en haut de la page.
        </li>
        <li>
          Va ensuite dans <Link to={DASHBOARD}>le tableau de bord</Link> et clique sur « Create app ».
        </li>
        <li>Mets « Everdock » comme nom et comme description.</li>
        <li>
          Dans « Redirect URIs », colle <code className="rounded bg-secondary px-1.5 py-0.5 select-text">{REDIRECT}</code>, puis « Add ».
        </li>
        <li>Accepte les conditions, puis « Save ». Si Spotify demande quelle API utiliser, coche « Web API ».</li>
        <li>La page de l’app s’ouvre : copie le « Client ID » et colle-le ici. Le « Client secret » ne sert pas.</li>
      </ol>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="spotify-id">Client ID</Label>
          <Input id="spotify-id" required autoComplete="off" spellCheck={false} value={id} onChange={(e) => setId(e.target.value)} />
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? "J’attends ta réponse sur le site de Spotify…" : "Se connecter"}
        </Button>
        <p className="text-sm text-muted-foreground">Everdock pourra voir tes playlists et tes titres likés, et lancer la lecture. Il ne modifie ni l’un ni l’autre. Il ne voit jamais ton mot de passe.</p>
      </form>
    </>
  );
}
