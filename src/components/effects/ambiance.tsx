import { Silk } from "@/components/effects/silk";
import type { Game } from "@/lib/library";
import { useLook } from "@/lib/look";

/** Un fond bleu nuit et deux voiles de lumière, dans la couleur de l'onglet avec un reflet de celle du jeu. */
export function Ambiance({ game, tint = "#3898e8" }: { game?: Game; tint?: string }) {
  const look = useLook(game?.id);
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-background">
      <Silk tint={tint} reflection={look?.lights[0] ?? tint} />
    </div>
  );
}
