import { Heart } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { byMonth, getUpcoming, type Release } from "@/lib/upcoming";

export function Upcoming() {
  const [list, setList] = useState<Release[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    getUpcoming().then(
      (releases) => current && setList(releases),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  if (failed)
    return (
      <>
        <p className="text-muted-foreground">Les prochaines sorties n’ont pas pu être chargées. Vérifie ta connexion internet.</p>
        <Button variant="secondary" className="self-start" onClick={() => setAttempt((n) => n + 1)}>
          Réessayer
        </Button>
      </>
    );
  if (!list) return [0, 1, 2].map((i) => <Skeleton key={i} className="h-16 bg-secondary" />);
  if (list.length === 0) return <p className="text-muted-foreground">Aucune sortie proche de tes goûts n’est annoncée.</p>;
  return (
    <div className="scroll-area -mx-3 flex min-h-0 flex-col gap-4">
      {byMonth(list).map(([month, releases], i) => (
        <section key={month} className="rise" style={{ "--i": Math.min(i * 2, 8) } as React.CSSProperties}>
          <h3 className="px-3 pb-1 font-sans text-[15px] font-normal text-muted-foreground">{month}</h3>
          {releases.map((release) => (
            <Row key={release.id} release={release} />
          ))}
        </section>
      ))}
      <p className="px-3 pb-2 text-sm text-muted-foreground">Dates annoncées sur Steam, qui peuvent changer.</p>
    </div>
  );
}

function Row({ release }: { release: Release }) {
  const day = release.date && release.precision === "day" ? new Date(release.date * 1000) : null;
  return (
    <a
      href={release.url}
      draggable={false}
      onClick={(e) => {
        e.preventDefault();
        openLink(release.url);
      }}
      className="mx-1 flex items-center gap-3 rounded-md px-2 py-2.5 outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
    >
      <span className="w-11 shrink-0 text-center">
        {day ? (
          <>
            <strong className="block font-heading text-2xl leading-none font-semibold tabular-nums">{day.getDate()}</strong>
            <span className="text-[13px] text-muted-foreground">{day.toLocaleDateString("fr-FR", { weekday: "short" })}</span>
          </>
        ) : (
          <span className="block text-[13px] leading-tight text-muted-foreground">{release.date ? "Dans le mois" : "À définir"}</span>
        )}
      </span>
      <span className="h-13 w-22 shrink-0 overflow-hidden rounded-[10px] bg-secondary">
        {release.image && (
          <img
            src={release.image}
            alt=""
            loading="lazy"
            draggable={false}
            referrerPolicy="no-referrer"
            className="size-full object-cover"
            onError={(e) => (e.currentTarget.style.visibility = "hidden")}
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-heading text-lg leading-tight font-semibold">{release.name}</span>
        {release.wished ? (
          <span className="flex items-center gap-1.5 text-[15px] text-muted-foreground">
            <Heart aria-hidden className="size-3.5 fill-current text-primary" />
            Dans tes souhaits
          </span>
        ) : (
          release.near && <span className="block truncate text-[15px] text-muted-foreground">Proche de {release.near}</span>
        )}
      </span>
    </a>
  );
}
