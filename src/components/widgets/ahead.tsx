import { CalendarClock, ChevronRight } from "lucide-react";

import { KINDS } from "@/components/planning-items";
import { Tile } from "@/components/widgets/tile";
import type { Ahead } from "@/lib/ahead";
import { SECTION_THEMES } from "@/lib/theme";

/** Ce qui arrive, une ligne chacun. Sur un écran très large, la même carte en montre davantage. */
export function AheadTile({ list, loading, max = 4, onOpen }: { list: Ahead[]; loading: boolean; max?: number; onOpen: (tab: Ahead["tab"]) => void }) {
  return (
    <Tile
      Icon={CalendarClock}
      tint={SECTION_THEMES.planning.accent}
      title="À venir"
      action={
        <button type="button" aria-label="Ouvrir le planning" onClick={() => onOpen("planning")} className="press grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring">
          <ChevronRight aria-hidden className="size-4.5" />
        </button>
      }
    >
      {list.length > 0 ? (
        <ul className="-mx-1.5 scroll-area flex min-h-0 flex-1 flex-col">
          {list.slice(0, max).map(({ key, kind, title, when, tab }) => {
            const { Icon, color, label } = KINDS[kind];
            return (
              <li key={key}>
                <button type="button" onClick={() => onOpen(tab)} className="press flex h-7.5 w-full cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-left text-sm outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
                  <Icon aria-label={label} strokeWidth={1.7} className="size-4 shrink-0" style={{ color }} />
                  <span className="min-w-0 flex-1 truncate">{title}</span>
                  <span className="max-w-[45%] shrink-0 truncate text-foreground/75 tabular-nums">{when}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="my-auto text-sm text-muted-foreground">{loading ? "Je regarde tes mails et ton agenda…" : "Aucun rendez-vous, paiement ou colis daté."}</p>
      )}
    </Tile>
  );
}
