import { Bell, BellRing } from "lucide-react";
import { useState } from "react";

import { SceneArt } from "@/components/game-art";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { openLink } from "@/lib/deals";
import { formatDealEnd, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { readPrice, type useWishlist, type Wish } from "@/lib/wishlist";

export type WishlistState = ReturnType<typeof useWishlist>;

const PRIVACY = "https://steamcommunity.com/my/edit/settings";

export function WishlistPanel({ state: { list, failed, refresh, setTarget, setAlerts } }: { state: WishlistState }) {
  const [editing, setEditing] = useState<number | null>(null);
  if (!list) {
    return failed ? (
      <>
        <p className="text-muted-foreground">Ta liste de souhaits n’a pas pu être lue. Vérifie ta connexion internet.</p>
        <Button variant="secondary" className="self-start" onClick={() => void refresh()}>
          Réessayer
        </Button>
      </>
    ) : (
      [0, 1, 2].map((i) => <Skeleton key={i} className="h-16 bg-secondary" />)
    );
  }
  if (!list.steamFound) return <p className="text-muted-foreground">Aucun compte Steam n’a été trouvé sur ce PC.</p>;
  if (!list.wishes) {
    return (
      <>
        <p className="text-muted-foreground">
          Steam ne montre aucun jeu : ta liste est vide ou privée. Pour l’afficher ici, ouvre les réglages de confidentialité de ton profil et mets «
          Détails du jeu » sur « Public ».
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => openLink(PRIVACY)}>Ouvrir les réglages Steam</Button>
          <Button variant="secondary" onClick={() => void refresh()}>
            Vérifier
          </Button>
        </div>
      </>
    );
  }
  return (
    <>
      <Alerts on={list.alerts} onChange={setAlerts} />
      <ul className="-mx-3 flex min-h-0 flex-col scroll-area wide:grid wide:grid-cols-[repeat(auto-fill,minmax(440px,1fr))] wide:content-start">
        {list.wishes.map((wish, i) => (
          <li key={wish.id} style={{ "--i": Math.min(i, 8) } as React.CSSProperties} className="rise mx-1">
            <Row wish={wish} open={editing === wish.id} onToggle={() => setEditing(editing === wish.id ? null : wish.id)} />
            {editing === wish.id && (
              <TargetForm
                wish={wish}
                onSave={async (price) => {
                  await setTarget(wish.id, price);
                  setEditing(null);
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Alerts({ on, onChange }: { on: boolean; onChange: (on: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const change = async () => {
    setBusy(true);
    setError(false);
    await onChange(!on).catch(() => setError(true));
    setBusy(false);
  };
  return (
    <div className="rounded-lg bg-secondary p-3.5">
      <div className="flex items-center gap-3">
        {on ? (
          <BellRing aria-hidden className="size-5 shrink-0 text-primary" />
        ) : (
          <Bell aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        )}
        <strong className="flex-1 font-semibold">Alertes Windows</strong>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Alertes Windows"
          disabled={busy}
          onClick={() => void change()}
          className={cn(
            "relative h-7 w-12 shrink-0 cursor-pointer rounded-full outline-none transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-60",
            on ? "bg-primary" : "bg-foreground/20",
          )}
        >
          <span
            className={cn(
              "absolute top-1 left-1 size-5 rounded-full bg-foreground transition-transform duration-200 ease-out",
              on && "translate-x-5",
            )}
          />
        </button>
      </div>
      <p className="mt-1.5 text-[15px] text-muted-foreground">
        {error
          ? "Windows a refusé ce réglage. Réessaie dans un instant."
          : on
            ? "Toutes les deux heures, Windows ouvre l’app sans fenêtre et elle se referme aussitôt. Une fois sur trois environ, elle lit les prix. Jamais pendant une partie."
            : "Sois prévenu quand un jeu est en promo ou descend à ton prix, même app fermée."}
      </p>
    </div>
  );
}

function Row({ wish, open, onToggle }: { wish: Wish; open: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center gap-1 rounded-md hover:bg-secondary">
      <a
        href={wish.url}
        draggable={false}
        onClick={(e) => {
          e.preventDefault();
          openLink(wish.url);
        }}
        className="flex min-w-0 flex-1 items-center gap-3.5 rounded-md px-2 py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="h-14 w-20 shrink-0 overflow-hidden rounded-md bg-secondary">
          {wish.image ? (
            <img
              src={wish.image}
              alt=""
              loading="lazy"
              draggable={false}
              referrerPolicy="no-referrer"
              className="size-full object-cover"
              onError={(e) => (e.currentTarget.style.visibility = "hidden")}
            />
          ) : (
            <SceneArt id={`steam:${wish.id}`} className="size-full" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg leading-tight font-medium">{wish.name}</span>
          <span className="block truncate text-[15px] text-muted-foreground">
            {wish.target !== null
              ? `Alerte à ${formatPrice(wish.target, wish.currency)}`
              : wish.price === null
                ? "Pas encore en vente"
                : formatDealEnd(wish.ends)}
          </span>
        </span>
        <span className="text-right whitespace-nowrap">
          {wish.percent > 0 && (
            <strong
              className={cn(
                "inline-block rounded-md px-2 py-0.5 text-[15px] font-semibold",
                wish.wantedPrice ? "bg-linear-to-br from-[#cfe6ff] to-primary text-primary-foreground" : "bg-foreground/15",
              )}
            >
              -{wish.percent} %
            </strong>
          )}
          {wish.price !== null && (
            <strong className="mt-1 block text-[15px] font-semibold">{wish.price === 0 ? "Gratuit" : formatPrice(wish.price, wish.currency)}</strong>
          )}
        </span>
      </a>
      <Button variant="ghost" size="icon" aria-expanded={open} aria-label={`Choisir le prix d’alerte de ${wish.name}`} onClick={onToggle}>
        <Bell className={cn(wish.target !== null && "fill-current text-primary")} />
      </Button>
    </div>
  );
}

function TargetForm({ wish, onSave }: { wish: Wish; onSave: (price: number | null) => Promise<void> }) {
  const [text, setText] = useState(wish.target === null ? "" : String(wish.target).replace(".", ","));
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="px-2 pb-3"
      onSubmit={(e) => {
        e.preventDefault();
        const price = readPrice(text);
        if (price === undefined) return setError("Écris un prix, par exemple 14,99.");
        onSave(price).catch(() => setError("Le prix n’a pas pu être enregistré."));
      }}
    >
      <label htmlFor={`prix-${wish.id}`} className="mb-1.5 block text-[15px] text-muted-foreground">
        Me prévenir à partir de quel prix, en euros ? Laisse vide pour toute promo.
      </label>
      <div className="flex gap-2">
        <Input
          id={`prix-${wish.id}`}
          autoFocus
          inputMode="decimal"
          placeholder="Toute promo"
          value={text}
          aria-invalid={error !== null}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
        />
        <Button type="submit">Enregistrer</Button>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-[15px] text-primary">
          {error}
        </p>
      )}
    </form>
  );
}
