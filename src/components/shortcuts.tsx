import { ChevronLeft, ChevronRight, File, Folder, Globe, Plus, Search, X } from "lucide-react";
import { ContextMenu } from "radix-ui";
import { useEffect, useState } from "react";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MENU_ROW } from "@/components/ui/menu";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { normalize } from "@/lib/format";
import { appIcon, getApps, MAX_SHORTCUTS, shortcutIcon, type InstalledApp, type Shortcut, type Shortcuts } from "@/lib/shortcuts";
import { toast } from "@/lib/toast";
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

/** Une case carrée. Sa taille suit la largeur de la page : dix raccourcis tiennent toujours. */
const TILE =
  "dock-icon grid size-(--dock) cursor-pointer place-items-center rounded-[26%] outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:cursor-default";
const NAME =
  "pointer-events-none absolute bottom-full left-1/2 mb-5 w-max max-w-48 -translate-x-1/2 truncate rounded-lg border border-white/12 bg-[#161b26] px-2.5 py-1.5 text-xs font-medium opacity-0 shadow-xl transition-opacity duration-150 group-has-[:focus-visible]/dock:opacity-100 group-hover/dock:opacity-100";

/** Le dock de l'accueil : aussi large que ses icônes, posé sur la page. Un clic droit déplace ou retire. */
export function ShortcutsDock({ shortcuts }: { shortcuts: Shortcuts }) {
  const { list } = shortcuts;
  const [adding, setAdding] = useState(false);
  const [launched, setLaunched] = useState<number | null>(null);
  const attempt = (work: Promise<void>) => void work.catch((e) => toast(String(e), { tone: "error" }));
  if (!list) return null;
  const ids = list.map((s) => s.id);
  const move = (i: number, by: number) => {
    const next = [...ids];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    attempt(shortcuts.arrange(next));
  };
  const full = list.length >= MAX_SHORTCUTS;
  return (
    <div className="@container pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center pr-6 pl-2">
      <nav
        aria-label="Raccourcis"
        className="pointer-events-auto flex items-end rounded-[22px] bg-[#161a23]/96 p-[clamp(5px,1.2cqw,10px)] shadow-[inset_0_1px_0_rgb(255_255_255/0.14),inset_0_0_0_1px_rgb(255_255_255/0.1),0_18px_44px_-10px_rgb(0_0_0/0.9)] [--dock:clamp(26px,7.2cqw,52px)]"
      >
        <ul className="dock flex items-end gap-[clamp(2px,0.6cqw,6px)]">
          {list.map((s, i) => (
            <li key={s.id} className="group/dock relative">
              <span aria-hidden className={NAME}>
                {s.name}
              </span>
              <ContextMenu.Root modal={false}>
                <ContextMenu.Trigger asChild>
                  <button
                    type="button"
                    aria-label={s.name}
                    onClick={() => {
                      setLaunched(s.id);
                      attempt(shortcuts.open(s));
                    }}
                    className={TILE}
                  >
                    <span onAnimationEnd={() => setLaunched(null)} className={cn("grid size-full place-items-center", launched === s.id && "dock-hop")}>
                      <Icon key={s.target} load={() => shortcutIcon(s)} name={s.name} kind={s.kind} className="size-[86%]" />
                    </span>
                  </button>
                </ContextMenu.Trigger>
                <ContextMenu.Portal>
                  <ContextMenu.Content collisionPadding={16} className="z-50 min-w-52 rounded-xl border bg-popover p-1.5 shadow-2xl outline-none">
                    <ContextMenu.Item className={MENU_ROW} disabled={i === 0} onSelect={() => move(i, -1)}>
                      <ChevronLeft /> Déplacer à gauche
                    </ContextMenu.Item>
                    <ContextMenu.Item className={MENU_ROW} disabled={i === ids.length - 1} onSelect={() => move(i, 1)}>
                      <ChevronRight /> Déplacer à droite
                    </ContextMenu.Item>
                    <ContextMenu.Item className={MENU_ROW} onSelect={() => attempt(shortcuts.arrange(ids.filter((id) => id !== s.id)))}>
                      <X /> Retirer du dock
                    </ContextMenu.Item>
                  </ContextMenu.Content>
                </ContextMenu.Portal>
              </ContextMenu.Root>
            </li>
          ))}
          {ids.length > 0 && <li aria-hidden className="mx-0.5 h-[calc(var(--dock)*0.7)] w-px self-center bg-white/14" />}
          <li className="group/dock relative">
            <span aria-hidden className={NAME}>
              {full ? `${MAX_SHORTCUTS} raccourcis au plus` : "Ajouter un raccourci"}
            </span>
            <button
              type="button"
              aria-label="Ajouter un raccourci"
              disabled={full}
              onClick={() => setAdding(true)}
              className={cn(TILE, "text-foreground/75 hover:text-foreground disabled:text-foreground/25")}
            >
              <Plus aria-hidden strokeWidth={1.6} className="size-[58%]" />
            </button>
          </li>
        </ul>
      </nav>
      <AddDialog open={adding} onOpenChange={setAdding} shortcuts={shortcuts} />
    </div>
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
  const full = (shortcuts.list?.length ?? 0) >= MAX_SHORTCUTS;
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
        <p className="text-sm text-muted-foreground">
          {full ? `Ton dock est plein : ${MAX_SHORTCUTS} raccourcis au plus.` : "Dans le dock, un clic droit sur une icône permet de la déplacer ou de la retirer."}
        </p>
        {source === "apps" && <AppList full={full} shortcuts={shortcuts} attempt={attempt} />}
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

function AppList({ full, shortcuts, attempt }: { full: boolean; shortcuts: Shortcuts; attempt: (work: Promise<void>) => Promise<boolean> }) {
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
                disabled={!added && full}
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
