import { useMemo } from "react";

import { Crossfade } from "@/components/effects/crossfade";
import { Particles } from "@/components/effects/particles";
import { Sky } from "@/components/effects/sky";
import { GameArt } from "@/components/game-art";
import type { InterfaceMode } from "@/lib/interface-mode";
import type { Game } from "@/lib/library";
import { useLook } from "@/lib/look";

/** Un fond anthracite profond (Classique) ou plein écran atmosphérique (Horizon), teinté avec retenue. */
export function Ambiance({ game, tint, mode = "classic" }: { game?: Game; tint?: string; mode?: InterfaceMode }) {
  const look = useLook(game?.id);
  const particleColors = useMemo(() => {
    if (!look) return null;
    return tint ? [tint, ...look.lights.slice(0, 2)] : look.lights;
  }, [look, tint]);

  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-background">
      {mode === "horizon" && game ? (
        <>
          <div className="absolute inset-0 opacity-55">
            <Crossfade id={`horizon-bg:${game.id}`} zoom>
              <GameArt game={game} hero className="size-full scale-105 object-cover" />
            </Crossfade>
          </div>
          {/* Vignette cinématique profonde : garde l'en-tête et les cartes parfaitement lisibles */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgb(6 10 20 / 0.72) 0%, rgb(7 11 22 / 0.36) 28%, rgb(7 11 20 / 0.84) 64%, rgb(6 9 17 / 0.98) 100%)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(85% 75% at 72% 18%, transparent 0%, rgb(6 10 19 / 0.62) 72%, rgb(5 8 15 / 0.88) 100%)",
            }}
          />
        </>
      ) : (
        <Crossfade id={`${look?.id ?? ""}:${tint ?? ""}`}>{look && <Sky look={look} tint={tint} />}</Crossfade>
      )}
      {particleColors && <Particles colors={particleColors} />}
    </div>
  );
}
