import { File, Folder, Globe, Pencil, Plus, Search, X } from "lucide-react";
import { motion, Reorder, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

const DOCK_BASE = 48;
const DOCK_MAX = 68;
const DOCK_DIST = 135;

/**
 * Dock flottant en bas d'écran façon macOS : agrandissement fluide au survol de la souris
 * (physique ressort), glisser-déposer pour réorganiser les icônes, infobulle vitrée et ajout rapide.
 */
export function ShortcutsDock({ shortcuts }: { shortcuts: Shortcuts }) {
  const { list } = shortcuts;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState<Shortcut[]>(() => list ?? []);
  const dragging = useRef(false);
  const latestOrder = useRef<number[]>([]);
  const mouseX = useMotionValue(Infinity);
  const attempt = (work: Promise<void>) => void work.catch((e) => toast(String(e), { tone: "error" }));

  useEffect(() => {
    if (list && !dragging.current) {
      setItems(list);
      latestOrder.current = list.map((s) => s.id);
    }
  }, [list]);

  if (!list) return null;
  const ids = items.map((s) => s.id);
  const full = list.length >= MAX_SHORTCUTS;

  const commitOrder = () => {
    const nextIds = latestOrder.current;
    const prevIds = list.map((s) => s.id);
    if (nextIds.length === prevIds.length && nextIds.some((id, i) => id !== prevIds[i])) {
      attempt(shortcuts.arrange(nextIds));
    }
  };

  return (
    // Un peu réduit dans une fenêtre étroite : dix raccourcis tiennent toujours.
    <div className="@container pointer-events-none absolute inset-x-0 bottom-4 z-35 flex justify-center px-4">
      <nav
        aria-label="Dock de raccourcis"
        onMouseMove={(e) => {
          // Immobile sans animations, pendant un jeu ou pendant un glisser-déposer.
          if (!dragging.current && !document.documentElement.matches(".still, .light")) {
            mouseX.set(e.pageX);
          }
        }}
        onMouseLeave={() => mouseX.set(Infinity)}
        className="pointer-events-auto flex h-[68px] max-w-full items-end gap-2.5 rounded-[24px] bg-[#0f1626]/96 px-3.5 pb-2.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_0_0_1px_rgb(255_255_255/0.09),0_22px_54px_-14px_rgb(0_0_0/0.88)] @max-[780px]:[zoom:0.72] @max-[560px]:[zoom:0.5]"
      >
        <Reorder.Group
          axis="x"
          values={items}
          onReorder={(next) => {
            setItems(next);
            latestOrder.current = next.map((s) => s.id);
          }}
          className="flex items-end gap-2.5"
        >
          {items.map((s) => (
            <DockItem
              key={s.id}
              shortcut={s}
              mouseX={mouseX}
              editing={editing}
              onDragState={(active) => {
                dragging.current = active;
                if (active) mouseX.set(Infinity);
                else commitOrder();
              }}
              onOpen={() => attempt(shortcuts.open(s))}
              onRemove={() => attempt(shortcuts.arrange(ids.filter((id) => id !== s.id)))}
            />
          ))}
        </Reorder.Group>

        {items.length > 0 && <span aria-hidden className="mx-0.5 mb-2.5 h-7 w-px shrink-0 bg-white/14" />}

        <DockActionButton
          mouseX={mouseX}
          label="Ajouter un raccourci"
          hint={full ? `${MAX_SHORTCUTS} raccourcis au plus` : undefined}
          disabled={full}
          onClick={() => setAdding(true)}
        >
          <Plus strokeWidth={1.9} className="size-5 text-white/85" />
        </DockActionButton>

        {items.length > 0 && (
          <DockActionButton
            mouseX={mouseX}
            label={editing ? "Terminer la modification" : "Retirer un raccourci"}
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
  onDragState,
  onOpen,
  onRemove,
}: {
  shortcut: Shortcut;
  mouseX: MotionValue<number>;
  editing: boolean;
  onDragState: (active: boolean) => void;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const justDragged = useRef(false);
  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds) return Infinity;
    return val - bounds.x - bounds.width / 2;
  });
  const targetSize = useTransform(distance, [-DOCK_DIST, 0, DOCK_DIST], [DOCK_BASE, DOCK_MAX, DOCK_BASE]);
  const size = useSpring(targetSize, { mass: 0.14, stiffness: 280, damping: 20 });

  return (
    <Reorder.Item
      ref={ref}
      value={shortcut}
      dragListener
      dragElastic={0.12}
      whileDrag={{ scale: 1.08, zIndex: 20 }}
      onDragStart={() => {
        justDragged.current = true;
        onDragState(true);
      }}
      onDragEnd={() => {
        onDragState(false);
        window.setTimeout(() => {
          justDragged.current = false;
        }, 120);
      }}
      style={{ width: size, height: size }}
      className="group relative flex shrink-0 cursor-grab items-center justify-center active:cursor-grabbing"
    >
      {/* Infobulle vitrée au survol */}
      {!editing && (
        <span
          aria-hidden
          className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-[#0d1424] px-2.5 py-1 text-xs font-medium text-white/95 opacity-0 shadow-[0_8px_20px_-6px_rgb(0_0_0/0.8)] ring-1 ring-inset ring-white/14 transition-[opacity,transform] duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100"
        >
          {shortcut.name}
        </span>
      )}

      <motion.button
        type="button"
        aria-label={shortcut.name}
        disabled={editing}
        whileTap={editing ? undefined : { scale: 0.9 }}
        onClick={() => {
          if (justDragged.current) return;
          onOpen();
        }}
        className="relative grid size-full cursor-pointer place-items-center bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-xl disabled:cursor-grab"
      >
        <Icon
          key={shortcut.target}
          load={() => shortcutIcon(shortcut)}
          name={shortcut.name}
          kind={shortcut.kind}
          className="size-[88%] rounded-[12px] drop-shadow-[0_6px_14px_rgb(0_0_0/0.55)]"
        />
      </motion.button>

      {editing && (
        <button
          type="button"
          aria-label={`Retirer ${shortcut.name}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="press absolute -top-1.5 -right-1 z-10 grid size-5 cursor-pointer place-items-center rounded-full bg-popover text-destructive ring-1 ring-white/25 hover:bg-destructive hover:text-white"
        >
          <X className="size-3" />
        </button>
      )}
    </Reorder.Item>
  );
}

function DockActionButton({
  mouseX,
  label,
  hint = label,
  disabled,
  active,
  onClick,
  children,
}: {
  mouseX: MotionValue<number>;
  label: string;
  hint?: string;
  disabled?: boolean;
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
        className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-[#0d1424] px-2.5 py-1 text-xs font-medium text-white/95 opacity-0 shadow-[0_8px_20px_-6px_rgb(0_0_0/0.8)] ring-1 ring-inset ring-white/14 transition-[opacity,transform] duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100"
      >
        {hint}
      </span>
      <motion.button
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        whileTap={disabled ? undefined : { scale: 0.9 }}
        onClick={onClick}
        className={cn(
          "grid size-full cursor-pointer place-items-center rounded-[15px] disabled:cursor-default disabled:opacity-35 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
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
          {full ? `Ton dock est plein : ${MAX_SHORTCUTS} raccourcis au plus.` : "Le crayon du dock permet de déplacer ou de retirer une icône."}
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
