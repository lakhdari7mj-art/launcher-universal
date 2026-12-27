import { useEffect, useState } from "react";

import { sceneFor } from "@/components/game-art";
import { gameImage } from "./library";

/** `image` : l'image du jeu, floue et toute petite. `background` : la même, pour le verre dépoli des panneaux. */
export type Look = { image: HTMLCanvasElement; background: string; lights: string[] };

const WIDTH = 160;
const HEIGHT = 100;

function paint(draw: (context: CanvasRenderingContext2D) => void) {
  const image = document.createElement("canvas");
  image.width = WIDTH;
  image.height = HEIGHT;
  const context = image.getContext("2d")!;
  draw(context);
  return { image, context, background: `url(${image.toDataURL("image/jpeg", 0.9)})` };
}

/** Floute l'image une seule fois, en tout petit : à l'écran, ce n'est plus qu'une image fixe. */
async function blurred(url: string): Promise<Look> {
  const source = new Image();
  source.src = url;
  await source.decode();
  const { image, context, background } = paint((c) => {
    c.filter = "blur(14px) saturate(1.5)";
    c.drawImage(source, -24, -24, WIDTH + 48, HEIGHT + 48);
  });
  // Trois couleurs prises dans l'image, pour les lueurs.
  const lights = [30, 80, 130].map((x, i) => {
    const [r, g, b] = context.getImageData(x, i === 1 ? 70 : 30, 1, 1).data;
    // Éclaircies si besoin : une lueur noire ne se verrait pas.
    const lift = Math.min(6, 190 / Math.max(r, g, b, 1));
    return `rgb(${r * lift} ${g * lift} ${b * lift})`;
  });
  return { image, background, lights };
}

function drawn(id: string): Look {
  const { sky, sun, layers } = sceneFor(id);
  const { image, background } = paint((c) => {
    c.fillStyle = sky;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    spot(c, layers[0][1], WIDTH * 0.12, HEIGHT * 0.9, WIDTH * 0.8, HEIGHT * 0.8);
    spot(c, sun[3], WIDTH * 0.78, HEIGHT * 0.08, WIDTH * 0.6, HEIGHT * 0.7);
  });
  return { image, background, lights: [layers[0][1], sun[3], layers[1][1]] };
}

/** Une tache de lumière ovale, qui s'efface vers ses bords. */
export function spot(context: CanvasRenderingContext2D, color: string, x: number, y: number, radiusX: number, radiusY: number) {
  context.save();
  context.translate(x, y);
  context.scale(radiusX, radiusY);
  const light = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  light.addColorStop(1, `color-mix(in srgb, ${color} 0%, transparent)`);
  context.fillStyle = light;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

const looks = new Map<string, Promise<Look>>();

/** Les couleurs du jeu : son image floutée et trois teintes. Celles du jeu précédent restent le temps du calcul. */
export function useLook(id?: string): Look | null {
  const [look, setLook] = useState<Look | null>(null);
  useEffect(() => {
    if (!id) return;
    let current = true;
    let found = looks.get(id);
    if (!found) {
      found = gameImage(id, true)
        .then((url) => (url ? blurred(url) : drawn(id)))
        .catch(() => drawn(id));
      looks.set(id, found);
    }
    void found.then((next) => current && setLook(next));
    return () => {
      current = false;
    };
  }, [id]);
  return look;
}
