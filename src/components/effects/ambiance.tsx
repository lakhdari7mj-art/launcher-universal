import { useMemo } from "react";

import { Crossfade } from "@/components/effects/crossfade";
import { Particles } from "@/components/effects/particles";
import { Sky } from "@/components/effects/sky";
import type { InterfaceMode } from "@/lib/interface-mode";
import type { Game } from "@/lib/library";
import { useLook } from "@/lib/look";

/** Un fond anthracite profond, teinté avec retenue par le jeu affiché et l'univers actif. */
export function Ambiance({ game, tint }: { game?: Game; tint?: string; mode?: InterfaceMode }) {
  const look = useLook(game?.id);
  const particleColors = useMemo(() => {
    if (!look) return null;
    return tint ? [tint, ...look.lights.slice(0, 2)] : look.lights;
  }, [look, tint]);

  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-background">
      <Crossfade id={`${look?.id ?? ""}:${tint ?? ""}`}>{look && <Sky look={look} tint={tint} />}</Crossfade>
      {particleColors && <Particles colors={particleColors} />}
    </div>
  );
}
