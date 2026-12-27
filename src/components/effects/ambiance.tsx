import { useEffect, useState } from "react";

import { sceneFor } from "@/components/game-art";
import { Crossfade } from "@/components/effects/crossfade";
import { Particles } from "@/components/effects/particles";
import { gameImage, type Game } from "@/lib/library";

type Look = { background: string; lights: string[] };

/** Floute l'image une seule fois, en tout petit : à l'écran, ce n'est plus qu'une image fixe. */
async function blurred(url: string): Promise<Look> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 100;
  const context = canvas.getContext("2d")!;
  context.filter = "blur(14px) saturate(1.5)";
  context.drawImage(image, -24, -24, 208, 148);
  // Trois couleurs prises dans l'image, pour les lueurs.
  const lights = [30, 80, 130].map((x, i) => {
    const [r, g, b] = context.getImageData(x, i === 1 ? 70 : 30, 1, 1).data;
    // Éclaircies si besoin : une lueur noire ne se verrait pas.
    const lift = Math.min(6, 190 / Math.max(r, g, b, 1));
    return `rgb(${r * lift} ${g * lift} ${b * lift})`;
  });
  return { background: `url(${canvas.toDataURL("image/jpeg", 0.9)}) center / cover`, lights };
}

/** Le fond de l'app prend les couleurs du jeu affiché. */
export function Ambiance({ game }: { game?: Game }) {
  const [look, setLook] = useState<Look | null>(null);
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
        setLook(
          image ?? {
            background: `radial-gradient(60% 70% at 78% 8%, ${sun[3]}, transparent), radial-gradient(80% 80% at 12% 90%, ${layers[0][1]}, transparent), ${sky}`,
            lights: [layers[0][1], sun[3], layers[1][1]],
          },
        );
      });
    return () => {
      current = false;
    };
  }, [id]);

  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-background">
      <Crossfade id={look?.background ?? ""}>{look && <div className="size-full" style={{ background: look.background }} />}</Crossfade>
      <div className="absolute inset-0 bg-linear-to-b from-[#0a1217]/62 to-[#0a1217]/82" />
      {/* Des lueurs qui dérivent lentement. Seule leur position change : la carte graphique n'a rien à redessiner. */}
      {look && (
        <Crossfade id={look.lights.join()}>
          {look.lights.map((color, i) => (
            <div key={i} className={`glow glow-${i}`} style={{ background: `radial-gradient(closest-side, ${color}, transparent)` }} />
          ))}
        </Crossfade>
      )}
      {look && <Particles colors={look.lights} />}
    </div>
  );
}
