import { useEffect, useState } from "react";

import { gameLogo, type Game, type Logo } from "@/lib/library";
import { cn } from "@/lib/utils";

/** La même surface pour tous les logos, larges ou carrés : aucun ne paraît plus gros qu'un autre. En pixels carrés. */
const AREA = 27_000;

/** Le logo du jeu, ou son nom écrit s'il n'en a pas. */
export function GameTitle({ game, className }: { game: Game; className?: string }) {
  const [found, setFound] = useState<{ id: string; logo: Logo | null } | null>(null);
  useEffect(() => {
    let current = true;
    void gameLogo(game.id).then((logo) => current && setFound({ id: game.id, logo }));
    return () => {
      current = false;
    };
  }, [game.id]);
  const logo = found?.id === game.id ? found.logo : null;
  const ratio = logo ? logo.width / logo.height : 1;
  return (
    <h2 className={cn("leading-[1.04] font-light tracking-[-0.025em] text-balance break-words", className)}>
      {logo ? (
        <img
          src={logo.url}
          alt={game.name}
          title={game.name}
          draggable={false}
          width={logo.width}
          height={logo.height}
          className="mt-2.5 mb-3.5 h-auto max-h-[clamp(60px,9.5vh,132px)] max-w-full animate-in object-contain object-left drop-shadow-[0_2px_14px_rgb(0_0_0/0.55)] duration-300 fade-in-0"
          style={{ width: Math.round(Math.sqrt(AREA * ratio)) }}
        />
      ) : (
        // Le nom attend un instant : un logo déjà sur le PC prend sa place sans clignoter.
        <span className="animate-in duration-200 fill-mode-both fade-in-0 [animation-delay:250ms]">{game.name}</span>
      )}
    </h2>
  );
}
