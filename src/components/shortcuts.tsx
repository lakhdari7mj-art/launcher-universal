import { ChevronLeft, ChevronRight, File, Rocket, Folder, Globe, Plus, Search, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, TitleIcon } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { normalize } from "@/lib/format";
import { appIcon, getApps, shortcutIcon, type InstalledApp, type Shortcut, type Shortcuts } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

const KINDS = { app: null, file: File, folder: Folder, site: Globe };

/** L'icône de Windows. En attendant, ou sans icône, un dessin simple. */
function Icon({ load, name, kind, className }: { load: () => Promise<string | null>; name: string; kind: Shortcut["kind"]; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void load().then((found) => current && setUrl(found));
    return () => {
      current = false;
    };
    // `load` change à chaque affichage, pas l'élément qu'il désigne : la clé du parent suffit.
  }, []);
  if (url) return <img src={url} alt="" draggable={false} className={cn("object-contain", className)} />;
  const Fallback = KINDS[kind];
  if (!Fallback) return <Avatar name={name} className={cn("rounded-[30%]", className)} />;
  return <Fallback aria-hidden strokeWidth={1.5} className={cn("text-ring", className)} />;
}

const TILE = "group/app press flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl px-0.5 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring";
/** L'icône seule, sans plaque derrière. Elle grossit un peu sous la souris. */
const PLATE = "grid size-14 place-items-center transition-transform duration-150 ease-out motion-safe:group-hover/app:scale-110";

export function ShortcutsCard({ shortcuts, className }: { shortcuts: Shortcuts; className?: string }) {
  const { list } = shortcuts;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = (work: Promise<void>) => {
    setError(null);
    work.catch((e) => setError(String(e)));
  };
  const ids = list?.map((s) => s.id) ?? [];
  const move = (i: number, by: number) => {
    const next = [...ids];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    attempt(shortcuts.arrange(next));
  };
  return (
    <Card className={cn("gap-1.5 rounded-2xl p-5 pt-4", className)}>
      <CardHeader>
        <CardTitle>
          <TitleIcon icon={Rocket} />
          Raccourcis
        </CardTitle>
        {ids.length > 0 && (
          <Button variant="ghost" onClick={() => setEditing(!editing)}>
            {editing ? "Terminé" : "Modifier"}
          </Button>
        )}
      </CardHeader>
      {!list && <Skeleton className="h-26 bg-secondary" />}
      {list && (
        <ul className="-mx-1 grid grid-cols-[repeat(auto-fill,minmax(122px,1fr))] gap-x-1 gap-y-2">
          {list.map((s, i) => (
            <li key={s.id} className="relative">
              <button
                type="button"
                title={s.name}
                disabled={editing}
                onClick={() => attempt(shortcuts.open(s))}
                className={cn(TILE, "disabled:cursor-default")}
              >
                <span className={PLATE}>
                  <Icon key={s.target} load={() => shortcutIcon(s)} name={s.name} kind={s.kind} className="size-12" />
                </span>
                {/* La place du nom sert aux flèches pendant la modification : la rangée ne bouge pas. */}
                <span className={cn("line-clamp-2 max-w-full text-sm leading-tight hyphens-auto [overflow-wrap:anywhere]", editing && "invisible")}>{s.name}</span>
              </button>
              {editing && (
                <>
                  <Round
                    label={`Retirer ${s.name}`}
                    onClick={() => attempt(shortcuts.arrange(ids.filter((id) => id !== s.id)))}
                    Icon={X}
                    className="top-0 left-[calc(50%+16px)] text-destructive"
                  />
                  <Round label={`Reculer ${s.name}`} disabled={i === 0} onClick={() => move(i, -1)} Icon={ChevronLeft} className="top-17 right-[calc(50%+3px)]" />
                  <Round label={`Avancer ${s.name}`} disabled={i === ids.length - 1} onClick={() => move(i, 1)} Icon={ChevronRight} className="top-17 left-[calc(50%+3px)]" />
                </>
              )}
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setAdding(true)} className={cn(TILE, "text-foreground/80 hover:text-foreground")}>
              <span className={PLATE}>
                <Plus aria-hidden strokeWidth={1.6} className="size-9" />
              </span>
              <span className="text-sm leading-tight">Ajouter</span>
            </button>
          </li>
          {ids.length === 0 && (
            <li className="col-span-3 max-w-[44ch] self-center pl-3 text-muted-foreground">
              Choisis les apps, dossiers et sites que tu ouvres le plus. Un clic les lancera d’ici.
            </li>
          )}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <AddDialog open={adding} onOpenChange={setAdding} shortcuts={shortcuts} />
    </Card>
  );
}

function Round({ label, Icon, className, ...props }: React.ComponentProps<"button"> & { label: string; Icon: typeof X }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "press absolute grid size-8 cursor-pointer place-items-center rounded-full bg-popover shadow-[inset_0_0_0_1px_rgb(255_255_255/0.25)] outline-none hover:bg-[#2b3b49] focus-visible:ring-[3px] focus-visible:ring-ring disabled:invisible [&_svg]:size-4",
        className,
      )}
      {...props}
    >
      <Icon aria-hidden />
    </button>
  );
}

function AddDialog({ open, onOpenChange, shortcuts }: { open: boolean; onOpenChange: (open: boolean) => void; shortcuts: Shortcuts }) {
  const [source, setSource] = useState<"apps" | "site" | "path">("apps");
  const [error, setError] = useState<string | null>(null);
  const attempt = async (work: Promise<void>) => {
    setError(null);
    try {
      await work;
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    }
  };
  const close = () => onOpenChange(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[min(680px,calc(100%-6rem))] max-w-[min(640px,calc(100%-2rem))] overflow-hidden">
        <DialogTitle>Ajouter un raccourci</DialogTitle>
        <DialogDescription className="sr-only">Une app, un site, un fichier ou un dossier</DialogDescription>
        <Segmented
          label="Type de raccourci"
          value={source}
          onChange={(next) => {
            setError(null);
            setSource(next);
          }}
          options={[
            ["apps", "Apps"],
            ["site", "Site web"],
            ["path", "Fichier ou dossier"],
          ]}
        />
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {source === "apps" && <AppList shortcuts={shortcuts} attempt={attempt} />}
        {source === "site" && <SiteForm add={(address, name) => attempt(shortcuts.addSite(address, name)).then((ok) => ok && close())} />}
        {source === "path" && (
          <div className="flex flex-col items-start gap-4">
            <p className="max-w-[52ch] text-muted-foreground">
              Un programme absent de la liste, un document ou un dossier. Windows te demande lequel.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => void attempt(shortcuts.addPath(false)).then((ok) => ok && close())}>
                <File /> Choisir un fichier
              </Button>
              <Button variant="secondary" onClick={() => void attempt(shortcuts.addPath(true)).then((ok) => ok && close())}>
                <Folder /> Choisir un dossier
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AppList({ shortcuts, attempt }: { shortcuts: Shortcuts; attempt: (work: Promise<void>) => Promise<boolean> }) {
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    void attempt(getApps().then(setApps)).then((ok) => ok || setApps([]));
  }, []);
  const shown = apps?.filter((a) => normalize(a.name).includes(normalize(query)));
  const existing = (app: InstalledApp) => shortcuts.list?.find((s) => s.kind === "app" && s.target === app.id);
  return (
    <>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          autoFocus
          aria-label="Chercher une app"
          placeholder="Chercher une app"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-10.5"
        />
      </div>
      {!shown && <Skeleton className="min-h-0 flex-1 bg-secondary" />}
      {shown?.length === 0 && <p className="text-muted-foreground">Aucune app trouvée. Essaie « Fichier ou dossier ».</p>}
      <ul className="scroll-area -mx-3 min-h-0 flex-1 empty:hidden">
        {shown?.map((app) => {
          const added = existing(app);
          return (
            // Une longue liste : seules les lignes visibles sont dessinées, et leur icône lue.
            <li key={app.id} className="flex h-14 items-center gap-3.5 rounded-lg px-3 hover:bg-secondary">
              <LazyIcon app={app} />
              <span className="min-w-0 flex-1 truncate">{app.name}</span>
              <Button
                variant={added ? "ghost" : "secondary"}
                className="h-9"
                aria-label={added ? `Retirer ${app.name}` : `Ajouter ${app.name}`}
                onClick={() =>
                  void attempt(
                    added ? shortcuts.arrange(shortcuts.list!.filter((s) => s !== added).map((s) => s.id)) : shortcuts.addApp(app),
                  )
                }
              >
                {added ? "Retirer" : "Ajouter"}
              </Button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function LazyIcon({ app }: { app: InstalledApp }) {
  const [box, setBox] = useState<HTMLSpanElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!box) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "120px" });
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);
  return (
    <span ref={setBox} className="grid size-9 shrink-0 place-items-center">
      {near && <Icon load={() => appIcon(app)} name={app.name} kind="app" className="size-9 text-base" />}
    </span>
  );
}

function SiteForm({ add }: { add: (address: string, name: string) => Promise<unknown> }) {
  const [address, setAddress] = useState("");
  const [name, setName] = useState("");
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void add(address, name);
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="site">Adresse</Label>
        <Input id="site" required autoFocus autoComplete="off" placeholder="youtube.com" value={address} onChange={(e) => setAddress(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="site-name">Nom, si tu veux un autre que celui du site</Label>
        <Input id="site-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <Button type="submit" size="lg" className="self-start">
        Ajouter
      </Button>
    </form>
  );
}
