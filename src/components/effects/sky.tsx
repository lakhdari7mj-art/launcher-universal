import { useContext, useEffect, useRef } from "react";

import { spot, type Look } from "@/lib/look";
import { Running } from "@/lib/motion";
import { animate } from "@/lib/ticker";

/** Largeur du dessin. Tout y est flou : agrandi à la taille de l'écran, il ne perd rien. */
const WIDTH = 256;

/** Une lueur va et vient entre deux places. En part du grand côté ; `right` et `bottom` partent du bord opposé. */
const PATHS = [
  { seconds: 18, alpha: 0.14, from: [0.175, 0.095, 1], to: [0.555, 0.235, 1.25] },
  { seconds: 23, alpha: 0.11, bottom: true, from: [0.855, 0.085, 1], to: [0.335, -0.095, 1.2] },
  { seconds: 15, alpha: 0.09, right: true, from: [-0.125, 0.155, 0.9], to: [-0.425, 0.395, 1.3] },
];

/** L'image du jeu, presque éteinte, et trois lueurs qui dérivent dans la teinte de l'univers actif. */
export function Sky({ look, tint = "#3898e8" }: { look: Look; tint?: string }) {
  const running = useContext(Running);
  const canvas = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d", { alpha: false })!;
    const lights = [tint, look.lights[0] ?? tint, tint];
    const draw = (elapsed = 0) => {
      time.current += elapsed / 1000;
      const { width, height } = element;
      const { image } = look;
      const cover = Math.max(width / image.width, height / image.height);
      context.globalAlpha = 1;
      context.drawImage(image, (width - image.width * cover) / 2, (height - image.height * cover) / 2, image.width * cover, image.height * cover);
      const shade = context.createLinearGradient(0, 0, 0, height);
      shade.addColorStop(0, "rgb(9 11 16 / 0.93)");
      shade.addColorStop(1, "rgb(9 11 16 / 0.96)");
      context.fillStyle = shade;
      context.fillRect(0, 0, width, height);
      const side = Math.max(width, height);
      PATHS.forEach(({ seconds, alpha, from, to, right, bottom }, i) => {
        const way = (1 - Math.cos((time.current / seconds) * Math.PI)) / 2;
        const [x, y, scale] = from.map((start, n) => start + (to[n] - start) * way);
        context.globalAlpha = alpha;
        spot(context, lights[i], x * side + (right ? width : 0), y * side + (bottom ? height : 0), 0.375 * side * scale, 0.275 * side * scale);
      });
    };
    const observer = new ResizeObserver(() => {
      element.width = WIDTH;
      element.height = Math.max(1, Math.round((WIDTH * element.clientHeight) / Math.max(1, element.clientWidth)));
      draw();
    });
    observer.observe(element);
    const stop = running ? animate(draw) : undefined;
    return () => {
      stop?.();
      observer.disconnect();
    };
  }, [look, running, tint]);

  return <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />;
}
