import { CloudSun, LayoutGrid, Music, NotebookPen, Timer } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Menu, MenuCheck, MenuContent, MenuTrigger } from "@/components/ui/menu";
import { MusicWidget } from "@/components/widgets/music";
import { NotesWidget } from "@/components/widgets/notes";
import { TimerWidget } from "@/components/widgets/timer";
import { WeatherWidget } from "@/components/widgets/weather";
import type { SpotifyState } from "@/lib/spotify";
import { load, store } from "@/lib/storage";
import type { TimerState } from "@/lib/timer";
import type { WeatherState } from "@/lib/weather";

const WIDGETS = [
  ["weather", "Météo", CloudSun],
  ["music", "Musique et son", Music],
  ["timer", "Minuteur", Timer],
  ["notes", "Notes", NotebookPen],
] as const;
type Widget = (typeof WIDGETS)[number][0];

/** Les widgets masqués sont notés, pas ceux affichés : un nouveau widget se montre de lui-même. */
export function useWidgets() {
  const [hidden, setHidden] = useState<Widget[]>(() => load("widgets-hidden", []));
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

export function WidgetsBoard({ hidden, spotify, weather, timer }: { hidden: Widget[]; spotify: SpotifyState; weather: WeatherState; timer: TimerState }) {
  const views: Record<Widget, React.ReactNode> = {
    weather: <WeatherWidget state={weather} />,
    music: <MusicWidget spotify={spotify} />,
    timer: <TimerWidget timer={timer} />,
    notes: <NotesWidget />,
  };
  const shown = WIDGETS.filter(([id]) => !hidden.includes(id));
  if (shown.length === 0) return null;
  return (
    <section aria-label="Widgets" className="grid shrink-0 grid-cols-[repeat(auto-fit,minmax(min(100%,265px),1fr))] gap-5 *:min-h-96">
      {shown.map(([id]) => (
        <div key={id} className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
          {views[id]}
        </div>
      ))}
    </section>
  );
}
