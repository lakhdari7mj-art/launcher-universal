import { Clock, ExternalLink } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import type { Game } from "@/lib/library";
import { formatLength, mainTime, useTimes } from "@/lib/times";

/** La durée en petit, sur la carte. `full` ajoute ce qu'elle mesure. Rien si elle n'est pas connue. */
export function TimeBadge({ game, full = false }: { game: Game; full?: boolean }) {
  const main = mainTime(useTimes().times[game.id]);
  if (!main) return null;
  return (
    <span title={`Environ ${formatLength(main.minutes)} ${main.label}`} className="flex shrink-0 items-center gap-1 whitespace-nowrap">
      <Clock aria-hidden className="size-3.5" />
      {full ? (
        `Environ ${formatLength(main.minutes)} ${main.label}`
      ) : (
        <>
          <span className="sr-only">Durée :</span>
          {formatLength(main.minutes)}
        </>
      )}
    </span>
  );
}

/** Les durées dans la fiche du jeu, ou ce qu'il faut faire pour les avoir. */
export function GameTimes({ game }: { game: Game }) {
  const { connected, times, loading, error, refresh, disconnect } = useTimes();
  const own = times[game.id];
  const search = () => openLink(`https://howlongtobeat.com/?q=${encodeURIComponent(game.name.replace(/[™®©]/g, ""))}`);
  const lines = own
    ? ([
        ["Histoire", own.story],
        ["Histoire et à-côtés", own.extras],
        ["Tout finir", own.complete],
      ] as const)
    : [];
  return (
    <section aria-label="Durée du jeu" className="rounded-lg bg-white/7 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="flex items-center gap-2 text-xl">
          <Clock aria-hidden className="size-5 text-ring" />
          Durée du jeu
        </h3>
        <Button variant="ghost" className="-mr-3" onClick={search}>
          <ExternalLink />
          Voir sur HowLongToBeat
        </Button>
      </div>
      {own ? (
        <>
          <dl className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-x-6 gap-y-3">
            {lines.map(([label, minutes]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="font-heading text-[28px] leading-tight font-semibold">
                  {minutes ? formatLength(minutes) : <span className="font-sans text-base font-normal text-muted-foreground">Pas de chiffre</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-muted-foreground">
            {own.players > 0 && `Moyenne de ${own.players.toLocaleString("fr-FR")} ${own.players > 1 ? "joueurs" : "joueur"}. `}
            Source :{" "}
            <button
              type="button"
              className="cursor-pointer rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              onClick={() => openLink(own.url ?? "https://www.igdb.com/")}
            >
              IGDB
            </button>
          </p>
        </>
      ) : loading ? (
        <Skeleton className="mt-3 h-14 bg-white/7" />
      ) : !connected ? (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-[52ch] flex-1 basis-72 text-muted-foreground">
            Les durées viennent d’IGDB, une base de jeux gratuite. Il lui faut une clé à créer une seule fois.
          </p>
          <ConnectIgdb />
        </div>
      ) : error ? (
        <div role="alert" className="mt-1 flex flex-wrap items-center gap-3">
          <p className="flex-1 basis-72 text-muted-foreground">{error}</p>
          <Button variant="secondary" onClick={() => void refresh()}>
            Réessayer
          </Button>
          <Button variant="ghost" onClick={() => void disconnect()}>
            Changer de clé
          </Button>
        </div>
      ) : (
        <p className="mt-1 text-muted-foreground">IGDB n’a pas de durée pour ce jeu. HowLongToBeat en a peut-être une.</p>
      )}
    </section>
  );
}

function Site({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <a
      href={url}
      className="rounded-sm text-ring underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      onClick={(e) => {
        e.preventDefault();
        openLink(url);
      }}
    >
      {children}
    </a>
  );
}

function ConnectIgdb() {
  const { connect } = useTimes();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setState({ busy: true });
    try {
      await connect(id, secret);
      setState({ busy: false });
      setOpen(false);
    } catch (e) {
      setState({ busy: false, error: String(e) });
    }
    setSecret("");
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Afficher les durées</Button>
      </DialogTrigger>
      <DialogContent className="scroll-area">
        <DialogTitle>Afficher les durées des jeux</DialogTitle>
        <DialogDescription>IGDB appartient à Twitch : la clé se crée avec un compte Twitch, gratuitement, en quelques minutes.</DialogDescription>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5">
          <li>
            Dans les <Site url="https://www.twitch.tv/settings/security">réglages de sécurité de Twitch</Site>, active l’authentification à deux
            facteurs.
          </li>
          <li>
            <Site url="https://dev.twitch.tv/console/apps/create">Crée une application</Site>. Donne-lui un nom à toi, par exemple « Durées » suivi de
            ton pseudo.
          </li>
          <li>
            URL de redirection : <code className="font-semibold select-text">http://localhost</code>. Catégorie : « Application Integration ». Type de
            client : « Confidentiel ».
          </li>
          <li>Ouvre l’application avec « Gérer », copie l’identifiant client, puis crée un nouveau secret et copie-le.</li>
        </ol>
        <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
          <div className="flex flex-col gap-1">
            <Label htmlFor="igdb-id">Identifiant client</Label>
            <Input id="igdb-id" required autoComplete="off" spellCheck={false} value={id} onChange={(e) => setId(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="igdb-secret">Secret du client</Label>
            <Input id="igdb-secret" type="password" required autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />
          </div>
          {state.error && (
            <p role="alert" className="text-destructive">
              {state.error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={state.busy}>
            {state.busy ? "Vérification…" : "Enregistrer la clé"}
          </Button>
          <p className="text-sm text-muted-foreground">
            La clé reste sur ton PC, dans le Gestionnaire d’identification de Windows. L’app envoie à IGDB la liste de tes jeux installés, rien
            d’autre.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
