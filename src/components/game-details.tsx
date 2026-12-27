import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";

import { Crossfade } from "@/components/effects/crossfade";
import { GameArt } from "@/components/game-art";
import { PlayButton, type Launch } from "@/components/games";
import { StoreIcon } from "@/components/store-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { formatLastPlayed, formatPlaytime, formatSize, plainText } from "@/lib/format";
import { gameDetails, type Details, type Game } from "@/lib/library";
import { cn } from "@/lib/utils";

type Page = { status: "loading" | "failed" } | { status: "ready"; details: Details | null };

function Stat({ label, value, note, onClick }: { label: string; value: React.ReactNode; note?: string; onClick?: () => void }) {
  const content = (
    <>
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {label}
        {onClick && <ExternalLink className="size-3.5" />}
      </span>
      <span className="font-heading text-2xl leading-tight font-semibold">{value}</span>
      {note && <span className="text-sm text-muted-foreground">{note}</span>}
    </>
  );
  const style = "flex min-w-0 flex-col gap-0.5 rounded-lg bg-white/7 px-4 py-3 text-left";
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={cn(style, "press cursor-pointer outline-none hover:bg-white/12 focus-visible:ring-[3px] focus-visible:ring-ring")}
    >
      {content}
    </button>
  ) : (
    <div className={style}>{content}</div>
  );
}

/** Les couleurs de Metacritic : vert dès 75, jaune dès 50, rouge en dessous. */
const scoreColor = (score: number) => (score >= 75 ? "bg-[#7ddb8a]" : score >= 50 ? "bg-[#ffd66b]" : "bg-[#ff8f80]");

function Sheet({ game, launch }: { game: Game; launch: Launch }) {
  const [page, setPage] = useState<Page>({ status: "loading" });
  const [shot, setShot] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setPage({ status: "loading" });
    gameDetails(game.id).then(
      (details) => current && setPage({ status: "ready", details }),
      () => current && setPage({ status: "failed" }),
    );
    return () => {
      current = false;
    };
  }, [game.id, attempt]);

  const details = page.status === "ready" ? page.details : null;
  const facts = details
    ? ([
        ["Studio", details.developers.join(", ")],
        ["Sortie", details.released],
        ["Genres", details.genres.join(", ")],
        ["Modes", details.modes.join(", ")],
        ["Manette", details.controller && `Prise en charge ${details.controller}`],
        ["Succès", details.achievements && `${details.achievements} à débloquer`],
      ] as const)
    : [];

  return (
    <>
      <div className="relative isolate flex min-h-[300px] shrink-0 items-end p-6 sm:min-h-[360px] sm:p-8">
        <Crossfade id={shot ?? game.id} className="-z-20">
          {shot ? (
            <img src={shot} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
          ) : (
            <GameArt game={game} hero className="size-full" />
          )}
        </Crossfade>
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,#141f25,rgb(12_20_25/0.45)_45%,transparent_75%)]" />
        <div className="flex w-full flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1 basis-72">
            <p className="flex items-center gap-2 text-foreground/85">
              <StoreIcon store={game.store} />
              {formatLastPlayed(game.lastPlayed)}
            </p>
            <DialogTitle className="mt-1 text-[clamp(30px,4vw,46px)] leading-[1.05] tracking-[-0.02em] text-balance">{game.name}</DialogTitle>
          </div>
          <PlayButton game={game} launch={launch} />
        </div>
      </div>
      <div className="flex flex-col gap-6 px-6 pb-8 sm:px-8">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
          {details?.metacritic && (
            <Stat
              label="Metacritic"
              value={<span className={cn("inline-block rounded-md px-2 text-[#0f1a12]", scoreColor(details.metacritic))}>{details.metacritic}</span>}
              note="sur 100, par la presse"
              onClick={details.metacriticUrl ? () => openLink(details.metacriticUrl!) : undefined}
            />
          )}
          {details?.reviews && (
            <Stat
              label="Avis des joueurs"
              value={`${details.reviews[0]} %`}
              note={`positifs, ${details.reviews[1].toLocaleString("fr-FR")} avis Steam`}
            />
          )}
          <Stat
            label="Ton temps de jeu"
            value={game.playtimeMinutes ? formatPlaytime(game.playtimeMinutes) : "Inconnu"}
            note={game.playtimeMinutes ? undefined : game.store === "Xbox" ? "Xbox ne le partage pas" : undefined}
          />
          <Stat
            label="Taille"
            value={game.sizeBytes === null ? "Inconnue" : formatSize(game.sizeBytes)}
            note={game.drive && `sur le disque ${game.drive}`}
          />
          <Stat
            label="Durée de vie"
            value="Voir"
            note="sur HowLongToBeat"
            onClick={() => openLink(`https://howlongtobeat.com/?q=${encodeURIComponent(game.name.replace(/[™®©]/g, ""))}`)}
          />
        </div>
        {page.status === "loading" && (
          <>
            <Skeleton className="h-20 bg-white/7" />
            <Skeleton className="h-28 bg-white/7" />
          </>
        )}
        {page.status === "failed" && (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <p className="text-muted-foreground">Les informations n’ont pas pu être chargées. Vérifie ta connexion internet.</p>
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              Réessayer
            </Button>
          </div>
        )}
        {page.status === "ready" && !details && (
          <p className="text-muted-foreground">Ce jeu n’est pas dans le magasin Steam, d’où viennent les fiches.</p>
        )}
        {details && (
          <>
            {details.description && <p className="rise max-w-[75ch] text-[17px] leading-relaxed">{plainText(details.description)}</p>}
            {details.screenshots.length > 0 && (
              <div
                className="rise scroll-area -mx-1 flex shrink-0 gap-3 overflow-x-auto overflow-y-hidden px-1 py-1"
                style={{ "--i": 1 } as React.CSSProperties}
              >
                {details.screenshots.map(([small, full], i) => (
                  <button
                    key={small}
                    type="button"
                    aria-label={`Image ${i + 1} du jeu`}
                    aria-pressed={shot === full}
                    onClick={(e) => {
                      setShot(shot === full ? null : full);
                      e.currentTarget.closest("[role=dialog]")?.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={cn(
                      "press shrink-0 cursor-pointer overflow-hidden rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                      shot === full && "ring-[3px] ring-primary",
                    )}
                  >
                    <img
                      src={small}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="aspect-video h-28 object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
            <dl className="rise grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-8 gap-y-4" style={{ "--i": 2 } as React.CSSProperties}>
              {facts
                .filter(([, value]) => value)
                .map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-sm text-muted-foreground">{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
            <Button variant="secondary" className="self-start" onClick={() => openLink(details.url)}>
              <StoreIcon store="Steam" />
              Page du magasin Steam
            </Button>
          </>
        )}
      </div>
    </>
  );
}

export function GameDetails({ game, launch, onClose }: { game: Game | null; launch: Launch; onClose: () => void }) {
  // Garde le jeu affiché le temps de la fermeture.
  const [shown, setShown] = useState(game);
  if (game && game !== shown) setShown(game);
  return (
    <Dialog open={game !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="scroll-area max-h-[calc(100%-6rem)] max-w-[min(1000px,calc(100%-2rem))] gap-4 bg-[#141f25] p-0 select-text">
        <DialogDescription className="sr-only">Informations sur le jeu</DialogDescription>
        {shown && <Sheet key={shown.id} game={shown} launch={launch} />}
      </DialogContent>
    </Dialog>
  );
}
