import { invoke, isTauri } from "@tauri-apps/api/core";
import { CalendarDays, Clock, Download, FolderDown, Gamepad2, Gauge, Mail, Mic, Music, Package, PanelTop, Tag, Timer, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Board, Cell } from "@/components/ui/board";
import { Button } from "@/components/ui/button";
import { TitleIcon } from "@/components/ui/card";
import { SwitchMark } from "@/components/ui/switch-mark";
import { snoozed, useIslandSettings, useSnooze, type Info } from "@/lib/island";
import { load, store } from "@/lib/storage";
import { cn } from "@/lib/utils";

const INFOS: [info: Info, title: string, detail: string, Icon: LucideIcon][] = [
  ["music", "Musique", "Le titre en cours et tes playlists", Music],
  ["timer", "Minuteur", "Tant qu’il tourne", Timer],
  ["event", "Rendez-vous", "15 minutes avant", CalendarDays],
  ["parcel", "Colis", "Quand il est en livraison", Package],
  ["mail", "Mails importants", "Quand un nouveau mail attend une action", Mail],
  ["download", "Téléchargements", "Quand Steam télécharge", Download],
  ["shelf", "Fichiers de côté", "Glisse un fichier dessus", FolderDown],
  ["mic", "Micro", "Quand une app t’écoute", Mic],
  ["deal", "Promos", "Quand un jeu souhaité baisse", Tag],
  ["game", "Pendant un jeu", "Images par seconde et mesures", Gamepad2],
];
const FOCUS = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring";

/** L'îlot en haut de l'écran : le couper, le rouvrir, choisir ce qu'il montre. */
export function IslandPanel() {
  const [settings, set] = useIslandSettings();
  const [snooze, setSnooze] = useSnooze();
  const { on, off, clock = true } = settings;
  // L'heure n'est pas une vue : elle accompagne toutes les autres.
  const switches = [
    { key: "clock", title: "Heure", detail: "À côté de chaque info, même en jeu", Icon: Clock, shown: clock, turn: () => set({ ...settings, clock: !clock }) },
    ...INFOS.map(([info, title, detail, Icon]) => {
      const shown = !off.includes(info);
      return { key: info, title, detail, Icon, shown, turn: () => set({ ...settings, off: shown ? [...off, info] : off.filter((i) => i !== info) }) };
    }),
  ];
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!snooze) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [snooze]);
  const closed = on && snoozed(snooze, true, now) ? snooze : null;
  return (
    <section className="flex flex-col gap-4.5">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-lg">
          <TitleIcon icon={PanelTop} />
          Îlot en haut de l’écran
        </h2>
        <div className="flex flex-wrap items-center gap-4">
          {closed && (
            <>
              <span className="text-muted-foreground">
                {"game" in closed ? "Fermé pour cette partie" : `Fermé jusqu’à ${new Date(closed.until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`}
              </span>
              <Button variant="secondary" size="sm" onClick={() => setSnooze(null)}>
                Le rouvrir
              </Button>
            </>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Îlot en haut de l’écran"
            onClick={() => set({ ...settings, on: !on })}
            className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1", FOCUS)}
          >
            {on ? "Activé" : "Coupé"}
            <SwitchMark on={on} />
          </button>
        </div>
      </div>
      {on && (
        <Board>
          {switches.map(({ key, title, detail, Icon, shown, turn }) => (
            <Cell key={key} size="2x½">
              <button
                type="button"
                role="switch"
                aria-checked={shown}
                aria-label={title}
                onClick={turn}
                className={cn("press switch-card relative flex h-full cursor-pointer items-center gap-4 rounded-2xl px-5 py-3.5 text-left", FOCUS)}
              >
                <Icon aria-hidden strokeWidth={1.4} className={cn("size-6 shrink-0", !shown && "text-foreground/60")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block leading-tight font-medium", !shown && "text-foreground/80")}>{title}</span>
                  <span className="text-sm leading-snug text-muted-foreground">{detail}</span>
                </span>
                <SwitchMark on={shown} />
              </button>
            </Cell>
          ))}
        </Board>
      )}
      {on && !off.includes("game") && <FramesAccess />}
    </section>
  );
}

type Access = "ready" | "missing" | "busy" | "asked" | "failed";

/** Windows garde le comptage des images pour un groupe de comptes : la personne l'accorde une fois, puis rouvre sa session. */
function FramesAccess() {
  const [access, setAccess] = useState<Access | null>(null);
  useEffect(() => {
    let current = true;
    const read = isTauri() ? invoke<boolean>("frames_allowed") : Promise.resolve(false);
    void read.then((yes) => current && setAccess(yes ? "ready" : load("frames-asked", false) ? "asked" : "missing"), () => null);
    return () => {
      current = false;
    };
  }, []);
  if (access === null || access === "ready") return null;
  const ask = () => {
    setAccess("busy");
    invoke("allow_frames").then(
      () => {
        store("frames-asked", true);
        setAccess("asked");
      },
      () => setAccess("failed"),
    );
  };
  return (
    <div className="glass flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl px-5 py-4">
      <Gauge aria-hidden strokeWidth={1.4} className="size-6 shrink-0 text-live" />
      <p className="min-w-0 flex-1 basis-64 text-sm leading-snug" role={access === "failed" ? "alert" : undefined}>
        <span className="block text-base font-medium">Images par seconde pendant un jeu</span>
        {access === "asked"
          ? "C’est accordé. Déconnecte-toi de Windows puis reconnecte-toi, ou redémarre le PC, pour que ça marche."
          : access === "failed"
            ? "Windows n’a pas donné l’accord. Tu peux réessayer."
            : "Windows demande ton accord une seule fois. L’app compte les images depuis Windows, sans toucher au jeu."}
      </p>
      <Button variant="secondary" disabled={access === "busy" || !isTauri()} onClick={ask}>
        {access === "busy" ? "Windows te demande…" : access === "missing" ? "Activer les FPS" : "Redemander"}
      </Button>
    </div>
  );
}
