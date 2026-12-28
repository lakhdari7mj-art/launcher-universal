import { Activity, CalendarClock, CloudSun, LayoutGrid, Music, NotebookPen, Timer } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { PcTile } from "@/components/perf";
import { Menu, MenuCheck, MenuContent, MenuTrigger } from "@/components/ui/menu";
import { AheadTile } from "@/components/widgets/ahead";
import { MusicTile } from "@/components/widgets/music";
import { NotesTile } from "@/components/widgets/notes";
import { TimerTile } from "@/components/widgets/timer";
import { WeatherTile } from "@/components/widgets/weather";
import type { Ahead } from "@/lib/ahead";
import type { SpotifyState } from "@/lib/spotify";
import { load, store } from "@/lib/storage";
import type { TimerState } from "@/lib/timer";
import type { WeatherState } from "@/lib/weather";
import { cn } from "@/lib/utils";

const WIDGETS = [
  ["weather", "Météo", CloudSun],
  ["music", "Musique et son", Music],
  ["pc", "Ton PC", Activity],
  ["ahead", "À venir", CalendarClock],
  ["timer", "Minuteur", Timer],
  ["notes", "Notes", NotebookPen],
] as const;
type Widget = (typeof WIDGETS)[number][0];

/** Peu utiles à tout le monde : à ajouter depuis le bouton « Widgets ». */
const HIDDEN: Widget[] = ["timer", "notes"];

/** Les widgets masqués sont notés, pas ceux affichés : un nouveau widget se montre de lui-même. */
export function useWidgets() {
  const [hidden, setHidden] = useState<Widget[]>(() => load("widgets-hidden", HIDDEN));
  const toggle = (widget: Widget, on: boolean) => {
    const next = on ? hidden.filter((w) => w !== widget) : [...hidden, widget];
    store("widgets-hidden", next);
    setHidden(next);
  };
  return { hidden, toggle };
}

export function WidgetsMenu({ hidden, toggle }: ReturnType<typeof useWidgets>) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="secondary" size="sm">
          <LayoutGrid /> Widgets
        </Button>
      </MenuTrigger>
      <MenuContent>
        {WIDGETS.map(([id, label, Icon]) => (
          <MenuCheck key={id} checked={!hidden.includes(id)} onCheckedChange={(on) => toggle(id, on === true)}>
            <span className="flex items-center gap-2.5">
              <Icon aria-hidden strokeWidth={1.5} className="size-4.5 text-ring" />
              {label}
            </span>
          </MenuCheck>
        ))}
      </MenuContent>
    </Menu>
  );
}

type Board = {
  hidden: Widget[];
  spotify: SpotifyState;
  weather: WeatherState;
  timer: TimerState;
  /** `null` : cette liste est déjà affichée en grand ailleurs. */
  ahead: Ahead[] | null;
  loading: boolean;
  onOpenTab: (tab: "pc" | Ahead["tab"]) => void;
};

/** De petites cases, toutes de la même hauteur. À une ou deux, elles gardent leur taille au lieu de remplir la ligne. */
export function WidgetsBoard({ hidden, spotify, weather, timer, ahead, loading, onOpenTab }: Board) {
  const views: Record<Widget, React.ReactNode> = {
    weather: <WeatherTile state={weather} />,
    music: <MusicTile spotify={spotify} />,
    pc: <PcTile onOpen={() => onOpenTab("pc")} />,
    ahead: ahead && <AheadTile list={ahead} loading={loading} onOpen={onOpenTab} />,
    timer: <TimerTile timer={timer} />,
    notes: <NotesTile />,
  };
  const shown = WIDGETS.filter(([id]) => !hidden.includes(id) && views[id]);
  if (shown.length === 0) return null;
  return (
    <section aria-label="Widgets" className={cn("grid shrink-0 auto-rows-[184px] gap-4", shown.length > 2 ? "grid-cols-[repeat(auto-fit,minmax(min(100%,270px),1fr))]" : "grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))]")}>
      {shown.map(([id]) => (
        <div key={id} className="grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
          {views[id]}
        </div>
      ))}
    </section>
  );
}
