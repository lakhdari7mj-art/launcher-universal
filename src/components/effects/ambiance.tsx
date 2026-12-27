import { useEffect, useState } from "react";

import { sceneFor } from "@/components/game-art";
import { Crossfade } from "@/components/effects/crossfade";
import { gameImage, type Game } from "@/lib/library";

/** Floute l'image une seule fois, en tout petit : à l'écran, ce n'est plus qu'une image fixe. */
async function blurred(url: string): Promise<string> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 100;
  const context = canvas.getContext("2d")!;
  context.filter = "blur(14px) saturate(1.5)";
  context.drawImage(image, -24, -24, 208, 148);
  return canvas.toDataURL("image/jpeg", 0.9);
}

/** Le fond de l'app prend les couleurs du jeu affiché. */
export function Ambiance({ game }: { game?: Game }) {
  const [background, setBackground] = useState<string | null>(null);
  const id = game?.id;
  useEffect(() => {
    if (!id) return;
    let current = true;
    void gameImage(id, true)
      .then((url) => (url ? blurred(url) : null))
      .catch(() => null)
      .then((image) => {
        if (!current) return;
        const { sky, sun, layers } = sceneFor(id);
        setBackground(
          image
            ? `url(${image}) center / cover`
            : `radial-gradient(60% 70% at 78% 8%, ${sun[3]}, transparent), radial-gradient(80% 80% at 12% 90%, ${layers[0][1]}, transparent), ${sky}`,
        );
      });
    return () => {
      current = false;
    };
  }, [id]);

  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-background">
      <Crossfade id={background ?? ""}>{background && <div className="size-full" style={{ background }} />}</Crossfade>
      <div className="absolute inset-0 bg-linear-to-b from-[#0a1217]/62 to-[#0a1217]/82" />
    </div>
  );
}
