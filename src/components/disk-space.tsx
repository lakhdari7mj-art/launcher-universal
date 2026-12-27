import { HardDrive } from "lucide-react";
import { Popover } from "radix-ui";

import { StoreIcon } from "@/components/store-icon";
import { Button } from "@/components/ui/button";
import { formatSize } from "@/lib/format";
import type { Game, Library } from "@/lib/library";
import { cn } from "@/lib/utils";

/** Sous ce seuil, le bouton prévient que le disque est presque plein. */
const LOW = 0.1;

type Drive = Library["drives"][number];

function DriveBar({ drive, games }: { drive: Drive; games: Game[] }) {
  const used = drive.total - drive.free;
  const inGames = Math.min(
    used,
    games.reduce((sum, g) => sum + (g.drive === drive.name ? (g.sizeBytes ?? 0) : 0), 0),
  );
  const percent = (bytes: number) => `${(bytes / drive.total) * 100}%`;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex justify-between gap-3">
        <strong className="font-semibold">Disque {drive.name}</strong>
        <span className={cn(drive.free / drive.total < LOW && "text-destructive")}>{formatSize(drive.free)} libres</span>
      </p>
      <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-secondary">
        <div className="bg-primary" style={{ width: percent(inGames) }} />
        <div className="bg-foreground/45" style={{ width: percent(used - inGames) }} />
      </div>
      <p className="text-sm text-muted-foreground">
        {formatSize(inGames)} de jeux et {formatSize(used - inGames)} d’autres fichiers, sur {formatSize(drive.total)}
      </p>
    </div>
  );
}

/** L'espace disque, sur demande. Il ne se signale de lui-même que s'il manque de la place. */
export function DiskSpace({ drives, games }: { drives: Drive[]; games: Game[] }) {
  if (drives.length === 0) return null;
  const low = drives.some((d) => d.free / d.total < LOW);
  const largest = games
    .filter((g) => g.sizeBytes)
    .sort((a, b) => b.sizeBytes! - a.sizeBytes!)
    .slice(0, 5);
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button
          variant="ghost"
          size={low ? "default" : "icon"}
          aria-label={low ? undefined : "Espace disque"}
          title="Espace disque"
          className={cn("h-12 rounded-[14px]", low ? "text-destructive" : "w-12")}
        >
          <HardDrive className="size-5!" />
          {low && "Disque presque plein"}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className="z-50 flex w-90 max-w-[calc(100vw-2rem)] origin-(--radix-popover-content-transform-origin) flex-col gap-5 rounded-xl border bg-popover p-5 shadow-2xl outline-none backdrop-blur-2xl duration-200 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:zoom-out-95 motion-safe:data-[state=open]:zoom-in-95"
        >
          {drives.map((drive) => (
            <DriveBar key={drive.name} drive={drive} games={games} />
          ))}
          {largest.length > 0 && (
            <div>
              <h3 className="mb-2 text-base">Les plus gros jeux</h3>
              <ul className="flex flex-col gap-1.5 text-[15px]">
                {largest.map((g) => (
                  <li key={g.id} className="flex items-center gap-2">
                    <StoreIcon store={g.store} className="text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{g.name}</span>
                    <span className="text-muted-foreground">{formatSize(g.sizeBytes!)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
