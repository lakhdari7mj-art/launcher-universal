import { useEffect, useState } from "react";

import { sceneFor } from "@/components/game-art";
import { gameImage } from "./library";

/** Trois couleurs prises dans l'image du jeu. */
export type Look = { id: string; lights: string[] };

const WIDTH = 160;
const HEIGHT = 100;

function paint(draw: (context: CanvasRenderingContext2D) => void) {
  const image = document.createElement("canvas");
  image.width = WIDTH;
  image.height = HEIGHT;
  const context = image.getContext("2d")!;
  draw(context);
  return context;
}

/** Floute l'image une seule fois, en tout petit, pour en lire les couleurs. */
async function blurred(id: string, url: string): Promise<Look> {
  const source = new Image();
  source.src = url;
  await source.decode();
  const context = paint((c) => {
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
  return { id, lights };
}

function drawn(id: string): Look {
  const { sun, layers } = sceneFor(id);
  return { id, lights: [layers[0][1], sun[3], layers[1][1]] };
}

const looks = new Map<string, Promise<Look>>();

/** Les couleurs du jeu : trois teintes de son image. Celles du jeu précédent restent le temps du calcul. */
export function useLook(id?: string): Look | null {
  const [look, setLook] = useState<Look | null>(null);
  useEffect(() => {
    if (!id) return;
    let current = true;
    let found = looks.get(id);
    if (!found) {
      found = gameImage(id, true)
        .then((url) => (url ? blurred(id, url) : drawn(id)))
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
