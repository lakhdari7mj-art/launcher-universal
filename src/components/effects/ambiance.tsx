import { useEffect } from "react";

import { Crossfade } from "@/components/effects/crossfade";
import { Particles } from "@/components/effects/particles";
import { Sky } from "@/components/effects/sky";
import type { Game } from "@/lib/library";
import { useLook } from "@/lib/look";

/** Le fond de l'app prend les couleurs du jeu affiché. */
export function Ambiance({ game }: { game?: Game }) {
  const look = useLook(game?.id);
  // Les panneaux portent la même image floue : ils sont opaques, donc les particules passent derrière.
  useEffect(() => {
    if (look) document.documentElement.style.setProperty("--look", look.background);
  }, [look]);
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-background">
      <Crossfade id={look?.background ?? ""}>{look && <Sky look={look} />}</Crossfade>
      {look && <Particles colors={look.lights} />}
    </div>
  );
}
