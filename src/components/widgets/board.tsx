import { Activity, CalendarClock, CloudSun, LayoutGrid, Music, NotebookPen, Timer } from "lucide-react";
import { useState } from "react";

import { Board, Cell } from "@/components/ui/board";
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
import { fill } from "@/lib/grid";

const WIDGETS = [
  ["weather", "Météo", CloudSun],
  ["music", "Musique et son", Music],
  ["pc", "Ton PC", Activity],
  ["ahead", "À venir", CalendarClock],
  ["timer", "Minuteur", Timer],
  ["notes", "Notes", NotebookPen],
] as const;
type Widget = (typeof WIDGETS)[number][0];

/** Une petite case, ou davantage pour finir la ligne. Les autres en demandent au moins deux. */
const SMALL: Widget[] = ["weather", "pc"];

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

type Props = {
  /** Les colonnes de ce groupe. */
  columns: number;
  hidden: Widget[];
  spotify: SpotifyState;
  weather: WeatherState;
  timer: TimerState;
  /** `null` : cette liste est déjà affichée en grand ailleurs. */
  ahead: Ahead[] | null;
  loading: boolean;
  onOpenTab: (tab: "pc" | Ahead["tab"]) => void;
};

/** De petites cases de la grille, qui remplissent chaque ligne. */
export function WidgetsBoard({ columns, hidden, spotify, weather, timer, ahead, loading, onOpenTab }: Props) {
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
  const widths = fill(shown.map(([id]) => (SMALL.includes(id) ? [1, 2, 4] : [2, 4])), columns, columns === 6 ? 4 : undefined);
  return (
    <section aria-label="Widgets" className="shrink-0">
      <Board columns={columns}>
        {shown.map(([id], i) => (
          <Cell key={id} size={`${widths[i] as 1 | 2 | 4}x1`}>
            {views[id]}
          </Cell>
        ))}
      </Board>
    </section>
  );
}
