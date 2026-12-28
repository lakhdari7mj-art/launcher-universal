import { Crossfade } from "@/components/effects/crossfade";
import { Particles } from "@/components/effects/particles";
import { Sky } from "@/components/effects/sky";
import type { Game } from "@/lib/library";
import { useLook } from "@/lib/look";

/** Un fond presque noir, à peine teinté par le jeu affiché. */
export function Ambiance({ game }: { game?: Game }) {
  const look = useLook(game?.id);
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-background">
      <Crossfade id={look?.id ?? ""}>{look && <Sky look={look} />}</Crossfade>
      {look && <Particles colors={look.lights} />}
    </div>
  );
}
