import { useContext, useEffect, useRef } from "react";

import { Running } from "@/lib/motion";
import { animate } from "@/lib/ticker";

/** Une particule pour cette surface, en pixels carrés. */
const AREA = 11_000;
const MAX = 170;
/** Au-delà, sur un très grand écran, le dessin est agrandi : des points flous n’y perdent rien. */
const MAX_PIXELS = 1_200_000;

type Particle = { x: number; y: number; size: number; speed: number; sway: number; phase: number; alpha: number; color: number };

/** De petites et proches, peu de grandes et floues : le fond prend de la profondeur. */
function create(): Particle {
  const depth = Math.random();
  const large = Math.random() < 0.12;
  return {
    x: Math.random(),
    y: Math.random(),
    size: large ? 30 + Math.random() * 34 : 8 + depth * 13,
    speed: large ? 5 + Math.random() * 4 : 7 + depth * 15,
    sway: 8 + Math.random() * 22,
    phase: Math.random() * Math.PI * 2,
    alpha: large ? 0.22 : 0.55 + depth * 0.45,
    color: Math.floor(Math.random() * 3),
  };
}

/** Un point lumineux dessiné une fois, puis recopié : c'est bien plus léger que de flouter. */
function sprite(base: string) {
  // Éclaircie : une couleur sombre ferait une tache au lieu d'une lumière.
  const color = `color-mix(in srgb, ${base} 45%, white)`;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  for (const [fill, opacity] of [
    [color, 1],
    ["#fff", 0.75],
  ] as const) {
    const light = context.createRadialGradient(32, 32, 0, 32, 32, fill === color ? 32 : 13);
    light.addColorStop(0, fill);
    light.addColorStop(0.25, `color-mix(in srgb, ${fill} 55%, transparent)`);
    light.addColorStop(1, "transparent");
    context.globalAlpha = opacity;
    context.fillStyle = light;
    context.fillRect(0, 0, 64, 64);
  }
  return canvas;
}

/** Des particules qui montent lentement. À l'arrêt, l'image reste affichée et plus rien n'est calculé. */
export function Particles({ colors }: { colors: string[] }) {
  const running = useContext(Running);
  const canvas = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const time = useRef(0);

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d")!;
    const sprites = colors.map(sprite);
    let scale = 1;
    const draw = (elapsed = 0) => {
      time.current += elapsed / 1000;
      const seconds = time.current;
      const width = element.width / scale;
      const height = element.height / scale;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, width, height);
      for (const p of particles.current) {
        const margin = p.size * 2;
        const way = height + margin * 2;
        const y = ((((p.y * way - seconds * p.speed) % way) + way) % way) - margin;
        const x = p.x * width + Math.sin(seconds * 0.35 + p.phase) * p.sway;
        context.globalAlpha = p.alpha * (0.72 + 0.28 * Math.sin(seconds * 0.9 + p.phase * 3));
        context.drawImage(sprites[p.color % sprites.length], x - p.size / 2, y - p.size / 2, p.size, p.size);
      }
    };
    const observer = new ResizeObserver(() => {
      const area = element.clientWidth * element.clientHeight;
      scale = Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, area)));
      element.width = Math.round(element.clientWidth * scale);
      element.height = Math.round(element.clientHeight * scale);
      const count = Math.min(MAX, Math.round(area / AREA));
      while (particles.current.length < count) particles.current.push(create());
      particles.current.length = count;
      draw();
    });
    observer.observe(element);
    const stop = running ? animate(draw) : undefined;
    return () => {
      stop?.();
      observer.disconnect();
    };
  }, [colors, running]);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full in-[.light]:hidden" />;
}
