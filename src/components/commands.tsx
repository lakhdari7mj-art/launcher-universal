import { invoke, isTauri } from "@tauri-apps/api/core";
import { Bluetooth, BluetoothOff, Coffee, LayoutGrid, Mic, MicOff, Moon, PanelLeft, Sparkles, Sun, ToggleRight, Volume2, VolumeX, Wifi, WifiOff, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { Board, Cell } from "@/components/ui/board";
import { Button } from "@/components/ui/button";
import { TitleIcon } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { SwitchMark } from "@/components/ui/switch-mark";
import type { InterfaceMode } from "@/lib/interface-mode";
import { sound, switches, type Switches } from "@/lib/pc";
import { fill, type Size } from "@/lib/grid";
import { cn } from "@/lib/utils";

/** `paused` : choisies, mais arrêtées le temps d'un jeu. */
export type Animations = { on: boolean; paused: boolean; choose: (on: boolean) => void };
export type InterfaceSwitch = { mode: InterfaceMode; choose: (mode: InterfaceMode) => void };

type Name = keyof Switches;

const COMMANDS: [name: Name, title: string, on: string, off: string, On: LucideIcon, Off: LucideIcon][] = [
  ["sound", "Son", "Activé", "Coupé", Volume2, VolumeX],
  ["mic", "Micro", "Activé", "Coupé", Mic, MicOff],
  ["wifi", "Wi-Fi", "Activé", "Désactivé", Wifi, WifiOff],
  ["bluetooth", "Bluetooth", "Activé", "Désactivé", Bluetooth, BluetoothOff],
  ["dark", "Mode sombre", "Dans tout Windows", "Windows est en clair", Moon, Sun],
  ["awake", "Rester allumé", "Pas de mise en veille", "Veille normale", Coffee, Coffee],
];

export function Commands({ columns, animations, ui }: { columns: number; animations: Animations; ui: InterfaceSwitch }) {
  const { value, failed } = switches.use();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const apply = async (name: Name, on: boolean) => {
    setError(null);
    switches.set((old) => ({ ...old, [name]: on }));
    if (!isTauri()) return;
    try {
      await invoke("set_switch", { name, on });
    } catch (e) {
      setError(`${COMMANDS.find(([n]) => n === name)![1]} : ${e}`);
    }
    void switches.refresh();
    if (name === "sound") void sound.refresh();
  };
  // Une souris ou un clavier Bluetooth ne pourrait plus rallumer ce qu'il vient d'éteindre.
  const toggle = (name: Name, on: boolean) => (name === "bluetooth" && !on ? setAsking(true) : void apply(name, on));

  const cards: CardProps[] = value
    ? [
        ...COMMANDS.flatMap(([name, title, on, off, On, Off]) => {
          const state = value[name];
          return state === null ? [] : [{ title, status: state ? on : off, on: state, Icon: state ? On : Off, onClick: () => toggle(name, !state) }];
        }),
        {
          title: "Animations",
          status: !animations.on ? "Désactivées" : animations.paused ? "En pause pour l’instant" : "Activées dans l’app",
          on: animations.on,
          Icon: Sparkles,
          onClick: () => animations.choose(!animations.on),
        },
        {
          title: "Interface",
          status: ui.mode === "horizon" ? "Mode Horizon" : "Mode Classique",
          on: ui.mode === "horizon",
          Icon: ui.mode === "horizon" ? LayoutGrid : PanelLeft,
          onClick: () => ui.choose(ui.mode === "horizon" ? "classic" : "horizon"),
        },
      ]
    : [];
  const widths = fill(
    cards.map(() => [1, 2]),
    columns,
  );
  return (
    <section className="flex flex-col gap-4.5">
      <h2 className="flex items-center gap-3 text-lg">
        <TitleIcon icon={ToggleRight} />
        Commandes
      </h2>
      {!value && !failed && <Skeleton className="h-30" />}
      {failed && !value && <p className="text-destructive">Windows n’a pas donné l’état des commandes. Nouvel essai dans quelques secondes.</p>}
      {value && (
        <Board>
          {cards.map((card, i) => (
            <Command key={card.title} size={`${widths[i] as 1 | 2}x1`} {...card} />
          ))}
        </Board>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent className="max-w-[min(26rem,calc(100%-2rem))]">
          <DialogTitle>Couper le Bluetooth ?</DialogTitle>
          <DialogDescription>Une souris, un clavier, un casque ou une manette Bluetooth ne marchera plus. Garde une souris ou un clavier avec fil pour le rallumer.</DialogDescription>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Annuler
            </Button>
            <Button
              onClick={() => {
                setAsking(false);
                void apply("bluetooth", false);
              }}
            >
              Couper
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

type CardProps = { title: string; status: string; on: boolean; Icon: LucideIcon; onClick: () => void };

function Command({ size, title, status, on, Icon, onClick }: CardProps & { size: Size }) {
  return (
    <Cell size={size}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        onClick={onClick}
        className="press relative flex h-full cursor-pointer flex-col justify-between rounded-2xl switch-card p-5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <Icon aria-hidden strokeWidth={1.25} className={cn("size-9 shrink-0", !on && "text-foreground/60")} />
        <span className="w-full min-w-0">
          <span className={cn("block truncate text-lg leading-tight font-medium", !on && "text-foreground/80")}>{title}</span>
          <span className={cn("line-clamp-2 text-sm leading-snug", on ? "text-live" : "text-muted-foreground")}>{status}</span>
        </span>
        <SwitchMark on={on} className="absolute top-6 right-5" />
      </button>
    </Cell>
  );
}
