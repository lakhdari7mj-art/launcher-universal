import { ChevronLeft, ChevronRight, File, Folder, Globe, Pencil, Plus, Rocket, Search, X } from "lucide-react";
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";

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

const TILE = "press flex w-full cursor-pointer flex-col items-center gap-2 rounded-xl px-0.5 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring";
const PLATE = "grid size-16 place-items-center rounded-[22px] control";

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
    <Card className={cn("rounded-2xl p-6", className)}>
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
                className={cn(TILE, "enabled:hover:bg-white/6 disabled:cursor-default")}
              >
                <span className={PLATE}>
                  <Icon key={s.target} load={() => shortcutIcon(s)} name={s.name} kind={s.kind} className="size-10" />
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
                  <Round label={`Reculer ${s.name}`} disabled={i === 0} onClick={() => move(i, -1)} Icon={ChevronLeft} className="top-19 right-[calc(50%+3px)]" />
                  <Round label={`Avancer ${s.name}`} disabled={i === ids.length - 1} onClick={() => move(i, 1)} Icon={ChevronRight} className="top-19 left-[calc(50%+3px)]" />
                </>
              )}
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setAdding(true)} className={cn(TILE, "text-foreground/80 hover:text-foreground")}>
              <span className="grid size-16 place-items-center rounded-[22px] border border-dashed border-white/30">
                <Plus aria-hidden strokeWidth={1.6} className="size-7" />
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

const DOCK_BASE = 48;
const DOCK_MAX = 68;
const DOCK_DIST = 135;

/**
 * Dock flottant en bas d'écran façon macOS : agrandissement fluide au survol de la souris
 * (physique ressort), infobulle vitrée, ajout rapide et édition sur place.
 */
export function ShortcutsDock({ shortcuts, className }: { shortcuts: Shortcuts; className?: string }) {
  const { list } = shortcuts;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mouseX = useMotionValue(Infinity);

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

  if (!list) return null;

  return (
    <div className={cn("pointer-events-none fixed inset-x-0 bottom-4 z-35 flex flex-col items-center gap-2 px-4", className)}>
      {error && (
        <p role="alert" className="pointer-events-auto rounded-full bg-popover/95 px-3.5 py-1 text-xs text-destructive ring-1 ring-destructive/40 backdrop-blur-xl">
          {error}
        </p>
      )}
      <nav
        aria-label="Dock de raccourcis"
        onMouseMove={(e) => {
          if (!document.documentElement.classList.contains("still")) {
            mouseX.set(e.pageX);
          }
        }}
        onMouseLeave={() => mouseX.set(Infinity)}
        className="pointer-events-auto flex h-[68px] max-w-full items-end gap-2.5 rounded-[24px] bg-[#0b1120]/78 px-3.5 pb-2.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_0_0_1px_rgb(255_255_255/0.09),0_22px_54px_-14px_rgb(0_0_0/0.88)] backdrop-blur-2xl"
      >
        {list.map((s, i) => (
          <DockItem
            key={s.id}
            shortcut={s}
            mouseX={mouseX}
            editing={editing}
            canLeft={i > 0}
            canRight={i < list.length - 1}
            onOpen={() => attempt(shortcuts.open(s))}
            onRemove={() => attempt(shortcuts.arrange(ids.filter((id) => id !== s.id)))}
            onMoveLeft={() => move(i, -1)}
            onMoveRight={() => move(i, 1)}
          />
        ))}

        {list.length > 0 && <span aria-hidden className="mx-0.5 mb-2.5 h-7 w-px shrink-0 bg-white/14" />}

        <DockActionButton
          mouseX={mouseX}
          label="Ajouter un raccourci"
          onClick={() => setAdding(true)}
        >
          <Plus strokeWidth={1.9} className="size-5 text-white/85" />
        </DockActionButton>

        {list.length > 0 && (
          <DockActionButton
            mouseX={mouseX}
            label={editing ? "Terminer la modification" : "Réorganiser les raccourcis"}
            active={editing}
            onClick={() => setEditing((v) => !v)}
          >
            <Pencil strokeWidth={1.75} className="size-4 text-white/80" />
          </DockActionButton>
        )}
      </nav>
      <AddDialog open={adding} onOpenChange={setAdding} shortcuts={shortcuts} />
    </div>
  );
}

function DockItem({
  shortcut,
  mouseX,
  editing,
  canLeft,
  canRight,
  onOpen,
  onRemove,
  onMoveLeft,
  onMoveRight,
}: {
  shortcut: Shortcut;
  mouseX: MotionValue<number>;
  editing: boolean;
  canLeft: boolean;
  canRight: boolean;
  onOpen: () => void;
  onRemove: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds) return Infinity;
    return val - bounds.x - bounds.width / 2;
  });
  const targetSize = useTransform(distance, [-DOCK_DIST, 0, DOCK_DIST], [DOCK_BASE, DOCK_MAX, DOCK_BASE]);
  const size = useSpring(targetSize, { mass: 0.14, stiffness: 280, damping: 20 });

  return (
    <motion.div
      ref={ref}
      style={{ width: size, height: size }}
      className="group relative flex shrink-0 items-center justify-center"
    >
      {/* Infobulle vitrée au survol */}
      {!editing && (
        <span
          aria-hidden
          className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-[#0d1424]/92 px-2.5 py-1 text-xs font-medium text-white/95 opacity-0 shadow-[0_8px_20px_-6px_rgb(0_0_0/0.8)] ring-1 ring-inset ring-white/14 backdrop-blur-xl transition-[opacity,transform] duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100"
        >
          {shortcut.name}
        </span>
      )}

      <motion.button
        type="button"
        aria-label={shortcut.name}
        disabled={editing}
        whileTap={editing ? undefined : { scale: 0.9 }}
        onClick={onOpen}
        className={cn(
          "relative grid size-full cursor-pointer place-items-center overflow-hidden rounded-[15px] bg-white/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.22),inset_0_0_0_1px_rgb(255_255_255/0.1),0_10px_24px_-10px_rgb(0_0_0/0.75)] outline-none transition-colors duration-150 hover:bg-white/[0.14] focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default",
          editing && "ring-1 ring-white/25",
        )}
      >
        <Icon key={shortcut.target} load={() => shortcutIcon(shortcut)} name={shortcut.name} kind={shortcut.kind} className="size-[72%] rounded-[10px]" />
      </motion.button>

      {editing && (
        <>
          <button
            type="button"
            aria-label={`Retirer ${shortcut.name}`}
            onClick={onRemove}
            className="press absolute -top-2 -right-1.5 z-10 grid size-5 cursor-pointer place-items-center rounded-full bg-popover text-destructive ring-1 ring-white/25 hover:bg-destructive hover:text-white"
          >
            <X className="size-3" />
          </button>
          <div className="absolute -bottom-2 inset-x-0 z-10 flex justify-center gap-0.5">
            {canLeft && (
              <button
                type="button"
                aria-label={`Reculer ${shortcut.name}`}
                onClick={onMoveLeft}
                className="press grid size-4.5 cursor-pointer place-items-center rounded-full bg-popover text-white/85 ring-1 ring-white/20 hover:bg-white/20"
              >
                <ChevronLeft className="size-3" />
              </button>
            )}
            {canRight && (
              <button
                type="button"
                aria-label={`Avancer ${shortcut.name}`}
                onClick={onMoveRight}
                className="press grid size-4.5 cursor-pointer place-items-center rounded-full bg-popover text-white/85 ring-1 ring-white/20 hover:bg-white/20"
              >
                <ChevronRight className="size-3" />
              </button>
            )}
          </div>
        </>
      )}
    </motion.div>
  );
}

function DockActionButton({
  mouseX,
  label,
  active,
  onClick,
  children,
}: {
  mouseX: MotionValue<number>;
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds) return Infinity;
    return val - bounds.x - bounds.width / 2;
  });
  const targetSize = useTransform(distance, [-DOCK_DIST, 0, DOCK_DIST], [DOCK_BASE, 60, DOCK_BASE]);
  const size = useSpring(targetSize, { mass: 0.14, stiffness: 280, damping: 20 });

  return (
    <motion.div ref={ref} style={{ width: size, height: size }} className="group relative flex shrink-0 items-center justify-center">
      <span
        aria-hidden
        className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-[#0d1424]/92 px-2.5 py-1 text-xs font-medium text-white/95 opacity-0 shadow-[0_8px_20px_-6px_rgb(0_0_0/0.8)] ring-1 ring-inset ring-white/14 backdrop-blur-xl transition-[opacity,transform] duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100"
      >
        {label}
      </span>
      <motion.button
        type="button"
        aria-label={label}
        aria-pressed={active}
        whileTap={{ scale: 0.9 }}
        onClick={onClick}
        className={cn(
          "grid size-full cursor-pointer place-items-center rounded-[15px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
          active
            ? "bg-white/22 text-white ring-1 ring-inset ring-white/35"
            : "bg-white/[0.06] text-white/80 ring-1 ring-inset ring-white/10 hover:bg-white/[0.14] hover:text-white",
        )}
      >
        {children}
      </motion.button>
    </motion.div>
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
